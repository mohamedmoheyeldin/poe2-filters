import { describe, expect, it } from "vitest";
import { parse } from "../src/filter/parse";
import { applyRecipe, itemTiers, recipeProblem, tierLists, type Recipe } from "../src/filter/recipe";
import { priceMoves, priceRuleCounts, PRICE_SUGGESTIONS, type PriceSheet } from "../src/filter/prices";
import { HIDDEN, USER_HIDDEN_TIER } from "../src/filter/recipe";
import { MINI } from "./fixtures/mini-filter";

const sheet = (items: Record<string, number>, vol = 50): PriceSheet => ({ league: "Test League", at: Date.UTC(2026, 11, 7) / 1000, items: Object.fromEntries(Object.entries(items).map(([k, div]) => [k, { div, vol }])) });
const base: Recipe = { v: 1, base: { level: 3, style: "NORMAL" } };
const currency = (text: string) => itemTiers(tierLists(parse(text)).get("currency")!);

describe("live currency tiers", () => {
  it("re-sort the value tiers by price, never hiding or showing anything new", () => {
    const p = sheet({ "Exalted Orb": 0.6, "Chaos Orb": 0.004, "Orb of Transmutation": 5 });
    const moves = priceMoves(parse(MINI), p);
    expect(moves.currency).toEqual({ "Exalted Orb": "s", "Chaos Orb": "c" });
    // Orb of Transmutation is a visible tier in the site's own rules, so a price can raise it.
    const out = applyRecipe(MINI, { ...base, economy: "live" }, "x", { prices: p }).text;
    expect(currency(out).get("Exalted Orb")).toBe("s");
    // Prices are on by default (Eldin, 2026-12-09); economy "neversink" keeps the tiers fixed.
    expect(currency(applyRecipe(MINI, base, "x", { prices: p }).text).get("Exalted Orb")).toBe("s");
    expect(currency(applyRecipe(MINI, { ...base, economy: "neversink" }, "x", { prices: p }).text).get("Exalted Orb")).not.toBe("s");
    expect(currency(out).get("Orb of Transmutation")).toBe("s");
    expect(out).toMatch(/^#  currency \.+ sorted by live trade prices \(Test League, 7 Dec 2026\)$/m);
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
    expect(tiers.get("Chaos Orb")).toBe("b"); // between the lines: unchanged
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
    expect(currency(applyRecipe(MINI, { ...base, economy: "live" }, "x", { prices: both }).text).get("Exalted Orb")).not.toBe("s");
    const hc = applyRecipe(MINI, { ...base, economy: "hardcore" }, "x", { prices: both }).text;
    expect(currency(hc).get("Exalted Orb")).toBe("s");
    expect(hc).toMatch(/\(HC Test League/);
    expect(recipeProblem({ ...base, economy: "hardcore" })).toBeNull();
  });

  it("ignore thinly traded prices, let the player's moves win, and can be turned off", () => {
    expect(priceMoves(parse(MINI), sheet({ "Exalted Orb": 0.6 }, 0.5))).toEqual({});
    const p = sheet({ "Exalted Orb": 0.6 });
    expect(currency(applyRecipe(MINI, { ...base, tiers: { currency: { "Exalted Orb": "a" } } }, "x", { prices: p }).text).get("Exalted Orb")).toBe("a");
    const off = applyRecipe(MINI, { ...base, economy: "neversink" }, "x", { prices: p }).text;
    expect(currency(off).get("Exalted Orb")).toBe("b");
    expect(off).not.toContain("trade prices (");
    // NeverSink's own look keeps his tiers too.
    expect(currency(applyRecipe(MINI, { ...base, look: { id: "neversink" } }, "x", { prices: p }).text).get("Exalted Orb")).toBe("c");
    expect(recipeProblem({ ...base, economy: "guess" })).toMatch(/live, hardcore or neversink/);
  });
});
