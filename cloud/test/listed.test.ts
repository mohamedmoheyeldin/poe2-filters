import { describe, expect, it } from "vitest";
import { rebaseFilter } from "../src/community/publish";
import { featuredIds, neverSinkId, starters, syncListed } from "../src/community/listed";
import { latestCatalog } from "../src/github/release";
import { isRebase } from "../src/types";
import { MINI } from "./fixtures/mini-filter";
import { ORIGIN, release, request, world } from "./helpers";

const j = async (r: Response) => (await r.json()) as any;

async function ready() {
  const w = await world();
  await release(w, "a".repeat(40), "0.10.4");
  const c = (await latestCatalog(w.env))!;
  for (const e of c.entries) await w.env.FILTERS.put(e.r2_key, MINI);
  // Like the queue consumer once the release is stored (or the next cron run).
  await syncListed(w.env, w.deps);
  return { w, c };
}

describe("filters the site lists itself", () => {
  it("lists every NeverSink filter, unchanged, labeled as NeverSink's", async () => {
    const { w, c } = await ready();
    const list = await j(await request(w, "/api/filters?source=neversink"));
    expect(list.items.length).toBe(Math.min(c.entries.length, 24));
    expect(list.items[0]).toMatchObject({ source: "neversink", author: "NeverSink", classes: ["Any"] });
    // The list says how many match in all, so the page can show "Page 2 of N".
    expect(list.total).toBe(c.entries.length);
    expect(list.pages).toBe(Math.max(1, Math.ceil(c.entries.length / 24)));
    const plain = await j(await request(w, "/api/filters"));
    expect(plain.total).toBeGreaterThanOrEqual(plain.items.length);
    expect(plain.pages).toBe(Math.max(1, Math.ceil(plain.total / 24)));
    // The text is NeverSink's release copy; the editor can start from it.
    const id = neverSinkId(c.entries[0].key);
    expect(await (await request(w, `/api/filters/${id}/text`)).text()).toBe(MINI);
    const d = await j(await request(w, `/api/filters/${id}`));
    expect(d.recipe).toEqual({ v: 1, base: { level: c.entries[0].level, style: c.entries[0].style } });
    expect(d.versions[0].version).toBe(d.version); // the current version leads the history
    const dl = await request(w, `/download/filter/${id}`);
    expect(dl.status).toBe(200);
    // Players can rate NeverSink's filters too (longer ids than published ones).
    const rated = await request(w, `/api/filters/${id}/rate`, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" }, body: JSON.stringify({ stars: 5 }) });
    expect(rated.status).toBe(200);
    // Idempotent: a second run on the same release changes nothing.
    expect(await syncListed(w.env, w.deps)).toBe(0);
    // NeverSink's filters don't crowd the community top lists.
    const { rebuildCharts } = await import("../src/community/charts");
    await rebuildCharts(w.env, w.deps);
    const charts = await j(await request(w, "/api/charts"));
    expect(charts.charts.top.every((f: any) => f.source !== "neversink")).toBe(true);
  });

  it("builds the starters (per class and purpose) on the queue, credited to poe2filters.com", async () => {
    const { w } = await ready();
    const rebases = w.queue.sent.filter(isRebase);
    const all = starters();
    expect(all.length).toBeGreaterThanOrEqual(16);
    for (const s of all) expect(rebases.map((m) => m.filter_id)).toContain(s.id);
    // Not listed until built.
    expect((await j(await request(w, "/api/filters?source=poe2filters"))).items).toEqual([]);
    const results = await Promise.all(all.map((s) => rebaseFilter(w.env, w.deps, s.id)));
    // The test release only has some strictness levels: starters on the others wait for their base.
    for (const r of results) expect(r, results.join(" / ")).toMatch(/^rebased to 1\.0\.0|^attention: base gone/);
    expect(results.filter((r) => r.startsWith("rebased")).length).toBeGreaterThan(4);
    const list = await j(await request(w, "/api/filters?source=poe2filters"));
    expect(list.items.length).toBeGreaterThan(0);
    expect(list.items[0]).toMatchObject({ source: "poe2filters", author: "PoE2 Filters", version: "1.0.0" });
    const ranger = await j(await request(w, "/api/filters?source=poe2filters&class=Ranger&q=Ranger"));
    expect(ranger.items.some((f: any) => f.name === "Ranger Mapping")).toBe(true);
    // The default list leads with the site's own filters and shows only NeverSink's Normal style;
    // his other styles appear when asked for.
    const featured = await j(await request(w, "/api/filters"));
    expect(featured.items[0].source).toBe("poe2filters");
    const all_ = [...featured.items];
    for (let p = 1; p < 10 && all_.length % 24 === 0; p++) all_.push(...(await j(await request(w, `/api/filters?page=${p}`))).items);
    const ns = all_.filter((f: any) => f.source === "neversink");
    expect(ns.length).toBeGreaterThan(0);
    expect(ns.every((f: any) => f.baseKey.endsWith("|NORMAL"))).toBe(true);
    // A few picks for new players lead (featuredIds, NeverSink's Strict among them); after them the
    // site's own filters come before NeverSink's.
    const picks = new Set(featuredIds());
    expect(all_[0].id).toBe("flt_p2femberstrict");
    const rest = all_.filter((f: any) => !picks.has(f.id));
    const firstNs = rest.findIndex((f: any) => f.source === "neversink");
    expect(rest.slice(firstNs).every((f: any) => f.source === "neversink")).toBe(true);
    const dark = await j(await request(w, "/api/filters?style=DARKMODE"));
    expect(dark.items.every((f: any) => f.baseKey.endsWith("|DARKMODE"))).toBe(true);
    const every = await j(await request(w, "/api/filters?class=Any&source=poe2filters"));
    expect(every.items.every((f: any) => f.classes.includes("Any"))).toBe(true);
    // Search facets: look, mood, loudness, economy, popularity.
    const pick = list.items.find((f: any) => f.look && f.look !== "neversink");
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
    const nsLook = await j(await request(w, "/api/filters?look=neversink"));
    expect(nsLook.items.every((f: any) => f.source === "neversink")).toBe(true);
    const live = await j(await request(w, "/api/filters?economy=live&source=neversink"));
    expect(live.items).toEqual([]);
    const popular = await j(await request(w, "/api/filters?minDownloads=1"));
    expect(popular.items).toEqual([]);
    const fresh = await j(await request(w, "/api/filters?updatedWithin=7&source=poe2filters"));
    expect(fresh.items.length).toBeGreaterThan(0);
    // Drawn with the site's own look: our header, our credits, no NeverSink style tags.
    const built = list.items[0];
    const text = await (await request(w, `/api/filters/${built.id}/text`)).text();
    expect(text).toMatch(/^#::/);
    expect(text).toMatch(/an original poe2filters\.com look \[look:[a-z]+/);
    expect(text).toContain("poe2filters.com's own item dictionary and rules");
    expect(text).toContain("Copyright (c) 2026 poe2filters.com");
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
    expect(asc.size).toBe(20);
    const looks = new Set(all.map((s) => s.recipe.look?.id));
    expect(looks.size).toBeGreaterThanOrEqual(7);
    for (const tag of ["color-blind", "minimal", "quiet", "loud", "large labels"]) expect(all.some((s) => s.fields.buildTags?.includes(tag)), tag).toBe(true);
    for (const s of all) for (const t of s.fields.buildTags ?? []) expect(t, s.id).toMatch(/^[a-z0-9][a-z0-9 -]{0,23}$/);
  });
});
