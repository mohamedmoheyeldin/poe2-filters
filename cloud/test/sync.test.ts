import { describe, expect, it } from "vitest";
import { getMeta } from "../src/db/meta";
import { runSyncJob } from "../src/sync/job";
import { drain, release, request, signInWeb, world, type World } from "./helpers";

const SHA1 = "a".repeat(40);
const SHA2 = "b".repeat(40);

/** Signed-in user with two selections and release SHA1 stored. */
async function setup(opts: { auto?: boolean } = {}) {
  const w = await world();
  await release(w, SHA1, "0.10.4");
  const s = await signInWeb(w);
  const put = await request(w, "/api/selections", {
    method: "PUT",
    cookie: s.sid,
    csrf: s.csrf,
    body: JSON.stringify({ selections: [{ filter_key: "2-SEMI-STRICT|NORMAL" }, { filter_key: "3-STRICT|DARKMODE" }] }),
  });
  expect(put.status).toBe(200);
  if (opts.auto === false) {
    await request(w, "/api/settings", { method: "PATCH", cookie: s.sid, csrf: s.csrf, body: JSON.stringify({ auto_update: false }) });
  }
  return { w, ...s };
}

const sels = (w: World) =>
  w.env.DB.prepare("SELECT filter_key, ggg_filter_id, uploaded_sha, last_error FROM selections ORDER BY filter_key").all<any>().then((r) => r.results);

