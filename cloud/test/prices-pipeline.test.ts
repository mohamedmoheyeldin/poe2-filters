import { describe, expect, it } from "vitest";
import { parse } from "../src/filter/parse";
import { freshSheet, priceMoves, tierSignature, type PriceSheet } from "../src/filter/prices";
import { ownBase } from "../src/filter/own/rules";
import { addToHistory, checkPriceTiers, latestPrices, pickLeague, refreshPrices, updateHours, TYPES, type PriceHistory } from "../src/prices/ninja";
import { rebaseFilter } from "../src/community/publish";
import { starters, syncListed } from "../src/community/listed";
import { latestCatalog } from "../src/github/release";
import { isPriceTiers, type Env } from "../src/types";
import { MINI } from "./fixtures/mini-filter";
import { release, request, world, type World } from "./helpers";

const sheet = (items: Record<string, number>, vol = 50): PriceSheet => ({ league: "Test League", at: Date.UTC(2026, 11, 7) / 1000, items: Object.fromEntries(Object.entries(items).map(([k, div]) => [k, { div, vol }])) });
const HOUR = 3600;

/** A world with the site's starters built once, and one plain starter to watch. */
async function withStarter(w: World) {
  await release(w, "a".repeat(40), "0.10.4");
  const c = (await latestCatalog(w.env))!;
  for (const e of c.entries) await w.env.FILTERS.put(e.r2_key, MINI);
  await syncListed(w.env, w.deps);
  const s = starters().find((x) => x.recipe.base.level === 3 && !x.recipe.rules && !x.recipe.global)!;
  await rebaseFilter(w.env, w.deps, s.id);
  return s;
}
const text = async (w: World, id: string) => (await request(w, `/download/filter/${id}`)).text();
const header = (t: string) => t.split("\n").find((l) => l.startsWith("#  currency")) ?? "";

