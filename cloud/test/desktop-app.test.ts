import { describe, expect, it } from "vitest";
import type { Recipe } from "../src/filter/recipe";
import { syncListed } from "../src/community/listed";
import { buildListed, release, request, world } from "./helpers";

/** What the desktop app reads from the site: share-link filters and the versions of listed filters. */
const recipe: Recipe = { v: 1, base: { level: 3, style: "NORMAL" }, tiers: { currency: { "Chaos Orb": "s" } } };

async function ready() {
  const w = await world();
  await release(w, "a".repeat(40), "0.10.4");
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

describe("desktop app: Adaptive Filtering", () => {
  it("builds a main filter for a look, strictness and class", async () => {
    const w = await ready();
    const looks = (await (await request(w, "/api/main-looks")).json()) as { looks: { id: string; name: string }[]; classes: string[] };
    expect(looks.looks.length).toBeGreaterThan(10);
    expect(looks.classes).toContain("Monk");
    const look = looks.looks[0];
    const res = await request(w, `/api/main-filter?look=${look.id}&level=3&cls=Monk`);
    expect(res.status).toBe(200);
    expect(decodeURIComponent(res.headers.get("x-filter-name")!)).toBe(`${look.name} Torch (Monk)`);
    expect(res.headers.get("x-filter-rev")).toMatch(/^own-\d+\.\d+\.\d+:/);
    expect((await res.text()).length).toBeGreaterThan(100);
    // Without a class: the look for every class.
    const all = await request(w, `/api/main-filter?look=${look.id}&level=3`);
    const big = await request(w, `/api/main-filter?look=${look.id}&level=3&size=large`);
    expect(big.status).toBe(200);
    expect(big.headers.get("x-filter-rev")).not.toBe(all.headers.get("x-filter-rev"));
    expect((await request(w, `/api/main-filter?look=${look.id}&level=3&size=huge`)).status).toBe(400);
    expect(decodeURIComponent(all.headers.get("x-filter-name")!)).toBe(`${look.name} Torch`);
    // The site's words for "no fixed class" answer the same file, not an error.
    const allText = await all.text();
    for (const word of ["all", "auto"]) {
      const same = await request(w, `/api/main-filter?look=${look.id}&level=3&cls=${word}`);
      expect(same.status).toBe(200);
      expect(await same.text()).toBe(allText);
    }
  });

  it("plays the game's built-in sounds unless the player picks an extra sound pack", async () => {
    const w = await ready();
    const lists = (await (await request(w, "/api/main-looks")).json()) as { gameSounds: { id: string }[]; soundPacks: { id: string }[] };
    expect(lists.gameSounds.length).toBeGreaterThan(3);
    expect(lists.soundPacks.map((p) => p.id)).toContain("drums");
    const plain = await (await request(w, "/api/main-filter?look=ember&level=3")).text();
    expect(plain).not.toMatch(/CustomAlertSound|\.mp3/);
    expect(plain).toMatch(/PlayAlertSound/);
    const drums = await (await request(w, "/api/main-filter?look=ember&level=3&lib=drums")).text();
    expect(drums).toMatch(/CustomAlertSoundOptional "p2f-drums-/);
    expect(await (await request(w, "/api/main-filter?look=ember&level=3&lib=none")).text()).toBe(plain);
    const set = await (await request(w, `/api/main-filter?look=ember&level=3&pack=${lists.gameSounds[0].id}`)).text();
    expect(set).not.toMatch(/CustomAlertSound/);
    expect(set).not.toBe(plain);
    expect((await request(w, "/api/main-filter?look=ember&level=3&lib=nope")).status).toBe(400);
    expect((await request(w, "/api/main-filter?look=ember&level=3&pack=nope")).status).toBe(400);
    // A player's own filter with an extra pack keeps it, and lib=none takes it out.
    const code = await shareCode({ name: "Loud", recipe: { v: 1, base: { level: 3, style: "NORMAL" }, look: { id: "frost", library: "coin" } } });
    expect(await (await request(w, `/api/main-filter?f=${code}&level=3`)).text()).toMatch(/p2f-coin-/);
    expect(await (await request(w, `/api/main-filter?f=${code}&level=3&lib=none`)).text()).not.toMatch(/CustomAlertSound/);
  });

  it("changes the strictness of any filter: the player's own and listed ones", async () => {
    const w = await ready();
    const mine: Recipe = { v: 1, base: { level: 3, style: "NORMAL" }, look: { id: "frost" }, tiers: { currency: { "Chaos Orb": "s" } } };
    const code = await shareCode({ name: "My Frost", recipe: mine });
    const soft = await request(w, `/api/main-filter?f=${code}&level=1`);
    const strict = await request(w, `/api/main-filter?f=${code}&level=5`);
    expect(soft.status, await soft.clone().text()).toBe(200);
    expect(decodeURIComponent(strict.headers.get("x-filter-name")!)).toBe("My Frost");
    const [a, b] = [await soft.text(), await strict.text()];
    expect(b).toContain("Chaos Orb"); // the player's own changes stay
    expect(a).not.toBe(b); // and the strictness changed
    expect(soft.headers.get("x-filter-rev")).not.toBe(strict.headers.get("x-filter-rev"));
    // Older app versions with class Auto: the class the app saw in the game goes on top of the player's own filter.
    const monk = await request(w, `/api/main-filter?f=${code}&level=1&cls=Monk`);
    const witch = await request(w, `/api/main-filter?f=${code}&level=1&cls=Witch`);
    const [m, wi] = [await monk.text(), await witch.text()];
    expect(m).toContain("Leveling: hide weapons a Monk can't use");
    expect(wi).toContain("Leveling: hide weapons a Witch can't use");
    expect(m).toContain("Chaos Orb");
    expect(a).not.toContain("Leveling: hide weapons");
    expect(monk.headers.get("x-filter-rev")).not.toBe(witch.headers.get("x-filter-rev"));
    expect((await request(w, `/api/main-filter?f=${code}&level=1&cls=Nobody`)).status).toBe(400);
    // One of the site's own filters, by id.
    await syncListed(w.env, w.deps);
    const [id] = await buildListed(w, 1);
    const name = ((await (await request(w, `/api/filters/${id}`)).json()) as any).name;
    const listed = await request(w, `/api/main-filter?filter=${id}&level=4`);
    expect(listed.status, await listed.clone().text()).toBe(200);
    expect(decodeURIComponent(listed.headers.get("x-filter-name")!)).toBe(name);
    expect(await listed.text()).toContain("Chaos Orb");
    expect((await request(w, "/api/main-filter?filter=flt_nope&level=4")).status).toBe(404);
    // An older app that still asks for a look that is no longer offered gets the signature look.
    const old = await request(w, "/api/main-filter?look=neversink&level=3&style=normal");
    expect(old.status, await old.clone().text()).toBe(200);
    const oldText = await old.text();
    expect(oldText).toContain("[look:ember]");
    expect(oldText).not.toMatch(/NeverSink/i);
  });

  it("refuses unknown choices", async () => {
    const w = await ready();
    expect((await request(w, "/api/main-filter?look=nope&level=3")).status).toBe(400);
    expect((await request(w, "/api/main-filter?look=ember&level=9")).status).toBe(400);
    expect((await request(w, "/api/main-filter?look=ember&level=3&cls=Bard")).status).toBe(400);
  });
});

describe("desktop app: listed filter versions", () => {
  it("answers versions by id or slug, and leaves unknown ones out", async () => {
    const w = await ready();
    await syncListed(w.env, w.deps);
    const [id] = await buildListed(w, 1);
    const m = (await (await request(w, `/api/filters/${id}`)).json()) as any;
    const res = await request(w, `/api/filters/versions?ids=${m.id},${m.slug},nope`);
    expect(res.status).toBe(200);
    const items = ((await res.json()) as any).items;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: m.id, slug: m.slug, version: "1.0.0", status: "live" });
    expect(((await (await request(w, "/api/filters/versions")).json()) as any).items).toEqual([]);
  });
});