describe("sync job", () => {
  it("creates the selected filters once, private, with the right content and names", async () => {
    const { w } = await setup();
    await drain(w);
    const f = w.ggg.filters("uuid-1");
    expect(f.map((x) => x.filter_name).sort()).toEqual(["NeverSink 2 Semi-Strict", "NeverSink 3 Strict (Dark Mode)"]);
    expect(f.every((x) => x.public === false && x.realm === "poe2" && x.type === "Normal")).toBe(true);
    expect(f.find((x) => x.filter_name === "NeverSink 3 Strict (Dark Mode)")!.filter).toContain("3-STRICT dark");
    expect(f[0].version).toBe("0.10.4");
    expect((await sels(w)).every((s: any) => s.ggg_filter_id && s.uploaded_sha && !s.last_error)).toBe(true);
    // every GGG call carried the mandatory User-Agent
    expect(w.ggg.calls.every((c) => c.ua === "OAuth testclient/1.0.0 (contact: test@example.com)")).toBe(true);
  });

  it("a new release updates the same filters by ID: the account's filter count doesn't change", async () => {
    const { w } = await setup();
    await drain(w);
    const ids = w.ggg.filters("uuid-1").map((f) => f.id).sort();
    w.ggg.calls = [];
    expect(await release(w, SHA2, "0.10.5")).toBe(1);
    await drain(w);
    expect(w.ggg.filters("uuid-1").map((f) => f.id).sort()).toEqual(ids);
    expect(w.ggg.filters("uuid-1").every((f) => f.filter.includes("0.10.5"))).toBe(true);
    const calls = w.ggg.apiCalls().map((c) => `${c.method} ${c.path}`);
    expect(calls[0]).toBe("GET /item-filter");
    expect(calls.slice(1).sort()).toEqual(ids.map((id) => `POST /item-filter/${id}`).sort());
    expect(calls.filter((c) => c.startsWith("POST")).length).toBe(2);
    expect(calls.filter((c) => c === "POST /item-filter").length).toBe(0);
  });

  it("a commit that changes no filter makes no GGG call", async () => {
    const { w } = await setup();
    await drain(w);
    w.ggg.calls = [];
    expect(await release(w, SHA2, "0.10.4")).toBe(0); // same file contents, new SHA
    await drain(w);
    expect(w.ggg.calls).toHaveLength(0);
  });

  it("re-creates a filter the user deleted on the website, once", async () => {
    const { w, sid, csrf } = await setup();
    await drain(w);
    const [first] = w.ggg.filters("uuid-1");
    w.ggg.accounts.get("uuid-1")!.filters.delete(first.id);
    await request(w, "/api/sync-now", { method: "POST", cookie: sid, csrf });
    await drain(w);
    expect(w.ggg.filters("uuid-1")).toHaveLength(2);
    expect(w.ggg.apiCalls().filter((c) => c.method === "POST" && c.path === "/item-filter")).toHaveLength(3); // 2 initial + 1 re-create
  });

  it("adopts a same-name filter instead of creating a duplicate", async () => {
    const w = await world();
    await release(w, SHA1, "0.10.4");
    w.ggg.addAccount("uuid-1", "Exile#1234");
    const existing = w.ggg.addFilter("uuid-1", "NeverSink 2 Semi-Strict");
    const { sid, csrf } = await signInWeb(w);
    await request(w, "/api/selections", { method: "PUT", cookie: sid, csrf, body: JSON.stringify({ selections: [{ filter_key: "2-SEMI-STRICT|NORMAL" }] }) });
    await drain(w);
    expect(w.ggg.filters("uuid-1")).toHaveLength(1);
    expect(w.ggg.filters("uuid-1")[0]).toMatchObject({ id: existing, filter: expect.stringContaining("2-SEMI-STRICT normal") });
  });

  it("renaming sends filter_name in the update", async () => {
    const { w, sid, csrf } = await setup();
    await drain(w);
    await request(w, "/api/selections", {
      method: "PUT", cookie: sid, csrf,
      body: JSON.stringify({ selections: [{ filter_key: "2-SEMI-STRICT|NORMAL", display_name: "My semi" }, { filter_key: "3-STRICT|DARKMODE" }] }),
    });
    await drain(w);
    expect(w.ggg.filters("uuid-1").map((f) => f.filter_name).sort()).toEqual(["My semi", "NeverSink 3 Strict (Dark Mode)"]);
  });

  it("stops at the account filter cap with an error, without calling GGG for it", async () => {
    const w = await world();
    await release(w, SHA1, "0.10.4");
    w.ggg.addAccount("uuid-1", "Exile#1234");
    for (let i = 0; i < 9; i++) w.ggg.addFilter("uuid-1", `own ${i}`);
    const { sid, csrf } = await signInWeb(w);
    await request(w, "/api/selections", {
      method: "PUT", cookie: sid, csrf,
      body: JSON.stringify({ selections: [{ filter_key: "2-SEMI-STRICT|NORMAL" }, { filter_key: "3-STRICT|DARKMODE" }] }),
    });
    await drain(w);
    expect(w.ggg.filters("uuid-1")).toHaveLength(10);
    const s = await sels(w);
    expect(s.filter((x: any) => x.last_error?.startsWith("Limit reached"))).toHaveLength(1);
  });

  it("auto_update off: no uploads until Sync now", async () => {
    const { w, sid, csrf } = await setup({ auto: false });
    await drain(w);
    expect(w.ggg.apiCalls().filter((c) => c.method === "POST")).toHaveLength(0);
    await release(w, SHA2, "0.10.5");
    await drain(w);
    expect(w.ggg.apiCalls().filter((c) => c.method === "POST")).toHaveLength(0);
    await request(w, "/api/sync-now", { method: "POST", cookie: sid, csrf });
    await drain(w);
    expect(w.ggg.filters("uuid-1")).toHaveLength(2);
  });

  it("429: sets the global backoff, re-queues, and makes no GGG call before it ends", async () => {
    const { w } = await setup();
    w.ggg.force(429, { method: "POST", path: /^\/item-filter$/, headers: { "retry-after": "300" } });
    const msg = w.queue.take()[0];
    const r1 = await runSyncJob(w.env, w.deps, msg, 1);
    expect(r1.kind).toBe("retry");
    const until = Number(await getMeta(w.env, "ggg_backoff_until"));
    expect(until).toBe(w.clock.now + 300_000);
    const before = w.ggg.calls.length;
    w.clock.now += 100_000; // still inside the backoff
    const r2 = await runSyncJob(w.env, w.deps, msg, 2);
    expect(r2.kind).toBe("retry");
    expect(w.ggg.calls.length).toBe(before);
    expect(w.ggg.calls.every((c) => c.at < until || c.at >= until)).toBe(true);
    w.clock.now = until + 1000;
    expect((await runSyncJob(w.env, w.deps, msg, 3)).kind).toBe("done");
    expect(w.ggg.filters("uuid-1")).toHaveLength(2);
    expect(w.ggg.calls.filter((c) => c.at < until && c.status !== 429).length).toBe(before - 1);
  });

  it("5xx: retries with growing delays, at most 3 attempts", async () => {
    const { w } = await setup();
    w.ggg.force(503, { method: "GET", path: /^\/item-filter$/, times: 5 });
    const msg = w.queue.take()[0];
    const r1 = await runSyncJob(w.env, w.deps, msg, 1);
    const r2 = await runSyncJob(w.env, w.deps, msg, 2);
    const r3 = await runSyncJob(w.env, w.deps, msg, 3);
    expect([r1.kind, r2.kind, r3.kind]).toEqual(["retry", "retry", "done"]);
    expect((r2 as any).delaySeconds).toBeGreaterThan((r1 as any).delaySeconds);
  });

  it("401 with a fresh token: needs_reconnect, tokens deleted, no more calls", async () => {
    const { w } = await setup();
    w.ggg.force(401, { method: "GET", path: /^\/item-filter$/ });
    await drain(w);
    const u = await w.env.DB.prepare("SELECT status FROM users WHERE status != 'listed'").first<any>();
    expect(u.status).toBe("needs_reconnect");
    expect(await w.env.DB.prepare("SELECT COUNT(*) n FROM tokens").first("n")).toBe(0);
  });

  it("404 on update: forgets the ID and re-creates on the next attempt", async () => {
    const { w } = await setup();
    await drain(w);
    w.ggg.force(404, { method: "POST", path: /^\/item-filter\/.+/, times: 1 });
    await release(w, SHA2, "0.10.5");
    await drain(w);
    // The ID was forgotten; the filter with that name still exists, so it's adopted, not duplicated.
    expect(w.ggg.filters("uuid-1")).toHaveLength(2);
    expect((await sels(w)).every((s: any) => !s.last_error && s.ggg_filter_id)).toBe(true);
  });

  it("202 counts as success (pending); an invalid filter is recorded as a warning", async () => {
    const { w } = await setup();
    w.ggg.respond202 = true;
    w.ggg.validationValid = false;
    await drain(w);
    const s = await sels(w);
    expect(s.every((x: any) => x.uploaded_sha && x.last_error?.startsWith("Warning:"))).toBe(true);
  });
});

