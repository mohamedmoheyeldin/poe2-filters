import { describe, expect, it } from "vitest";
import { parse } from "../src/filter/parse";
import { applyRecipe, itemTiers, recipeProblem, tierLists, type Recipe } from "../src/filter/recipe";
import { priceMoves, priceRuleCounts, PRICE_SUGGESTIONS, type PriceSheet } from "../src/filter/prices";
import { HIDDEN, USER_HIDDEN_TIER } from "../src/filter/recipe";
import { addToHistory, latestPrices, pickLeague, queueDailyPriceRebuilds, refreshPrices, type PriceHistory } from "../src/prices/ninja";
import { rebaseFilter } from "../src/community/publish";
import { starters, syncListed } from "../src/community/listed";
import { latestCatalog } from "../src/github/release";
import { MINI } from "./fixtures/mini-filter";
import { release, request, world } from "./helpers";

const sheet = (items: Record<string, number>, vol = 50): PriceSheet => ({ league: "Test League", at: Date.UTC(2026, 11, 7) / 1000, items: Object.fromEntries(Object.entries(items).map(([k, div]) => [k, { div, vol }])) });
const base: Recipe = { v: 1, base: { level: 3, style: "NORMAL" } };
const currency = (text: string) => itemTiers(tierLists(parse(text)).get("currency")!);

