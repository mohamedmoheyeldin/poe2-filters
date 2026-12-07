import { describe, expect, it } from "vitest";
import { drain, release, request, signInWeb, world } from "./helpers";

const SHA1 = "a".repeat(40);
const SHA2 = "b".repeat(40);

async function setup() {
  const w = await world();
  await release(w, SHA1, "0.10.4");
  const s = await signInWeb(w);
  await request(w, "/api/selections", {
    method: "PUT",
    cookie: s.sid,
    csrf: s.csrf,
    body: JSON.stringify({ selections: [{ filter_key: "2-SEMI-STRICT|NORMAL" }, { filter_key: "3-STRICT|DARKMODE" }] }),
  });
  await drain(w);
  return { w, ...s };
}

const creates = (w: Awaited<ReturnType<typeof world>>) => w.ggg.calls.filter((c) => c.method === "POST" && c.path === "/item-filter").length;
const uploads = (w: Awaited<ReturnType<typeof world>>) => w.ggg.calls.filter((c) => c.method === "POST" && c.path.startsWith("/item-filter")).length;

describe("never the same filter twice", () => {
  it("Sync now with nothing changed uploads nothing; releases update in place; the account never grows", async () => {
    const { w, sid, csrf } = await setup();
    expect(creates(w)).toBe(2);
    const before = uploads(w);

    // Sync now, twice (10 minutes apart): content unchanged, so no upload at all.
    for (let i = 0; i < 2; i++) {
      expect((await request(w, "/api/sync-now", { method: "POST", cookie: sid, csrf })).status).toBe(200);
      await drain(w);
      w.clock.now += 11 * 60 * 1000;
    }
    expect(uploads(w)).toBe(before);

    // A new release: each filter updated once, by ID. Still 2 filters, 2 creates in total.
    await release(w, SHA2, "0.10.5");
    await drain(w);
    expect(uploads(w)).toBe(before + 2);
    expect(creates(w)).toBe(2);
    expect(w.ggg.filters("uuid-1")).toHaveLength(2);
  });

  it("never takes over a PoE1 filter that has the same name", async () => {
    const w = await world();
    await release(w, SHA1, "0.10.4");
    w.ggg.addAccount("uuid-1", "Exile#1234");
    const poe1 = w.ggg.addFilter("uuid-1", "NeverSink 2 Semi-Strict");
    w.ggg.accounts.get("uuid-1")!.filters.get(poe1)!.realm = "pc";
    const s = await signInWeb(w);
    await request(w, "/api/selections", {
      method: "PUT", cookie: s.sid, csrf: s.csrf,
      body: JSON.stringify({ selections: [{ filter_key: "2-SEMI-STRICT|NORMAL" }] }),
    });
    await drain(w);
    const pc = w.ggg.accounts.get("uuid-1")!.filters.get(poe1)!;
    expect(pc.filter).toBe("user filter"); // untouched
    expect(w.ggg.filters("uuid-1").filter((f) => f.realm === "poe2")).toHaveLength(1);
  });

  it("re-uses a same-name PoE2 filter after ours was deleted, instead of adding a second one", async () => {
    const { w, sid, csrf } = await setup();
    const acct = w.ggg.accounts.get("uuid-1")!;
    const ours = [...acct.filters.values()].find((f) => f.filter_name === "NeverSink 2 Semi-Strict")!;
    acct.filters.delete(ours.id);
    const mine = w.ggg.addFilter("uuid-1", "NeverSink 2 Semi-Strict"); // player made one with that name
    await request(w, "/api/sync-now", { method: "POST", cookie: sid, csrf });
    await drain(w);
    expect(w.ggg.filters("uuid-1").filter((f) => f.filter_name === "NeverSink 2 Semi-Strict").map((f) => f.id)).toEqual([mine]);
  });

  it("the dashboard lists the account's PoE2 filters from the last sync, without calling GGG", async () => {
    const { w, sid } = await setup();
    w.ggg.addFilter("uuid-1", "My own filter"); // appears after the next sync, not before
    const calls = w.ggg.calls.length;
    const res = (await (await request(w, "/api/account-filters", { cookie: sid })).json()) as {
      filters: { name: string; managed: boolean; version: string | null }[];
    };
    expect(w.ggg.calls.length).toBe(calls);
    expect(res.filters.map((f) => [f.name, f.managed])).toEqual([
      ["NeverSink 2 Semi-Strict", true],
      ["NeverSink 3 Strict (Dark Mode)", true],
    ]);
  });
});

describe("clearer default names", () => {
  it("never-renamed filters switch to the new name with a rename-only update (no filter content sent again)", async () => {
    const { w } = await setup();
    // Pretend these were created with the old default names.
    await w.env.DB.prepare("UPDATE selections SET display_name = 'NS 2-SEMI-STRICT' WHERE filter_key = '2-SEMI-STRICT|NORMAL'").run();
    const acct = w.ggg.accounts.get("uuid-1")!;
    for (const f of acct.filters.values()) if (f.filter_name === "NeverSink 2 Semi-Strict") f.filter_name = "NS 2-SEMI-STRICT";
    const contentBefore = [...acct.filters.values()].map((f) => f.filter);

    const { runSyncJob } = await import("../src/sync/job");
    await runSyncJob(w.env, w.deps, { account_uuid: "uuid-1", reason: "sync_now" }, 1);
    const names = [...acct.filters.values()].map((f) => f.filter_name).sort();
    expect(names).toEqual(["NeverSink 2 Semi-Strict", "NeverSink 3 Strict (Dark Mode)"]);
    expect([...acct.filters.values()].map((f) => f.filter)).toEqual(contentBefore);
    const lastBody = w.ggg.calls.filter((c) => c.method === "POST").at(-1);
    expect(lastBody?.path).toMatch(/^\/item-filter\//);
  });

  it("a name the player chose is never changed", async () => {
    const { w } = await setup();
    await w.env.DB.prepare("UPDATE selections SET display_name = 'My strict' WHERE filter_key = '3-STRICT|DARKMODE'").run();
    const { runSyncJob } = await import("../src/sync/job");
    await runSyncJob(w.env, w.deps, { account_uuid: "uuid-1", reason: "sync_now" }, 1);
    expect(w.ggg.filters("uuid-1").map((f) => f.filter_name).sort()).toEqual(["My strict", "NeverSink 2 Semi-Strict"]);
  });
});
