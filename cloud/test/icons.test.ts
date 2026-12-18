import { describe, expect, it } from "vitest";
import { ICONS_KEY, iconPath, parseStatic, refreshIcons } from "../src/art/icons";
import { request, world } from "./helpers";

const STATIC = {
  result: [
    { id: "Currency", label: "Currency", entries: [
      ...Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, text: `Orb ${i}`, image: `/gen/image/Wz${i}/orb.png` })),
      { id: "divine", text: "Divine Orb", image: "https://web.poecdn.com/gen/image/WzDiv/divine.png" },
      { id: "bad", text: "Bad", image: "https://evil.example/x.png" },
    ] },
  ],
};

describe("item pictures", () => {
  it("come from GGG's own trade data, as paths on GGG's image server only", () => {
    const icons = parseStatic(STATIC);
    expect(icons["Divine Orb"]).toBe("/gen/image/WzDiv/divine.png");
    expect(icons["Orb 0"]).toBe("/gen/image/Wz0/orb.png");
    expect(icons.Bad).toBeUndefined();
    expect(iconPath("https://example.com/x.png")).toBeNull();
  });

  it("are read once a day, served at /api/icons, and old price data is removed", async () => {
    const w = await world();
    await w.env.FILTERS.put("prices/latest.json", "{}");
    await w.env.FILTERS.put("prices/icons.json", "{}");
    const hosts: string[] = [];
    const deps = { ...w.deps, fetch: async (input: RequestInfo | URL) => { const u = new URL(String(input)); hosts.push(u.host + u.pathname); return Response.json(STATIC); } };
    expect(await refreshIcons(w.env, deps)).toBe(true);
    expect(await refreshIcons(w.env, deps)).toBe(false); // not again today
    expect(hosts).toEqual(["www.pathofexile.com/api/trade2/data/static"]);
    // The old picture list goes; today's prices (prices/store.ts) stay.
    expect(await w.env.FILTERS.get("prices/icons.json")).toBeNull();
    expect(await w.env.FILTERS.get("prices/latest.json")).not.toBeNull();
    expect(await w.env.FILTERS.get(ICONS_KEY)).not.toBeNull();
    const res = await request(w, "/api/icons");
    expect(await res.json()).toMatchObject({ host: "https://web.poecdn.com", items: { "Divine Orb": "/gen/image/WzDiv/divine.png" } });
    expect((await request(w, "/api/prices")).status).not.toBe(200);
  });

  it("fall back to our drawn icons when GGG's list can't be read", async () => {
    const w = await world();
    const deps = { ...w.deps, fetch: async () => new Response("nope", { status: 403 }) };
    expect(await refreshIcons(w.env, deps)).toBe(false);
    expect((await request(w, "/api/icons")).status).toBe(404);
  });
});
