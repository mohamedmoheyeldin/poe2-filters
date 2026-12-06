/** Spec §13 acceptance criteria, against the mock GGG and GitHub. */
import { describe, expect, it } from "vitest";
import { getMeta } from "../src/db/meta";
import { createSession } from "../src/db/sessions";
import { runScheduled } from "../src/sync/scheduler";
import { drain, release, request, signInWeb, world, type World } from "./helpers";

async function subscribed() {
  const w = await world();
  await release(w, "a".repeat(40), "0.10.4");
  const s = await signInWeb(w);
  await request(w, "/api/selections", {
    method: "PUT", cookie: s.sid, csrf: s.csrf,
    body: JSON.stringify({ selections: [{ filter_key: "0-SOFT|NORMAL" }, { filter_key: "3-STRICT|DARKMODE" }] }),
  });
  await drain(w);
  return { w, ...s };
}

/** 24 h of crons: release check every 30 min + the daily run, draining the queue as the consumer would. */
async function day(w: World) {
  for (let i = 0; i < 48; i++) {
    w.clock.now += 30 * 60_000;
    await runScheduled("*/30 * * * *", w.env, w.deps);
    if (i === 8) await runScheduled("17 4 * * *", w.env, w.deps);
    await drain(w);
  }
}

describe("§13 acceptance", () => {
  it("no new NeverSink SHA -> zero GGG calls across 24 h of crons", async () => {
    const { w } = await subscribed();
    w.ggg.calls = [];
    await day(w);
    expect(w.ggg.calls).toHaveLength(0);
  });

  it("new SHA -> exactly one update per selected filter; the account's filter count doesn't change", async () => {
    const { w } = await subscribed();
    const count = w.ggg.filters("uuid-1").length;
    w.ggg.calls = [];
    await w.gh.publish("b".repeat(40), (await import("./mocks/github")).neverSinkFiles("0.10.5"));
    await day(w);
    expect(w.ggg.apiCalls().filter((c) => c.method === "POST" && c.path.startsWith("/item-filter/"))).toHaveLength(2);
    expect(w.ggg.apiCalls().filter((c) => c.path === "/item-filter" && c.method === "POST")).toHaveLength(0);
    expect(w.ggg.filters("uuid-1")).toHaveLength(count);
  });

  it("a filter deleted on the website -> re-created once; a same-name filter -> adopted, not duplicated", async () => {
    const { w, sid, csrf } = await subscribed();
    const victim = w.ggg.filters("uuid-1")[0];
    w.ggg.accounts.get("uuid-1")!.filters.delete(victim.id);
    await request(w, "/api/sync-now", { method: "POST", cookie: sid, csrf });
    await drain(w);
    w.clock.now += 11 * 60_000;
    await request(w, "/api/sync-now", { method: "POST", cookie: sid, csrf });
    await drain(w);
    expect(w.ggg.filters("uuid-1")).toHaveLength(2);
    expect(w.ggg.filters("uuid-1").filter((f) => f.filter_name === victim.filter_name)).toHaveLength(1);
  });

  it("auto_update=0 -> no uploads until Sync now", async () => {
    const { w, sid, csrf } = await subscribed();
    await request(w, "/api/settings", { method: "PATCH", cookie: sid, csrf, body: JSON.stringify({ auto_update: false }) });
    w.ggg.calls = [];
    await w.gh.publish("b".repeat(40), (await import("./mocks/github")).neverSinkFiles("0.10.5"));
    await day(w);
    expect(w.ggg.calls).toHaveLength(0);
    await request(w, "/api/sync-now", { method: "POST", cookie: sid, csrf });
    await drain(w);
    expect(w.ggg.apiCalls().filter((c) => c.method === "POST")).toHaveLength(2);
  });

  it("expired sign-in -> needs_reconnect, no GGG calls, reconnect shown by /api/me", async () => {
    const { w } = await subscribed();
    // The desktop app's device token outlives the 90-day GGG sign-in (web cookies last 30 days).
    const device = await createSession(w.env, w.deps, "uuid-1", "desktop", "PC");
    w.ggg.calls = [];
    w.clock.now += 91 * 24 * 3600 * 1000;
    await w.gh.publish("b".repeat(40), (await import("./mocks/github")).neverSinkFiles("0.10.5"));
    await day(w);
    expect(w.ggg.calls).toHaveLength(0);
    const me = (await (await request(w, "/api/me", { bearer: device })).json()) as any;
    expect(me.status).toBe("needs_reconnect");
  });

  it("a 429 sets the global backoff; no GGG call happens before it ends", async () => {
    const { w } = await subscribed();
    w.ggg.calls = [];
    w.ggg.force(429, { method: "GET", path: /^\/item-filter$/, headers: { "retry-after": "900" } });
    await w.gh.publish("b".repeat(40), (await import("./mocks/github")).neverSinkFiles("0.10.5"));
    await runScheduled("*/30 * * * *", w.env, w.deps);
    const msg = w.queue.take();
    w.queue.sent.push(...msg);
    const results = await drain(w); // the queue re-delivers after the delay
    const until = Number(await getMeta(w.env, "ggg_backoff_until"));
    expect(results[0].kind).toBe("retry");
    expect(w.ggg.calls[0].status).toBe(429);
    const after429 = w.ggg.calls.slice(1);
    expect(after429.length).toBeGreaterThan(0); // the sync did finish later
    expect(after429.every((c) => c.at >= until)).toBe(true);
    expect(w.ggg.filters("uuid-1").every((f) => f.filter.includes("0.10.5"))).toBe(true);
  });
});

describe("§13: no token or secret in D1 plaintext, logs or responses", () => {
  it("raw GGG tokens and secrets never appear anywhere we can look", async () => {
    const { w, sid } = await subscribed();
    const secrets = [
      ...w.ggg.access.keys(),
      ...w.ggg.refresh.keys(),
      "test-client-secret-value",
      "test-github-token-value",
      sid,
    ];
    // Every D1 table, as text (BLOBs included).
    const tables = ["users", "tokens", "selections", "sessions", "oauth_states", "device_codes", "releases", "meta"];
    let dump = "";
    for (const t of tables) {
      const rows = (await w.env.DB.prepare(`SELECT * FROM ${t}`).all()).results;
      dump += JSON.stringify(rows, (_k, v) => (v instanceof ArrayBuffer ? new TextDecoder().decode(v) : v));
    }
    // Logs, and what the browser / desktop app can read.
    const responses = [
      await (await request(w, "/api/me", { cookie: sid })).text(),
      await (await request(w, "/api/selections", { cookie: sid })).text(),
      await (await request(w, "/api/catalog")).text(),
      await (await request(w, "/api/health")).text(),
    ].join("\n");
    const logs = w.logs.join("\n");
    for (const s of secrets) {
      expect(dump.includes(s), "secret in D1").toBe(false);
      expect(logs.includes(s), "secret in logs").toBe(false);
      expect(responses.includes(s), "secret in a response").toBe(false);
    }
    expect(w.logs.length).toBeGreaterThan(0);
  });
});
