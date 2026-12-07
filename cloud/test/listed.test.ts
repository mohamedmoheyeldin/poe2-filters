import { describe, expect, it } from "vitest";
import { rebaseFilter } from "../src/community/publish";
import { neverSinkId, starters, syncListed } from "../src/community/listed";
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
  it("lists every NeverSink filter, unchanged, labelled as NeverSink's", async () => {
    const { w, c } = await ready();
    const list = await j(await request(w, "/api/filters?source=neversink"));
    expect(list.items.length).toBe(Math.min(c.entries.length, 24));
    expect(list.items[0]).toMatchObject({ source: "neversink", author: "NeverSink", classes: ["Any"] });
    // The text is NeverSink's release copy; the editor can start from it.
    const id = neverSinkId(c.entries[0].key);
    expect(await (await request(w, `/api/filters/${id}/text`)).text()).toBe(MINI);
    const d = await j(await request(w, `/api/filters/${id}`));
    expect(d.recipe).toEqual({ v: 1, base: { level: c.entries[0].level, style: c.entries[0].style } });
    expect(d.versions[0].version).toBe("0.10.4");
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
    const ranger = await j(await request(w, "/api/filters?source=poe2filters&class=Ranger"));
    expect(ranger.items.some((f: any) => f.name === "Ranger Mapping Starter")).toBe(true);
  });
});