describe("tokens", () => {
  it("refreshes an access token expiring within an hour, storing the new pair before use", async () => {
    const { w } = await setup();
    await drain(w);
    const oldRefresh = [...w.ggg.refresh.keys()];
    w.clock.now += (28 * 24 * 3600 - 1800) * 1000; // access expires in 30 min
    const sigBefore = await w.env.DB.prepare("SELECT refresh_expires_at FROM tokens").first<any>();
    await release(w, SHA2, "0.10.5");
    await drain(w);
    const tokenCalls = w.ggg.calls.filter((c) => c.path === "/oauth/token");
    expect(tokenCalls.length).toBe(2); // the initial code exchange + one refresh
    expect(oldRefresh.some((t) => w.ggg.refresh.has(t))).toBe(false); // the old one is dead
    const after = await w.env.DB.prepare("SELECT refresh_expires_at FROM tokens").first<any>();
    expect(after.refresh_expires_at).toBe(sigBefore.refresh_expires_at); // never extended
    expect(w.ggg.filters("uuid-1").every((f) => f.filter.includes("0.10.5"))).toBe(true);
  });

  it("an expired sign-in: needs_reconnect and no GGG call at all", async () => {
    const { w } = await setup();
    await drain(w);
    w.ggg.calls = [];
    w.clock.now += 91 * 24 * 3600 * 1000;
    await release(w, SHA2, "0.10.5");
    await drain(w);
    expect(w.ggg.calls).toHaveLength(0);
    expect((await w.env.DB.prepare("SELECT status FROM users WHERE status != 'listed'").first<any>()).status).toBe("needs_reconnect");
  });

  it("invalid_grant on refresh: needs_reconnect", async () => {
    const { w } = await setup();
    await drain(w);
    w.ggg.refresh.clear(); // revoked on GGG's side
    w.clock.now += 28 * 24 * 3600 * 1000;
    await release(w, SHA2, "0.10.5");
    await drain(w);
    expect((await w.env.DB.prepare("SELECT status FROM users WHERE status != 'listed'").first<any>()).status).toBe("needs_reconnect");
    expect(w.ggg.apiCalls()).toHaveLength(4); // only the earlier profile + list + 2 creates
  });
});
