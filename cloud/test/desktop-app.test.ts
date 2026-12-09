import { describe, expect, it } from "vitest";
import { latestCatalog } from "../src/github/release";
import type { Recipe } from "../src/filter/recipe";
import type { PublishFields } from "../src/shared/manifest";
import { MINI } from "./fixtures/mini-filter";
import { release, request, signInWeb, world } from "./helpers";

/** What the desktop app reads from the site: share-link filters and the versions of listed filters. */
const recipe: Recipe = { v: 1, base: { level: 3, style: "NORMAL" }, tiers: { currency: { "Chaos Orb": "s" } } };

async function ready() {
  const w = await world();
  await release(w, "a".repeat(40), "0.10.4");
  const c = await latestCatalog(w.env);
  const entry = c!.entries.find((e) => e.key === "3-STRICT|NORMAL")!;
  await w.env.FILTERS.put(entry.r2_key, MINI);
  return w;
}

/** The editor's encodeRecipe (cloud/src/editor/state.ts), in Node. */
async function shareCode(doc: unknown): Promise<string> {
  const out = new Blob([new TextEncoder().encode(JSON.stringify(doc))]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return Buffer.from(await new Response(out).arrayBuffer()).toString("base64url");
}

describe("desktop app: share-link filters", () => {
  it("builds the editor's filter from a share code", async () => {
    const w = await ready();
    const code = await shareCode({ name: "My Ranger", recipe });
    const res = await request(w, `/api/recipe-filter?f=${code}`);
    expect(res.status).toBe(200);
    expect(decodeURIComponent(res.headers.get("x-filter-name")!)).toBe("My Ranger");
    expect(res.headers.get("x-filter-rev")).toMatch(/^own-\d+\.\d+\.\d+:[0-9a-f]{20}$/);
    const text = await res.text();
    expect(text).toContain("Chaos Orb");
    expect(text.length).toBeGreaterThan(100);
  });

  it("refuses codes that aren't the editor's", async () => {
    const w = await ready();
    expect((await request(w, "/api/recipe-filter?f=not-a-code")).status).toBe(400);
    expect((await request(w, "/api/recipe-filter")).status).toBe(400);
    const wrong = await shareCode({ name: "x", recipe: { v: 9 } });
    expect((await request(w, `/api/recipe-filter?f=${wrong}`)).status).toBe(400);
  });
});

describe("desktop app: listed filter versions", () => {
  it("answers versions by id or slug, and leaves unknown ones out", async () => {
    const w = await ready();
    const a = await signInWeb(w, "uuid-a", "Alice#1");
    const fields: PublishFields = {
      name: "Ranger Leveling Soft", description: "Shows every bow and quiver while leveling, louder exalts.",
      purpose: ["leveling"], classes: ["Ranger"], ascendancies: ["Deadeye"], buildTags: ["bow"], strictness: "strict", gameVersion: "0.5",
    };
    const pub = await request(w, "/api/publish", { method: "POST", cookie: a.sid, csrf: a.csrf, body: JSON.stringify({ fields, recipe }) });
    expect(pub.status).toBe(200);
    const m = ((await pub.json()) as any).manifest;
    const res = await request(w, `/api/filters/versions?ids=${m.id},${m.slug},nope`);
    expect(res.status).toBe(200);
    const items = ((await res.json()) as any).items;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: m.id, slug: m.slug, version: "1.0.0", status: "live" });
    expect(((await (await request(w, "/api/filters/versions")).json()) as any).items).toEqual([]);
  });
});
