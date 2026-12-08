import { describe, expect, it, vi } from "vitest";
import { latestCatalog } from "../src/github/release";
import { cleanBio, cleanLinks, cleanName, isLoopback, PUBLISHERS_PER_IP_DAY } from "../src/community/publishers";
import type { Recipe } from "../src/filter/recipe";
import type { PublishFields } from "../src/shared/manifest";
import { codeHash } from "../src/util/beta";
import { MINI } from "./fixtures/mini-filter";
import { release, request, world, type World } from "./helpers";

const fields: PublishFields = {
  name: "Ranger Leveling Soft",
  description: "Shows every bow and quiver while leveling, louder exalts.",
  purpose: ["leveling"],
  classes: ["Ranger"],
  ascendancies: ["Deadeye"],
  buildTags: ["bow"],
  strictness: "strict",
  gameVersion: "0.5",
};
const recipe: Recipe = { v: 1, base: { level: 3, style: "NORMAL" }, tiers: { currency: { "Chaos Orb": "s" } } };
const j = async (r: Response) => (await r.json()) as any;
const ADMIN = "P2F-AB12C-DE34F-GH56J-KM78N-PQ90R-ST12V";

async function ready(overrides = {}) {
  // Sign-in parked, as on the real site.
  const w = await world({ FEATURE_POE_SYNC: "off", BETA_TESTERS: `owner:${await codeHash(ADMIN)}`, ADMIN_TESTERS: "owner", ...overrides });
  await release(w, "a".repeat(40), "0.10.4");
  const c = await latestCatalog(w.env);
  await w.env.FILTERS.put(c!.entries.find((e) => e.key === "3-STRICT|NORMAL")!.r2_key, MINI);
  return w;
}
const make = (w: World, displayName: string, avatar = "class:Ranger", ip = "1.1.1.1") =>
  request(w, "/api/publishers", { method: "POST", body: JSON.stringify({ displayName, avatar }), headers: { "cf-connecting-ip": ip } });
const as = (key: string, init: RequestInit = {}) => ({ ...init, headers: { ...(init.headers as Record<string, string>), "x-publisher-key": key } });