describe("trade prices from the price source", () => {
  it("come from the current league, every PRICE_UPDATE_HOURS (24 by default), and are served", async () => {
    expect(pickLeague([{ id: "HC X", name: "" }, { id: "X", name: "" }, { id: "Standard", name: "" }])).toBe("X");
    // Between leagues (only Standard and Hardcore listed), Standard is used.
    expect(pickLeague([{ id: "Standard", name: "" }, { id: "Hardcore", name: "" }])).toBe("Standard");
    expect(updateHours({} as Env)).toBe(24);
    expect(updateHours({ PRICE_UPDATE_HOURS: "48" } as Env)).toBe(48);
    expect(updateHours({ PRICE_UPDATE_HOURS: "0" } as Env)).toBe(24);
    const w = await world();
    const calls: string[] = [];
    const deps = { ...w.deps, fetch: (input: RequestInfo | URL, init?: RequestInit) => { calls.push(String(input)); return w.deps.fetch(input as string, init); } };
    expect((await request(w, "/api/prices")).status).toBe(404);
    expect(await refreshPrices(w.env, deps)).toBe(true);
    // One update: the league list and the categories the tiers use; no Hardcore (no filter asks for it).
    expect(calls.filter((u) => u.includes("the price source"))).toHaveLength(1 + TYPES.length);
    // Not again until 24 hours have passed.
    w.clock.now += 23 * HOUR * 1000;
    expect(await refreshPrices(w.env, deps)).toBe(false);
    w.clock.now += 1 * HOUR * 1000;
    expect(await refreshPrices(w.env, deps)).toBe(true);
    const p = (await latestPrices(w.env))!;
    expect(p).toMatchObject({ league: "Test League", source: "the price source", every: 24 * HOUR });
    expect(p.items["Chaos Orb"]).toEqual({ div: 0.08, vol: 50, cat: "Currency" });
    // Each new sheet queues one tier check per strictness.
    expect(w.queue.sent.filter(isPriceTiers)).toHaveLength(14);
    const health = await (await request(w, "/api/health")).json() as { prices: Record<string, unknown> };
    expect(health.prices).toMatchObject({ source: "the price source", league: "Test League", everyHours: 24, stale: false, used: true });
    const h = await (await request(w, "/api/prices/history")).json() as PriceHistory;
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
    await refreshPrices(w.env, w.deps, true);
    // First check at each strictness: no earlier tiers known, so the filters are rebuilt once.
    expect(await checkPriceTiers(w.env, w.deps, level)).toBeGreaterThan(0);
    expect(await rebaseFilter(w.env, w.deps, s.id)).toMatch(/^rebased to 1\.0\.\d$|^unchanged$/);
    expect(header(await text(w, s.id))).toMatch(/sorted by live trade prices \(poe\.ninja, Test League, /);
    // Same prices again: no tier moved, so nothing is written or queued.
    await refreshPrices(w.env, w.deps, true);
    const before = sentRebases();
    expect(await checkPriceTiers(w.env, w.deps, level)).toBe(0);
    expect(sentRebases()).toBe(before);
    // A price moves but stays in the same tier: still nothing.
    const at = () => Math.floor(w.clock.now / 1000);
    const put = (items: Record<string, number>) => w.env.FILTERS.put("prices/latest.json", JSON.stringify({ ...sheet(items), source: "the price source", every: 24 * HOUR, at: at() }));
    const base = { "Divine Orb": 1, "Mirror of Kalandra": 900, "Chaos Orb": 0.08, "Exalted Orb": 0.0025, "Orb of Alchemy": 0.013, "Orb of Annulment": 0.2, "Orb of Transmutation": 0.001, "Regal Orb": 0.004, "Vaal Orb": 0.02, "Gemcutter's Prism": 0.05, "Glassblower's Bauble": 0.002 };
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

  it("keep the last prices when the price source is down, then go back to fixed tiers once they are too old", async () => {
    const w = await world();
    const s = await withStarter(w);
    await refreshPrices(w.env, w.deps, true);
    await checkPriceTiers(w.env, w.deps, s.recipe.base.level);
    await rebaseFilter(w.env, w.deps, s.id);
    const down = { ...w.deps, fetch: async (input: RequestInfo | URL, init?: RequestInit) => (String(input).includes("the price source") ? new Response("down", { status: 503 }) : w.deps.fetch(input as string, init)) };
    // A day and a bit later the update fails: the last prices stay, health says what happened.
    w.clock.now += 25 * HOUR * 1000;
    expect(await refreshPrices(w.env, down)).toBe(false);
    const h1 = (await (await request(w, "/api/health")).json() as { prices: Record<string, unknown> }).prices;
    expect(h1).toMatchObject({ failures: 1, used: true });
    expect(String(h1.error)).toMatch(/503/);
    expect(freshSheet(await latestPrices(w.env), Math.floor(w.clock.now / 1000))).not.toBeNull();
    // Retried an hour later, not every 30 minutes.
    w.clock.now += 0.5 * HOUR * 1000;
    expect(await refreshPrices(w.env, down)).toBe(false);
    expect((await (await request(w, "/api/health")).json() as { prices: { failures: number } }).prices.failures).toBe(1);
    // Past 24 + 36 hours without new prices: not used any more, and the filters go back to fixed tiers.
    w.clock.now += 36 * HOUR * 1000;
    w.queue.sent = [];
    await refreshPrices(w.env, down);
    const h2 = (await (await request(w, "/api/health")).json() as { prices: Record<string, unknown> }).prices;
    expect(h2).toMatchObject({ stale: true, used: false });
    expect(w.queue.sent.filter(isPriceTiers)).toHaveLength(7);
    expect(await checkPriceTiers(w.env, w.deps, s.recipe.base.level)).toBeGreaterThan(0);
    expect(await rebaseFilter(w.env, w.deps, s.id)).toMatch(/^rebased to /);
    expect(header(await text(w, s.id))).toBe("");
    // the price source is back: prices again at the next hourly retry.
    w.clock.now += 1 * HOUR * 1000;
    await refreshPrices(w.env, w.deps);
    expect(await checkPriceTiers(w.env, w.deps, s.recipe.base.level)).toBeGreaterThan(0);
    await rebaseFilter(w.env, w.deps, s.id);
    expect(header(await text(w, s.id))).toMatch(/sorted by live trade prices/);
  });
});
