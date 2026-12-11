import { describe, expect, it } from "vitest";
import { rebaseFilter } from "../src/community/publish";
import { featuredIds, starters, syncListed } from "../src/community/listed";
import { latestCatalog } from "../src/shared/catalog";
import { LAUNCH_1_0 } from "../src/shared/lists";
import { isRebase } from "../src/types";
import { release, request, world } from "./helpers";

const j = async (r: Response) => (await r.json()) as any;

async function ready() {
  const w = await world();
  await release(w, "a".repeat(40), "0.10.4");
  const c = (await latestCatalog(w.env))!;
  // Like the queue consumer once the release is stored (or the next cron run).
  await syncListed(w.env, w.deps);
  return { w, c };
}

describe("filters the site lists itself", () => {
  it("builds the starters (per class and purpose) on the queue, credited to poe2filters.com", async () => {
    const { w } = await ready();
    const rebases = w.queue.sent.filter(isRebase);
    const all = starters();
    expect(all.length).toBeGreaterThanOrEqual(16);
    for (const s of all) expect(rebases.map((m) => m.filter_id)).toContain(s.id);
    // Not listed until built.
    expect((await j(await request(w, "/api/filters?source=poe2filters"))).items).toEqual([]);
    const results = await Promise.all(all.map((s) => rebaseFilter(w.env, w.deps, s.id)));
    for (const r of results) expect(r, results.join(" / ")).toMatch(/^rebased to 1\.0\.0|^attention: base gone/);
    expect(results.filter((r) => r.startsWith("rebased")).length).toBeGreaterThan(4);
    const list = await j(await request(w, "/api/filters?source=poe2filters"));
    expect(list.items.length).toBeGreaterThan(0);
    expect(list.items[0]).toMatchObject({ source: "poe2filters", author: "PoE2 Filters", version: "1.0.0" });
    const ranger = await j(await request(w, "/api/filters?source=poe2filters&class=Ranger&q=Ranger"));
    expect(ranger.items.some((f: any) => f.name === "Ranger Mapping")).toBe(true);
    // The default list leads with a few picks for new players (featuredIds).
    const featured = await j(await request(w, "/api/filters"));
    expect(featured.items[0].source).toBe("poe2filters");
    expect(featured.items[0].id).toBe("flt_p2femberstrict");
    expect(featuredIds().length).toBeGreaterThan(0);
    // Filters by another author that older versions listed are gone, and can't be asked for.
    expect(featured.items.every((f: any) => f.source !== "neversink")).toBe(true);
    // Idempotent: a second run changes nothing.
    expect(await syncListed(w.env, w.deps)).toBe(0);
    const every = await j(await request(w, "/api/filters?class=Any&source=poe2filters"));
    expect(every.items.every((f: any) => f.classes.includes("Any"))).toBe(true);
    // Search facets: look, mood, loudness, economy, popularity.
    const pick = list.items.find((f: any) => f.look);
    expect(pick).toBeTruthy();
    const byLook = await j(await request(w, `/api/filters?look=${pick.look}`));
    expect(byLook.items.length).toBeGreaterThan(0);
    expect(byLook.items.every((f: any) => f.look === pick.look)).toBe(true);
    const { TEMPLATES } = await import("../src/filter/template");
    const darkLooks = TEMPLATES.filter((t) => t.family === "dark" || t.tags.includes("dark")).map((t) => t.id);
    const moody = await j(await request(w, "/api/filters?mood=dark&source=poe2filters"));
    expect(moody.items.every((f: any) => darkLooks.includes(f.look))).toBe(true);
    const quiet = await j(await request(w, "/api/filters?loudness=quiet&source=poe2filters"));
    expect(quiet.items.every((f: any) => f.loudness === "quiet")).toBe(true);
    const popular = await j(await request(w, "/api/filters?minDownloads=1"));
    expect(popular.items).toEqual([]);
    const fresh = await j(await request(w, "/api/filters?updatedWithin=7&source=poe2filters"));
    expect(fresh.items.length).toBeGreaterThan(0);
    // Drawn with the site's own look: its header and its license, nobody else's name or style tags.
    const built = list.items[0];
    const text = await (await request(w, `/api/filters/${built.id}/text`)).text();
    expect(text).toMatch(/^#::/);
    expect(text).toMatch(/an original poe2filters\.com look \[look:[a-z]+/);
    expect(text).toContain("poe2filters.com's own item dictionary and rules");
    expect(text).toContain("Credit: poe2filters.com by Mohamed Moheyeldin");
    expect(text).not.toMatch(/NeverSink/i);
    expect(text).not.toMatch(/![a-z]+_[a-z0-9]+|%[HD]\d/);
  });

  it("covers every class and ascendancy, every look, and particular needs", () => {
    const all = starters();
    expect(all.length).toBeGreaterThanOrEqual(80);
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
    expect(new Set(all.map((s) => s.fields.name)).size).toBe(all.length);
    expect(new Set(all.map((s) => JSON.stringify(s.recipe))).size).toBe(all.length);
    const asc = new Set(all.flatMap((s) => s.fields.ascendancies ?? []));
    // PoE2 1.0 adds the Duelist's and the Shadow's two ascendancies each (on by itself from launch day).
    expect(asc.size).toBe(LAUNCH_1_0 ? 24 : 20);
    const looks = new Set(all.map((s) => s.recipe.look?.id));
    expect(looks.size).toBeGreaterThanOrEqual(7);
    for (const tag of ["color-blind", "minimal", "quiet", "loud", "large labels"]) expect(all.some((s) => s.fields.buildTags?.includes(tag)), tag).toBe(true);
    for (const s of all) for (const t of s.fields.buildTags ?? []) expect(t, s.id).toMatch(/^[a-z0-9][a-z0-9 -]{0,23}$/);
  });
});
