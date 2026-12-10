import { OWN_BASE_VERSION } from "../src/filter/own/rules";
import { describe, expect, it } from "vitest";
import { drain, release, request, signInWeb, world } from "./helpers";

async function ready() {
  const w = await world();
  await release(w, "a".repeat(40), "0.10.4");
  return { w, ...(await signInWeb(w)) };
}
const put = (w: any, sid: string, csrf: string, selections: unknown[]) =>
  request(w, "/api/selections", { method: "PUT", cookie: sid, csrf, body: JSON.stringify({ selections }) });

describe("API", () => {
  it("public: health and catalog; everything else needs sign-in", async () => {
    const { w } = await ready();
    const cat = (await (await request(w, "/api/catalog")).json()) as any;
    expect(cat.filters).toHaveLength(7);
    expect(cat.filters[0]).toEqual({ key: "0-SOFT|NORMAL", strictness: "0-SOFT", level: 0, style: "NORMAL", default_name: "PoE2 Filters Bonfire" });
    expect((await request(w, "/api/me")).status).toBe(401);
    expect((await request(w, "/api/selections")).status).toBe(401);
  });

  it("/api/me shows account, status, expiry and a CSRF token for web sessions", async () => {
    const { w, sid } = await ready();
    const me = (await (await request(w, "/api/me", { cookie: sid })).json()) as any;
    expect(me).toMatchObject({ account_name: "Exile#1234", status: "active", auto_update: true, filter_cap: 10, session: "web" });
    expect(me.csrf).toMatch(/^[0-9a-f]{32}$/);
  });

  it("cookie requests that change state need same-origin and the CSRF header", async () => {
    const { w, sid, csrf } = await ready();
    const body = JSON.stringify({ selections: [] });
    expect((await request(w, "/api/selections", { method: "PUT", cookie: sid, body })).status).toBe(403);
    expect((await request(w, "/api/selections", { method: "PUT", cookie: sid, csrf, body, headers: { origin: "https://evil.example" } })).status).toBe(403);
    expect((await request(w, "/api/selections", { method: "PUT", cookie: sid, csrf, body })).status).toBe(200);
  });

  it("validates selections: catalog keys only, cap, names", async () => {
    const { w, sid, csrf } = await ready();
    expect((await put(w, sid, csrf, [{ filter_key: "9-NOPE|NORMAL" }])).status).toBe(400);
    expect((await put(w, sid, csrf, [{ filter_key: "0-SOFT|NORMAL", display_name: "x".repeat(65) }])).status).toBe(400);
    expect((await put(w, sid, csrf, [{ filter_key: "0-SOFT|NORMAL", display_name: "bad\u0007name" }])).status).toBe(400);
    expect((await put(w, sid, csrf, [{ filter_key: "0-SOFT|NORMAL", display_name: "A" }, { filter_key: "2-SEMI-STRICT|NORMAL", display_name: "A" }])).status).toBe(400);
    await w.env.DB.prepare("INSERT INTO meta VALUES ('account_filter_cap', '1')").run();
    expect((await put(w, sid, csrf, [{ filter_key: "0-SOFT|NORMAL" }, { filter_key: "2-SEMI-STRICT|NORMAL" }])).status).toBe(400);
  });

  it("saving selections queues one sync; unchanged saves queue nothing", async () => {
    const { w, sid, csrf } = await ready();
    await put(w, sid, csrf, [{ filter_key: "0-SOFT|NORMAL" }]);
    expect(w.queue.take()).toEqual([{ account_uuid: "uuid-1", reason: "selection" }]);
    await put(w, sid, csrf, [{ filter_key: "0-SOFT|NORMAL" }]);
    expect(w.queue.take()).toEqual([]);
  });

  it("per-filter status: pending, then up to date with the version", async () => {
    const { w, sid, csrf } = await ready();
    const before = (await (await put(w, sid, csrf, [{ filter_key: "0-SOFT|NORMAL" }])).json()) as any;
    expect(before.selections[0].status).toBe("pending");
    await drain(w);
    const after = (await (await request(w, "/api/selections", { cookie: sid })).json()) as any;
    expect(after.selections[0]).toMatchObject({ status: "up_to_date", version: OWN_BASE_VERSION });
  });

  it("Sync now: at most once per 10 minutes", async () => {
    const { w, sid, csrf } = await ready();
    expect((await request(w, "/api/sync-now", { method: "POST", cookie: sid, csrf })).status).toBe(200);
    const again = await request(w, "/api/sync-now", { method: "POST", cookie: sid, csrf });
    expect(again.status).toBe(429);
    expect(Number(again.headers.get("retry-after"))).toBe(600);
    w.clock.now += 601_000;
    expect((await request(w, "/api/sync-now", { method: "POST", cookie: sid, csrf })).status).toBe(200);
  });

  it("disconnect deletes everything for the account and clears the cookie", async () => {
    const { w, sid, csrf } = await ready();
    await put(w, sid, csrf, [{ filter_key: "0-SOFT|NORMAL" }]);
    const res = await request(w, "/api/disconnect", { method: "POST", cookie: sid, csrf });
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
    for (const t of ["users", "tokens", "selections", "sessions"]) {
      expect(await w.env.DB.prepare(`SELECT COUNT(*) n FROM ${t}${t === "users" ? " WHERE status != 'listed'" : ""}`).first("n")).toBe(0);
    }
    expect((await request(w, "/api/me", { cookie: sid })).status).toBe(401);
  });

  it("is rate limited per IP", async () => {
    const w = await world({ API_LIMITER: { limit: async () => ({ success: false }) } as any });
    expect((await request(w, "/api/health")).status).toBe(429);
  });
});