describe("live currency tiers", () => {
  it("re-sort NeverSink's value tiers by price, never hiding or showing anything new", () => {
    const p = sheet({ "Exalted Orb": 0.6, "Chaos Orb": 0.004, "Orb of Transmutation": 5 });
    const moves = priceMoves(parse(MINI), p);
    expect(moves.currency).toEqual({ "Exalted Orb": "s", "Chaos Orb": "c" });
    // Orb of Transmutation is hidden by NeverSink: prices don't bring it back.
    const out = applyRecipe(MINI, { ...base, economy: "live" }, "x", { prices: p }).text;
    expect(currency(out).get("Exalted Orb")).toBe("s");
    // Trade prices are opt-in: without economy "live" NeverSink's tiers stay.
    expect(currency(applyRecipe(MINI, base, "x", { prices: p }).text).get("Exalted Orb")).not.toBe("s");
    expect(currency(out).get("Orb of Transmutation")).toBe("exhide");
    expect(out).toMatch(/^#  currency \.+ sorted by live trade prices \(poe\.ninja, Test League, 7 Dec 2026\)$/m);
    expect(out).toContain("re-sorted by trade prices");
  });

  it("apply the player's price rules: hide below, highlight from, in Exalted Orbs, even with live sorting off", () => {
    // Exalted Orb = 0.01 div: Chaos 0.05 div = 5 ex, Alchemy 0.002 div = 0.2 ex, Transmutation 1 div = 100 ex.
    const p = sheet({ "Exalted Orb": 0.01, "Chaos Orb": 0.05, "Orb of Alchemy": 0.002, "Orb of Transmutation": 1, "Divine Orb": 2 });
    const r: Recipe = { ...base, economy: "neversink", priceRules: { currency: { hide: 0.5, highlight: 50 } } };
    expect(recipeProblem(r)).toBeNull();
    const out = applyRecipe(MINI, r, "x", { prices: p }).text;
    const tiers = currency(out);
    expect(tiers.get("Orb of Alchemy")).toBe(USER_HIDDEN_TIER);
    expect(tiers.get("Orb of Transmutation")).toBe("s"); // hidden by NeverSink, but worth 100 ex
    expect(tiers.get("Chaos Orb")).toBe("a"); // between the lines: unchanged
    expect(tiers.get("Divine Orb")).toBe("s");
    expect(priceRuleCounts(parse(MINI), p, r.priceRules!, HIDDEN)).toEqual({ currency: { hidden: 1, highlighted: 1 } });
    // The player's own tier moves still win.
    const mine = applyRecipe(MINI, { ...r, tiers: { currency: { "Orb of Alchemy": "c" } } }, "x", { prices: p }).text;
    expect(currency(mine).get("Orb of Alchemy")).toBe("c");
    expect(recipeProblem({ ...base, priceRules: { currency: { hide: -1 } } })).toMatch(/price/);
    expect(recipeProblem({ ...base, priceRules: { maps: { hide: 1 } } } as never)).toMatch(/Unknown price rule/);
    expect(PRICE_SUGGESTIONS).toHaveLength(7);
  });

  it("can use Divine Orbs for a price rule, and Hardcore's prices for a filter", () => {
    const p = sheet({ "Exalted Orb": 0.01, "Chaos Orb": 0.05, "Orb of Alchemy": 0.002, "Divine Orb": 1 });
    const div = applyRecipe(MINI, { ...base, priceRules: { currency: { highlight: 0.04, unit: "div" } } }, "x", { prices: p }).text;
    expect(currency(div).get("Chaos Orb")).toBe("s");
    expect(recipeProblem({ ...base, priceRules: { currency: { unit: "chaos" } } } as never)).toMatch(/unit/);
    // Hardcore: Exalted is worth a lot there, so it moves to the top tier only with economy "hardcore".
    const both: PriceSheet = { ...p, hardcore: { league: "HC Test League", items: { ...p.items, "Exalted Orb": { div: 0.9, vol: 50 } } } };
    expect(currency(applyRecipe(MINI, base, "x", { prices: both }).text).get("Exalted Orb")).not.toBe("s");
    const hc = applyRecipe(MINI, { ...base, economy: "hardcore" }, "x", { prices: both }).text;
    expect(currency(hc).get("Exalted Orb")).toBe("s");
    expect(hc).toMatch(/poe\.ninja, HC Test League/);
    expect(recipeProblem({ ...base, economy: "hardcore" })).toBeNull();
  });

  it("ignore thinly traded prices, let the player's moves win, and can be turned off", () => {
    expect(priceMoves(parse(MINI), sheet({ "Exalted Orb": 0.6 }, 0.5))).toEqual({});
    const p = sheet({ "Exalted Orb": 0.6 });
    expect(currency(applyRecipe(MINI, { ...base, tiers: { currency: { "Exalted Orb": "a" } } }, "x", { prices: p }).text).get("Exalted Orb")).toBe("a");
    const off = applyRecipe(MINI, { ...base, economy: "neversink" }, "x", { prices: p }).text;
    expect(currency(off).get("Exalted Orb")).toBe("c");
    expect(off).not.toContain("the price source");
    // NeverSink's own look keeps his tiers too.
    expect(currency(applyRecipe(MINI, { ...base, look: { id: "neversink" } }, "x", { prices: p }).text).get("Exalted Orb")).toBe("c");
    expect(recipeProblem({ ...base, economy: "guess" })).toMatch(/live, hardcore or neversink/);
  });

  it("come from the price source's current league, are stored hourly and served", async () => {
    expect(pickLeague([{ id: "HC X", name: "" }, { id: "X", name: "" }, { id: "Standard", name: "" }])).toBe("X");
    const w = await world();
    expect((await request(w, "/api/prices")).status).toBe(404);
    expect(await refreshPrices(w.env, w.deps)).toBe(true);
    expect(await refreshPrices(w.env, w.deps)).toBe(false); // not again within the hour
    const p = (await latestPrices(w.env))!;
    expect(p.league).toBe("Test League");
    expect(p.items["Chaos Orb"]).toEqual({ div: 0.08, vol: 50, cat: "Currency" });
    const served = await (await request(w, "/api/prices")).json() as PriceSheet;
    expect(served.items["Divine Orb"].div).toBe(1);
    const h = await (await request(w, "/api/prices/history")).json() as PriceHistory;
    expect(h.league).toBe("Test League");
    expect(h.days).toHaveLength(1);
    expect(h.days[0].items["Chaos Orb"]).toBe(0.08);
  });

  it("keep one price per day for 14 days, oldest first, and start over in a new league", () => {
    let h: PriceHistory | null = null;
    for (let d = 0; d < 20; d++) {
      const s = sheet({ "Chaos Orb": 0.01 * (d + 1) });
      h = addToHistory(h, { ...s, at: s.at + d * 86400 });
      h = addToHistory(h, { ...s, at: s.at + d * 86400 + 3600, items: { "Chaos Orb": { div: 0.5, vol: 50 } } }); // later the same day wins
    }
    expect(h!.days).toHaveLength(14);
    expect(h!.days[0].day < h!.days[13].day).toBe(true);
    expect(h!.days[13].items["Chaos Orb"]).toBe(0.5);
    const next = addToHistory(h, { ...sheet({ "Chaos Orb": 1 }), league: "Next League" });
    expect(next.days).toHaveLength(1);
  });

  it("rebuild the site's own filters once a day, as a patch version only when something moved", async () => {
    const w = await world();
    await release(w, "a".repeat(40), "0.10.4");
    const c = (await latestCatalog(w.env))!;
    for (const e of c.entries) await w.env.FILTERS.put(e.r2_key, MINI);
    await syncListed(w.env, w.deps);
    const id = starters().find((s) => s.recipe.base.level === 3 && !s.recipe.rules && !s.recipe.global)!.id;
    // Starters use NeverSink's tiers (prices are opt-in): no daily rebuilds for them.
    w.clock.now += 86400 * 1000;
    expect(await queueDailyPriceRebuilds(w.env, w.deps)).toBe(0);
    // A filter that opted in to trade prices is rebuilt.
    const row = await w.env.DB.prepare("SELECT recipe_json FROM filters WHERE id = ?").bind(id).first<{ recipe_json: string }>();
    await w.env.DB.prepare("UPDATE filters SET recipe_json = ? WHERE id = ?").bind(JSON.stringify({ ...JSON.parse(row!.recipe_json), economy: "live" }), id).run();
    expect(await rebaseFilter(w.env, w.deps, id)).toBe("rebased to 1.0.0");
    // Same prices tomorrow: nothing moved, no new version.
    w.clock.now += 86400 * 1000;
    expect(await queueDailyPriceRebuilds(w.env, w.deps)).toBeGreaterThan(0);
    expect(await queueDailyPriceRebuilds(w.env, w.deps)).toBe(0); // once a day
    expect(await rebaseFilter(w.env, w.deps, id)).toBe("unchanged");
    // Prices move: a patch version that says why.
    const moved = sheet({ "Exalted Orb": 0.7, "Divine Orb": 1, "Chaos Orb": 0.08 });
    w.clock.now += 86400 * 1000;
    await w.env.FILTERS.put("prices/latest.json", JSON.stringify({ ...moved, at: Math.floor(w.clock.now / 1000) }));
    await queueDailyPriceRebuilds(w.env, w.deps);
    expect(await rebaseFilter(w.env, w.deps, id)).toBe("rebased to 1.0.1");
    const d = await (await request(w, `/api/filters/${id}`)).json() as { versions: { version: string; changelog: string }[]; diffSummary: { area: string }[] };
    expect(d.versions[0]).toMatchObject({ version: "1.0.1", changelog: "Currency tiers updated to today's trade prices." });
    expect(d.diffSummary.map((l) => l.area)).toEqual(expect.arrayContaining(["Look", "Currency tiers"]));
  });
});