describe("publisher keys", () => {
  it("names: cleaned, no # or reserved names", () => {
    expect(cleanName("  Ziggy   the  Bold ")).toEqual({ name: "Ziggy the Bold" });
    expect(cleanName("Z")).toHaveProperty("error");
    expect(cleanName("Ziggy #4f2a")).toHaveProperty("error");
    expect(cleanName("NeverSink")).toHaveProperty("error");
    expect(cleanName("PoE2 Filters")).toHaveProperty("error");
  });

  it("makes a publisher with a key shown once; only the hash is stored", async () => {
    const w = await ready();
    const res = await make(w, "Ziggy");
    expect(res.status).toBe(201);
    const { publisher, key } = await j(res);
    expect(publisher).toMatchObject({ displayName: "Ziggy", avatar: "class:Ranger", verified: false });
    expect(publisher.id).toMatch(/^pub_[a-z0-9]{10}$/);
    expect(publisher.tag).toMatch(/^[0-9a-f]{4}$/);
    expect(key).toMatch(/^p2fk_[A-Za-z0-9_-]{43}$/);
    const row = await w.env.DB.prepare("SELECT key_hash FROM publishers WHERE id = ?").bind(publisher.id).first<{ key_hash: string }>();
    expect(row!.key_hash).not.toContain(key.slice(5));
    expect((await j(await request(w, "/api/publishers/me", as(key)))).publisher.id).toBe(publisher.id);
    expect((await request(w, "/api/publishers/me", as("p2fk_" + "x".repeat(43)))).status).toBe(401);
    // Unknown avatars fall back to the generated one.
    expect((await j(await make(w, "Other", "http://evil/x.png", "2.2.2.2"))).publisher.avatar).toBe("ident");
  });

  it("skips the daily cap only for a site running on this computer", () => {
    expect(isLoopback(new Request("http://127.0.0.1:8788/api/publishers"))).toBe(true);
    expect(isLoopback(new Request("http://localhost:8788/api/publishers", { headers: { "cf-connecting-ip": "::1" } }))).toBe(true);
    expect(isLoopback(new Request("http://localhost:8788/api/publishers", { headers: { "cf-connecting-ip": "1.2.3.4" } }))).toBe(false);
    expect(isLoopback(new Request("https://poe2filters.com/api/publishers", { headers: { "cf-connecting-ip": "127.0.0.1" } }))).toBe(false);
  });

  it("limits new publishers per connection, and refuses other sites", async () => {
    const w = await ready();
    for (let i = 0; i < PUBLISHERS_PER_IP_DAY; i++) expect((await make(w, `P${i}x`)).status).toBe(201);
    expect((await make(w, "Pmax")).status).toBe(429);
    expect((await make(w, "Fine", "ident", "9.9.9.9")).status).toBe(201);
    const evil = await request(w, "/api/publishers", { method: "POST", body: JSON.stringify({ displayName: "Evil" }), headers: { origin: "https://evil.example" } });
    expect(evil.status).toBe(403);
  });

  it("publishes, updates and removes with the key; others can't", async () => {
    const w = await ready();
    const a = (await j(await make(w, "Ziggy"))).key;
    const b = (await j(await make(w, "Bob", "ident", "2.2.2.2"))).key;
    expect((await request(w, "/api/publish", { method: "POST", body: JSON.stringify({ fields, recipe }) })).status).toBe(401);
    const res = await request(w, "/api/publish", as(a, { method: "POST", body: JSON.stringify({ fields, recipe }) }));
    expect(res.status).toBe(200);
    const m = (await j(res)).manifest;
    expect(m.author.displayName).toBe("Ziggy");

    const card = (await j(await request(w, "/api/filters?source=community"))).items[0];
    expect(card).toMatchObject({ author: "Ziggy", authorAvatar: "class:Ranger" });
    expect(card.authorTag).toMatch(/^[0-9a-f]{4}$/);
    expect(card.authorId).toMatch(/^pub_/);
    expect((await j(await request(w, `/api/filters/${m.id}`, as(a)))).owned).toBe(true);
    expect((await j(await request(w, `/api/filters/${m.id}`, as(b)))).owned).toBe(false);

    // Bob can't publish a version of Ziggy's filter or remove it.
    const steal = await request(w, "/api/publish", as(b, { method: "POST", body: JSON.stringify({ filterId: m.id, fields, recipe: { ...recipe, fontShift: 2 } }) }));
    expect(steal.status).toBeGreaterThanOrEqual(400);
    expect((await request(w, `/api/filters/${m.id}`, as(b, { method: "DELETE" }))).status).toBe(404);

    const v2 = await request(w, "/api/publish", as(a, { method: "POST", body: JSON.stringify({ filterId: m.id, fields, recipe: { ...recipe, fontShift: 2 } }) }));
    expect((await j(v2)).manifest.version).toBe("1.0.1");
    expect((await j(await request(w, "/api/my-filters", as(a)))).items).toHaveLength(1);

    // Creator page.
    const page = await j(await request(w, `/api/publishers/${card.authorId}`));
    expect(page.publisher).toMatchObject({ displayName: "Ziggy", tag: card.authorTag });
    expect(page.filters.map((f: any) => f.id)).toEqual([m.id]);
    expect((await j(await request(w, `/api/filters?publisher=${card.authorId}`))).items).toHaveLength(1);

    // Renaming shows everywhere; rotating the key retires the old one.
    await request(w, "/api/publishers/me", as(a, { method: "PATCH", body: JSON.stringify({ displayName: "Ziggy Two" }) }));
    expect((await j(await request(w, `/api/filters/${m.id}`))).author).toBe("Ziggy Two");
    const { key: a2 } = await j(await request(w, "/api/publishers/me/rotate", as(a, { method: "POST" })));
    expect((await request(w, "/api/publishers/me", as(a))).status).toBe(401);
    expect((await request(w, `/api/filters/${m.id}`, as(a2, { method: "DELETE" }))).status).toBe(200);
    expect((await request(w, `/api/filters/${m.id}`)).status).toBe(404);
  });

  it("profile: bio and https links, cleaned, shown on the public page", async () => {
    expect(cleanBio("Hi\r\nthere\u0007")).toEqual({ bio: "Hi\nthere" });
    expect(cleanBio("x".repeat(281))).toHaveProperty("error");
    expect(cleanLinks(["twitch.tv/ziggy", "https://youtube.com/@z", "https://youtube.com/@z"])).toEqual({ links: ["https://twitch.tv/ziggy", "https://youtube.com/@z"] });
    expect(cleanLinks(["javascript:alert(1)"])).toHaveProperty("error");
    expect(cleanLinks(["http://plain.example"])).toHaveProperty("error");
    expect(cleanLinks(["https://user:pw@x.example"])).toHaveProperty("error");
    expect(cleanLinks(["a.io", "b.io", "c.io", "d.io"])).toHaveProperty("error");
    const w = await ready();
    const { key, publisher } = await j(await make(w, "Ziggy"));
    expect(publisher).toMatchObject({ bio: "", links: [] });
    const res = await request(w, "/api/publishers/me", as(key, { method: "PATCH", body: JSON.stringify({ bio: "Bow filters.", links: ["twitch.tv/ziggy"] }) }));
    expect(res.status).toBe(200);
    expect((await j(res)).publisher).toMatchObject({ displayName: "Ziggy", bio: "Bow filters.", links: ["https://twitch.tv/ziggy"] });
    expect((await request(w, "/api/publishers/me", as(key, { method: "PATCH", body: JSON.stringify({ links: ["ftp://x.io"] }) }))).status).toBe(400);
    const page = await j(await request(w, `/api/publishers/${publisher.id}`));
    expect(page.publisher).toMatchObject({ bio: "Bow filters.", links: ["https://twitch.tv/ziggy"] });
  });

  it("rating and reporting need no account: one rating per person", async () => {
    const w = await ready();
    const a = (await j(await make(w, "Ziggy"))).key;
    const m = (await j(await request(w, "/api/publish", as(a, { method: "POST", body: JSON.stringify({ fields, recipe }) })))).manifest;
    const rate = (stars: number, ip: string, extra: Record<string, string> = {}) =>
      request(w, `/api/filters/${m.id}/rate`, { method: "POST", body: JSON.stringify({ stars }), headers: { "cf-connecting-ip": ip, ...extra } });
    expect((await rate(5, "1.1.1.1", { "x-publisher-key": a })).status).toBe(400); // own filter
    expect(await j(await rate(4, "5.5.5.5"))).toMatchObject({ rating: 4, ratingCount: 1 });
    expect(await j(await rate(2, "5.5.5.5"))).toMatchObject({ rating: 2, ratingCount: 1 }); // changed, not added
    expect(await j(await rate(4, "6.6.6.6"))).toMatchObject({ rating: 3, ratingCount: 2 });
    const d = await j(await request(w, `/api/filters/${m.id}`, { headers: { "cf-connecting-ip": "5.5.5.5" } }));
    expect(d.myRating).toBe(2);
    const evil = await request(w, `/api/filters/${m.id}/rate`, { method: "POST", body: JSON.stringify({ stars: 1 }), headers: { origin: "https://evil.example" } });
    expect(evil.status).toBe(403);

    const report = () => request(w, `/api/filters/${m.id}/report`, { method: "POST", body: JSON.stringify({ reason: "copied" }), headers: { "cf-connecting-ip": "7.7.7.7" } });
    expect((await report()).status).toBe(200);
    expect((await report()).status).toBe(200);
    const n = await w.env.DB.prepare("SELECT COUNT(*) AS n FROM reports").first<{ n: number }>();
    expect(n!.n).toBe(1); // the same person's second report isn't counted twice
  });

  it("publishes a module: only its parts are kept, and it's listed under modules", async () => {
    const w = await ready();
    const a = (await j(await make(w, "Ziggy"))).key;
    const body = { kind: "module", fields: { ...fields, name: "Loud currency" }, recipe: { ...recipe, global: { noBeams: true }, prefs: { cls: "Ranger" }, top: "Show" } };
    const m = (await j(await request(w, "/api/publish", as(a, { method: "POST", body: JSON.stringify(body) })))).manifest;
    const d = await j(await request(w, `/api/filters/${m.id}`));
    expect(d.kind).toBe("module");
    expect(d.recipe).toMatchObject({ tiers: recipe.tiers, global: { noBeams: true } });
    expect(d.recipe.prefs).toBeUndefined();
    expect(d.recipe.top).toBeUndefined();
    expect((await j(await request(w, "/api/filters?source=community&kind=module"))).items.map((x: any) => x.id)).toEqual([m.id]);
    expect((await j(await request(w, "/api/filters?source=community"))).items).toHaveLength(0); // not among whole filters
  });

  it("admin hides and shows a filter", async () => {
    const w = await ready();
    const a = (await j(await make(w, "Ziggy"))).key;
    const m = (await j(await request(w, "/api/publish", as(a, { method: "POST", body: JSON.stringify({ fields, recipe }) })))).manifest;
    const login = await request(w, "/beta", { method: "POST", body: new URLSearchParams({ code: ADMIN, next: "/admin" }), headers: { "content-type": "application/x-www-form-urlencoded" } });
    const cookie = login.headers.get("set-cookie")!.split(";")[0];
    const list = await j(await request(w, "/api/admin/filters", { headers: { cookie } }));
    expect(list.filters[0]).toMatchObject({ id: m.id, author: "Ziggy" });
    expect((await request(w, `/api/admin/filters/${m.id}`, { method: "POST", headers: { cookie }, body: JSON.stringify({ status: "hidden" }) })).status).toBe(200);
    expect((await request(w, `/api/filters/${m.id}`)).status).toBe(404);
    expect((await j(await request(w, "/api/filters?source=community"))).items).toHaveLength(0);
    expect((await j(await request(w, "/api/admin/overview", { headers: { cookie } }))).stats).toMatchObject({ publishers: 1, hidden: 1 });
    await request(w, `/api/admin/filters/${m.id}`, { method: "POST", headers: { cookie }, body: JSON.stringify({ status: "live" }) });
    expect((await request(w, `/api/filters/${m.id}`)).status).toBe(200);
  });

  it("checks Turnstile when its secret is set", async () => {
    const w = await ready({ TURNSTILE_SECRET: "test-secret" });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const body = new URLSearchParams(String(init?.body));
      return Response.json({ success: body.get("response") === "good-token" });
    });
    expect((await make(w, "Ziggy")).status).toBe(403);
    const ok = await request(w, "/api/publishers", { method: "POST", body: JSON.stringify({ displayName: "Ziggy", turnstile: "good-token" }) });
    expect(ok.status).toBe(201);
    expect(String(fetchMock.mock.calls.at(-1)![0])).toContain("challenges.cloudflare.com/turnstile/v0/siteverify");
  });
});
