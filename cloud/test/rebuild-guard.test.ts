import { describe, expect, it } from "vitest";
import { finishRebase, rebaseFilter, stagedKey } from "../src/community/publish";
import { starters, syncListed } from "../src/community/listed";
import { checkUnbuilt, GAVE_UP_NOTE, GIVE_UP_AFTER, retryUnbuilt, unbuiltFilters } from "../src/community/unbuilt";
import { latestCatalog } from "../src/shared/catalog";
import { runQueueBatch } from "../src/sync/job";
import { releaseCheck } from "../src/sync/scheduler";
import { isRebase, type QueueMessage } from "../src/types";
import { release, world, type World } from "./helpers";

async function ready() {
  const w = await world();
  await release(w, "a".repeat(40), "0.10.4");
  await syncListed(w.env, w.deps);
  return w;
}

/** A starter whose base the test release has. */
async function buildable(w: World): Promise<string> {
  const c = latestCatalog(w.env);
  const levels = new Set(c.entries.filter((e) => e.style === "NORMAL").map((e) => e.level));
  return starters().find((s) => levels.has(s.recipe.base.level))!.id;
}

/** Runs queue messages through the real consumer, the way Cloudflare delivers them. */
async function consume(w: World, body: QueueMessage) {
  const acks: string[] = [];
  const batch = { queue: "poe2fu-sync", messages: [{ id: "m1", timestamp: new Date(), attempts: 1, body, ack: () => acks.push("ack"), retry: () => acks.push("retry") }] };
  await runQueueBatch(batch as unknown as MessageBatch<QueueMessage>, w.env, w.deps);
  return acks;
}

describe("rebuilding filters on the queue", () => {
  it("splits a build into two short steps that give the same result as one", async () => {
    const w = await ready();
    const id = await buildable(w);
    w.queue.sent = [];
    expect(await consume(w, { kind: "rebase", filter_id: id })).toEqual(["ack"]);
    expect(await w.env.FILTERS.head(stagedKey(id))).not.toBeNull();
    const next = w.queue.sent.filter(isRebase);
    expect(next).toEqual([{ kind: "rebase", filter_id: id, step: "finish" }]);
    expect(await consume(w, next[0])).toEqual(["ack"]);
    const row = await w.env.DB.prepare("SELECT status, version, content_hash FROM filters WHERE id = ?").bind(id).first<{ status: string; version: string; content_hash: string }>();
    expect(row).toMatchObject({ status: "live", version: "1.0.0" });
    expect(await w.env.FILTERS.head(stagedKey(id))).toBeNull();

    // The one-step build of the same recipe gives the same filter.
    const w2 = await ready();
    expect(await rebaseFilter(w2.env, w2.deps, id)).toBe("rebased to 1.0.0");
    const row2 = await w2.env.DB.prepare("SELECT content_hash FROM filters WHERE id = ?").bind(id).first<{ content_hash: string }>();
    expect(row2!.content_hash).toBe(row!.content_hash);
  });

  it("builds again when the staged copy is missing or stale", async () => {
    const w = await ready();
    const id = await buildable(w);
    w.queue.sent = [];
    expect(await finishRebase(w.env, w.deps, id)).toBe("built: finishing");
    await w.env.FILTERS.put(stagedKey(id), "stale", { customMetadata: { sha: "b".repeat(40), recipe: "x" } });
    expect(await finishRebase(w.env, w.deps, id)).toBe("built: finishing");
    expect(await finishRebase(w.env, w.deps, id)).toBe("rebased to 1.0.0");
    expect(await finishRebase(w.env, w.deps, id)).toBe("skipped: already on this release");
  });

  it("does nothing for a second copy of a build whose finish step is already queued", async () => {
    const w = await ready();
    const id = await buildable(w);
    w.queue.sent = [];
    expect(await consume(w, { kind: "rebase", filter_id: id })).toEqual(["ack"]);
    expect(w.queue.sent.filter(isRebase)).toHaveLength(1);
    // The same build queued again (release and the half-hourly check overlapping): no work, no new message.
    expect(await rebaseFilter(w.env, w.deps, id, { split: true })).toBe("skipped: already built, finishing");
    expect(w.queue.sent.filter(isRebase)).toHaveLength(1);
    // A staged build older than half an hour may have lost its finish message: build it again.
    w.clock.now += 31 * 60_000;
    expect(await rebaseFilter(w.env, w.deps, id, { split: true })).toBe("built: finishing");
    expect(w.queue.sent.filter(isRebase)).toHaveLength(2);
  });

  it("queues each of the site's filters once when the rules change", async () => {
    const w = await ready();
    w.queue.sent = [];
    w.env.OWN_BASE_REV = "b".repeat(40);
    await releaseCheck(w.env, w.deps);
    const ids = w.queue.sent.filter(isRebase).map((m) => m.filter_id);
    expect(ids.length).toBe(starters().length);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("filters that never finish building", () => {
  it("are queued again by the cron, then marked for attention, and can be retried from admin", async () => {
    const w = await ready();
    const id = await buildable(w);
    const { rows } = await unbuiltFilters(w.env);
    expect(rows.map((r) => r.id)).toContain(id);
    // Round 1 leaves the release's own queue time to work; round 2 queues again.
    w.queue.sent = [];
    expect(await checkUnbuilt(w.env)).toBe(0);
    const again = await checkUnbuilt(w.env);
    expect(again).toBe(rows.length);
    expect(w.queue.sent.filter(isRebase).map((m) => m.filter_id)).toContain(id);
    expect(w.logs.some((l) => l.includes('"unbuilt"'))).toBe(true);
    // One gets built; the rest keep failing until the cron gives up on them.
    expect(await rebaseFilter(w.env, w.deps, id)).toBe("rebased to 1.0.0");
    for (let i = 2; i < GIVE_UP_AFTER; i++) await checkUnbuilt(w.env);
    const marked = await w.env.DB.prepare("SELECT id FROM filters WHERE status = 'attention' AND attention = ?").bind(GAVE_UP_NOTE).all<{ id: string }>();
    expect(marked.results.length).toBe(rows.length - 1);
    expect(marked.results.map((r) => r.id)).not.toContain(id);
    expect((await unbuiltFilters(w.env)).rows).toEqual([]);
    // Admin "Try all again now" brings them back and queues them.
    w.queue.sent = [];
    expect(await retryUnbuilt(w.env)).toBe(rows.length - 1);
    expect(w.queue.sent.filter(isRebase).length).toBe(rows.length - 1);
    const pending = await w.env.DB.prepare("SELECT COUNT(*) AS n FROM filters WHERE status = 'pending' AND source = 'poe2filters'").first<{ n: number }>();
    expect(pending!.n).toBe(rows.length - 1);
  });
});
