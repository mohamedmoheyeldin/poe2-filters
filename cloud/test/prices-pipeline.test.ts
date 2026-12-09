import { describe, expect, it } from "vitest";
import { parse } from "../src/filter/parse";
import { priceMoves, type PriceSheet } from "../src/filter/prices";
import { ownBase } from "../src/filter/own/rules";
import { addToHistory, latestPrices, pickLeague, queueDailyPriceRebuilds, refreshPrices, type PriceHistory } from "../src/prices/ninja";
import { rebaseFilter } from "../src/community/publish";
import { starters, syncListed } from "../src/community/listed";
import { latestCatalog } from "../src/github/release";
import { MINI } from "./fixtures/mini-filter";
import { release, request, world } from "./helpers";

const sheet = (items: Record<string, number>, vol = 50): PriceSheet => ({ league: "Test League", at: Date.UTC(2026, 11, 7) / 1000, items: Object.fromEntries(Object.entries(items).map(([k, div]) => [k, { div, vol }])) });

describe("trade prices from the price source", () => {
  it("come from the current league, are stored hourly and served", async () => {
    expect(pickLeague([{ id: "HC X", name: "" }, { id: "X", name: "" }, { id: "Standard", name: "" }])).toBe("X");
    // Between leagues (only Standard and Hardcore listed), Standard is used.
    expect(pickLeague([{ id: "Standard", name: "" }, { id: "Hardcore", name: "" }])).toBe("Standard");
    const w = await world();
    expect((await request(w, "/api/prices")).status).toBe(404);
    expect(await refreshPrices(w.env, w.deps)).toBe(true);
    expect(await refreshPrices(w.env, w.deps)).toBe(false); // not again within the hour
    const p = (await latestPrices(w.env))!;
    expect(p.league).toBe("Test League");
    expect(p.source).toBe("the price source");
    expect(p.items["Chaos Orb"]).toEqual({ div: 0.08, vol: 50, cat: "Currency" });
    const served = await (await request(w, "/api/prices")).json() as PriceSheet;
    expect(served.items["Divine Orb"].div).toBe(1);
    const health = await (await request(w, "/api/health")).json() as { prices: { source: string; league: string; stale: boolean } };
    expect(health.prices).toMatchObject({ source: "the price source", league: "Test League", stale: false });
    const h = await (await request(w, "/api/prices/history")).json() as PriceHistory;
    expect(h.league).toBe("Test League");
    expect(h.days[0].items["Chaos Orb"]).toBe(0.08);
  });

  it("keep one price per day for 14 days, and start over in a new league", () => {
    let h: PriceHistory | null = null;
    for (let d = 0; d < 20; d++) {
      const s = sheet({ "Chaos Orb": 0.01 * (d + 1) });
      h = addToHistory(h, { ...s, at: s.at + d * 86400 });
    }
    expect(h!.days).toHaveLength(14);
    expect(addToHistory(h, { ...sheet({ "Chaos Orb": 1 }), league: "Next League" }).days).toHaveLength(1);
  });

  it("never hide an item our own tiers show, and lower a tier by one step at most", () => {
    const nodes = parse(ownBase(3));
    // Exalted Orbs trading for almost nothing: at most one tier down, never into a hideable one.
    const cheap = priceMoves(nodes, sheet({ "Exalted Orb": 0.00001, "Divine Orb": 1, "Chaos Orb": 0.00001 }));
    for (const t of Object.values(cheap.currency ?? {})) expect(["s", "a", "b", "c"]).toContain(t);
    expect(cheap.currency?.["Exalted Orb"]).toBe("c");
    // A cheap rune drops one step, a valuable one rises all the way.
    const runes = priceMoves(nodes, sheet({ "Iron Rune": 0.9, "Perfect Desert Rune": 0.000001 }));
    expect(runes["sockets->rune"]?.["Iron Rune"]).toBe("a");
  });

  it("rebuild the site's own filters once a day, as a patch version only when something moved", async () => {
    const w = await world();
    await release(w, "a".repeat(40), "0.10.4");
    const c = (await latestCatalog(w.env))!;
    for (const e of c.entries) await w.env.FILTERS.put(e.r2_key, MINI);
    await syncListed(w.env, w.deps);
    const id = starters().find((s) => s.recipe.base.level === 3 && !s.recipe.rules && !s.recipe.global)!.id;
    expect(await rebaseFilter(w.env, w.deps, id)).toBe("rebased to 1.0.0");
    // The release check already fetched today's prices (scheduler.ts).
    expect(await latestPrices(w.env)).not.toBeNull();
    w.clock.now += 86400 * 1000;
    expect(await queueDailyPriceRebuilds(w.env, w.deps)).toBeGreaterThan(0);
    expect(await queueDailyPriceRebuilds(w.env, w.deps)).toBe(0); // once a day
    const first = await rebaseFilter(w.env, w.deps, id);
    expect(["rebased to 1.0.1", "unchanged"]).toContain(first);
    // Same prices tomorrow: nothing moved, no new version.
    await refreshPrices(w.env, w.deps, true);
    w.clock.now += 86400 * 1000;
    await queueDailyPriceRebuilds(w.env, w.deps);
    expect(await rebaseFilter(w.env, w.deps, id)).toBe("unchanged");
    // Prices move: a patch version that says why.
    w.clock.now += 86400 * 1000;
    const moved = sheet({ "Exalted Orb": 0.7, "Divine Orb": 1, "Chaos Orb": 0.08, "Orb of Annulment": 0.9 });
    await w.env.FILTERS.put("prices/latest.json", JSON.stringify({ ...moved, source: "the price source", at: Math.floor(w.clock.now / 1000) }));
    await queueDailyPriceRebuilds(w.env, w.deps);
    expect(await rebaseFilter(w.env, w.deps, id)).toMatch(/^rebased to 1\.0\.\d$/);
    const d = await (await request(w, `/api/filters/${id}`)).json() as { versions: { version: string; changelog: string }[]; diffSummary: { area: string; change: string }[] };
    expect(d.versions[0].changelog).toBe("Currency tiers updated to today's trade prices.");
    // Outside sources are named only in the footer and on the Credits page, not in page text (Eldin, 2026-12-07).
    expect(d.diffSummary.find((l) => l.area === "Currency tiers")?.change).toMatch(/^Sorted by live trade prices \(Test League, /);
  });
});
