import { describe, expect, it } from "vitest";
import { parse } from "../src/filter/parse";
import { priceMoves, tierSignature, type PriceSheet } from "../src/filter/prices";
import { ownBase } from "../src/filter/own/rules";
import { checkPriceTiers, latestPrices, refreshPrices } from "../src/prices/store";
import { rebaseFilter } from "../src/community/publish";
import { starters, syncListed } from "../src/community/listed";
import { isPriceTiers } from "../src/types";
import { release, request, world, type World } from "./helpers";

const sheet = (items: Record<string, number>, vol = 50): PriceSheet => ({ league: "Test League", at: Date.UTC(2026, 11, 7) / 1000, items: Object.fromEntries(Object.entries(items).map(([k, div]) => [k, { div, vol }])) });
const HOUR = 3600;

/** A world with the site's starters built once, and one plain starter to watch. */
async function withStarter(w: World) {
  await release(w, "a".repeat(40), "0.10.4");
  await syncListed(w.env, w.deps);
  const s = starters().find((x) => x.recipe.base.level === 3 && !x.recipe.rules && !x.recipe.global)!;
  await rebaseFilter(w.env, w.deps, s.id);
  return s;
}
const text = async (w: World, id: string) => (await request(w, `/download/filter/${id}`)).text();
const header = (t: string) => t.split("\n").find((l) => l.startsWith("#  currency")) ?? "";

describe("trade prices", () => {
  it("make no outside request, and a sheet left by the earlier source is removed once", async () => {
    const w = await world();
    const calls: string[] = [];
    const deps = { ...w.deps, fetch: (input: RequestInfo | URL, init?: RequestInit) => { calls.push(String(input)); return w.deps.fetch(input as string, init); } };
    expect(await refreshPrices(w.env, deps)).toBe(false);
    expect(calls).toEqual([]);
    expect((await request(w, "/api/prices")).status).toBe(404);
    await w.env.FILTERS.put("prices/latest.json", JSON.stringify({ ...sheet({ "Chaos Orb": 0.08 }), at: Math.floor(w.clock.now / 1000) }));
    await w.env.FILTERS.put("prices/history.json", JSON.stringify({ league: "Test League", days: [] }));
    expect(await refreshPrices(w.env, deps)).toBe(true);
    expect(calls).toEqual([]);
    expect(await latestPrices(w.env)).toBeNull();
    expect(await w.env.FILTERS.get("prices/history.json")).toBeNull();
    // Each strictness is checked once, so filters that followed prices go back to fixed tiers.
    expect(w.queue.sent.filter(isPriceTiers)).toHaveLength(7);
    expect(await refreshPrices(w.env, deps)).toBe(false);
    const health = await (await request(w, "/api/health")).json() as { prices: Record<string, unknown> };
    expect(health.prices).toMatchObject({ source: null, league: null, used: false });
    // With no prices, each strictness's check runs once (strictness 0 also covers price rules).
    expect(await checkPriceTiers(w.env, w.deps, 0)).toBe(0);
  });

  it("never hide an item the site's tiers show, and lower a tier by one step at most", () => {
    const nodes = parse(ownBase(3));
    const cheap = priceMoves(nodes, sheet({ "Exalted Orb": 0.00001, "Divine Orb": 1, "Chaos Orb": 0.00001 }));
    for (const t of Object.values(cheap.currency ?? {})) expect(["s", "a", "b", "c"]).toContain(t);
    expect(cheap.currency?.["Exalted Orb"]).toBe("c");
    const runes = priceMoves(nodes, sheet({ "Iron Rune": 0.9, "Perfect Desert Rune": 0.000001 }));
    expect(runes["sockets->rune"]?.["Iron Rune"]).toBe("a");
    // The tier signature only changes when an item crosses a tier line.
    const a = tierSignature(nodes, sheet({ "Exalted Orb": 0.6, "Divine Orb": 1 }));
    expect(tierSignature(nodes, sheet({ "Exalted Orb": 0.7, "Divine Orb": 1 }))).toBe(a);
    expect(tierSignature(nodes, sheet({ "Exalted Orb": 0.2, "Divine Orb": 1 }))).not.toBe(a);
    expect(tierSignature(nodes, null)).toBe("fixed");
  });

  it("rebuild only when an item crosses a tier line, and only the strictness it changes", async () => {
    const w = await world();
    const s = await withStarter(w);
    const level = s.recipe.base.level;
    const other = (level + 1) % 7;
    const sentRebases = () => w.queue.sent.filter((m) => (m as { kind?: string }).kind === "rebase").length;
    const at = () => Math.floor(w.clock.now / 1000);
    const put = (items: Record<string, number>) => w.env.FILTERS.put("prices/latest.json", JSON.stringify({ ...sheet(items), every: 24 * HOUR, at: at() }));
    const base = { "Divine Orb": 1, "Mirror of Kalandra": 900, "Chaos Orb": 0.08, "Exalted Orb": 0.0025, "Orb of Alchemy": 0.013, "Orb of Annulment": 0.2, "Orb of Transmutation": 0.001, "Regal Orb": 0.004, "Vaal Orb": 0.02, "Gemcutter's Prism": 0.05, "Glassblower's Bauble": 0.002 };
    await put(base);
    // First check at each strictness: no earlier tiers known, so the filters are rebuilt once.
    expect(await checkPriceTiers(w.env, w.deps, level)).toBeGreaterThan(0);
    expect(await rebaseFilter(w.env, w.deps, s.id)).toMatch(/^rebased to 1\.0\.\d$|^unchanged$/);
    expect(header(await text(w, s.id))).toMatch(/sorted by live trade prices \(Test League, /);
    // Same prices again: no tier moved, so nothing is written or queued.
    await put(base);
    const before = sentRebases();
    expect(await checkPriceTiers(w.env, w.deps, level)).toBe(0);
    expect(sentRebases()).toBe(before);
    // A price moves but stays in the same tier: still nothing.
    await put({ ...base, "Chaos Orb": 0.09 });
    expect(await checkPriceTiers(w.env, w.deps, level)).toBe(0);
    // Exalted Orb jumps to the top tier: that strictness is rebuilt, as a patch version that says why.
    await put({ ...base, "Exalted Orb": 0.7 });
    expect(await checkPriceTiers(w.env, w.deps, level)).toBeGreaterThan(0);
    expect(await rebaseFilter(w.env, w.deps, s.id)).toMatch(/^rebased to 1\.0\.\d$/);
    const d = await (await request(w, `/api/filters/${s.id}`)).json() as { versions: { changelog: string }[]; diffSummary: { area: string; change: string }[] };
    expect(d.versions[0].changelog).toBe("Currency tiers updated to today's trade prices.");
    expect(d.diffSummary.find((l) => l.area === "Currency tiers")?.change).toMatch(/^Sorted by live trade prices \(Test League, /);
    // Rebuilding with the same tiers changes nothing: no new version.
    await w.env.DB.prepare("UPDATE filters SET base_version = 'prices' WHERE id = ?").bind(s.id).run();
    expect(await rebaseFilter(w.env, w.deps, s.id)).toBe("unchanged");
    expect(other).not.toBe(level);
  });
});
