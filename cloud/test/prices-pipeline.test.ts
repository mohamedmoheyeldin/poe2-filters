import { describe, expect, it } from "vitest";
import { freshSheet, MAX_AGE, pricesFreshness, updatedAgo, type PriceSheet } from "../src/filter/prices";
import { checkSheet, fetchPrices, iconPath, ICONS_KEY, latestPrices, pickHardcoreLeague, pickLeague, refreshPrices } from "../src/prices/ninja";
import { request, world } from "./helpers";

type Line = [name: string, div: number, vol?: number];
interface Fake { leagues: string[]; currency: Record<string, Line[]>; uniques?: Record<string, { name: string; primaryValue: number; listingCount: number; corrupted?: boolean }[]>; fail?: (url: URL, n: number) => number | null }

/** A the price source stand-in: per league, Currency lines; everything else empty unless given. */
function fakeNinja(f: Fake) {
  const calls: string[] = [];
  let n = 0;
  const fetch = async (input: string | Request): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input.url);
    calls.push(url.pathname + url.search);
    const status = f.fail?.(url, n++);
    if (status) return new Response("down", { status });
    if (url.pathname.endsWith("/leagues")) return Response.json(f.leagues.map((id) => ({ id, name: id })));
    const league = url.searchParams.get("league")!;
    const type = url.searchParams.get("type");
    if (url.pathname.includes("/stash/")) return Response.json({ lines: f.uniques?.[`${league}|${type}`] ?? [] });
    const lines = type === "Currency" ? f.currency[league] ?? [] : [];
    return Response.json({ core: { primary: "divine", rates: {} }, lines: lines.map(([, div, vol], i) => ({ id: `i${i}`, primaryValue: div, volumePrimaryValue: vol ?? 50 })), items: lines.map(([name], i) => ({ id: `i${i}`, name, image: `/gen/image/W${i}/a.png` })) });
  };
  return { fetch, calls };
}

const currency = (extra: Line[] = []): Line[] => [
  ["Divine Orb", 1], ["Exalted Orb", 0.0025], ["Chaos Orb", 0.08], ["Orb of Alchemy", 0.013], ["Orb of Annulment", 0.2], ["Regal Orb", 0.004],
  ["Vaal Orb", 0.02], ["Gemcutter's Prism", 0.05], ["Glassblower's Bauble", 0.002], ["Orb of Transmutation", 0.001], ["Mirror of Kalandra", 900], ...extra,
];

describe("the price pipeline", () => {
  it("collects item art paths on GGG's CDN, and serves them for the website only", async () => {
    const ninja = fakeNinja({ leagues: ["Test League"], currency: { "Test League": currency() }, uniques: { "Test League|UniqueAccessories": [{ name: "Andvarius", primaryValue: 1, listingCount: 20, icon: "https://web.poecdn.com/gen/image/Wz/u.png" } as never] } });
    const icons: Record<string, string> = {};
    await fetchPrices({ ...(await world()).deps, fetch: ninja.fetch as never, sleep: async () => {} }, null, icons);
    expect(icons["Divine Orb"]).toBe("/gen/image/W0/a.png");
    expect(icons["Andvarius"]).toBe("/gen/image/Wz/u.png");
    expect(iconPath("https://evil.example/gen/image/x.png")).toBeNull();
    expect(iconPath("/gen/image/<script>")).toBeNull();
    const w = await world();
    expect((await request(w, "/api/icons")).status).toBe(404);
    await w.env.FILTERS.put(ICONS_KEY, JSON.stringify({ "Divine Orb": "/gen/image/W0/a.png", Bad: "javascript:alert(1)" }));
    const served = await (await request(w, "/api/icons")).json() as { host: string; items: Record<string, string> };
    expect(served).toEqual({ host: "https://web.poecdn.com", items: { "Divine Orb": "/gen/image/W0/a.png" } });
  });
  it("picks the new league by itself, with its Hardcore version, skipping Early Access, SSF and Standard", () => {
    const at1 = ["Early Access", "Early Access Hardcore", "Conquerors of Wraeclast", "Hardcore Conquerors of Wraeclast", "SSF Conquerors of Wraeclast", "HC SSF Conquerors of Wraeclast", "Standard", "Hardcore"].map((id) => ({ id, name: id }));
    expect(pickLeague(at1)).toBe("Conquerors of Wraeclast");
    expect(pickHardcoreLeague(at1, "Conquerors of Wraeclast")).toBe("Hardcore Conquerors of Wraeclast");
    const ea = ["Rise of the Abyssal", "HC Rise of the Abyssal", "Standard", "Hardcore"].map((id) => ({ id, name: id }));
    expect(pickLeague(ea)).toBe("Rise of the Abyssal");
    expect(pickHardcoreLeague(ea, "Rise of the Abyssal")).toBe("HC Rise of the Abyssal");
    expect(pickLeague([{ id: "Standard", name: "" }, { id: "Hardcore", name: "" }])).toBe("Standard");
  });

  it("refuses sheets that look broken", () => {
    const items = (lines: Line[]) => Object.fromEntries(lines.map(([n, div, vol]) => [n, { div, vol: vol ?? 50 }]));
    expect(() => checkSheet(items(currency()), null)).not.toThrow();
    expect(() => checkSheet(items(currency().filter(([n]) => n !== "Exalted Orb")), null)).toThrow(/Exalted/);
    expect(() => checkSheet(items(currency().map(([n, d]) => [n, n === "Divine Orb" ? 3 : d])), null)).toThrow(/Divine Orb priced/);
    expect(() => checkSheet(items(currency().slice(0, 5)), null)).toThrow(/too few/);
    const big = items(currency(Array.from({ length: 30 }, (_, i): Line => [`Rune ${i}`, 0.01])));
    expect(() => checkSheet(items(currency()), big)).toThrow(/down from/);
  });

  it("retries the price source hiccups, keeps a failed category's last prices and holds wild jumps on thin trade", async () => {
    const w = await world();
    const slept: number[] = [];
    const ninja = fakeNinja({ leagues: ["L"], currency: { L: currency([["Thin Omen", 0.5, 0.1]]) }, fail: (u, n) => (n < 2 && u.pathname.endsWith("/leagues") ? 503 : null) });
    const deps = { ...w.deps, fetch: ninja.fetch, sleep: async (ms: number) => { slept.push(ms); } };
    const first = await fetchPrices(deps);
    expect(slept).toEqual([1000, 4000]);
    expect(first.items["Thin Omen"]).toMatchObject({ div: 0.5, low: true, cat: "Currency" });
    expect(first.items["Chaos Orb"].low).toBeUndefined();
    // An hour later: the thin omen "jumps" 40x, and Fragments fail.
    const prev: PriceSheet = { ...first, items: { ...first.items, "Simulacrum": { div: 0.3, vol: 20, cat: "Fragments" } } };
    const later = fakeNinja({ leagues: ["L"], currency: { L: currency([["Thin Omen", 20, 0.1]]) }, fail: (u) => (u.searchParams.get("type") === "Fragments" ? 500 : null) });
    const second = await fetchPrices({ ...deps, fetch: later.fetch }, prev);
    expect(second.items["Thin Omen"]).toMatchObject({ div: 0.5, held: true });
    expect(second.items["Simulacrum"]).toMatchObject({ div: 0.3, cat: "Fragments" });
    // A 5xx is tried three times before giving up.
    expect(later.calls.filter((c) => c.includes("type=Fragments")).length).toBe(3);
  });

  it("prices uniques from their most listed plain copy, flagging thin listings", async () => {
    const w = await world();
    const ninja = fakeNinja({
      leagues: ["L"], currency: { L: currency() },
      uniques: { "L|UniqueWeapons": [
        { name: "Widowhail", primaryValue: 2, listingCount: 40 }, { name: "Widowhail", primaryValue: 9, listingCount: 3, corrupted: true }, { name: "Widowhail", primaryValue: 1.5, listingCount: 10 },
        { name: "Rare Find", primaryValue: 50, listingCount: 2 },
      ] },
    });
    const s = await fetchPrices({ ...w.deps, fetch: ninja.fetch, sleep: async () => {} });
    expect(s.items["Widowhail"]).toEqual({ div: 2, vol: 0, cat: "UniqueWeapons", n: 40 });
    expect(s.items["Rare Find"]).toMatchObject({ low: true, n: 2 });
  });

  it("serves how old the prices are, reports them in /api/health, and stops using them when too old", async () => {
    const w = await world();
    expect(await refreshPrices(w.env, w.deps)).toBe(true);
    w.clock.now += 20 * 60 * 1000;
    const served = await (await request(w, "/api/prices")).json() as PriceSheet;
    expect(served.age).toBe(1200);
    expect(served.stale).toBe(false);
    const health = await (await request(w, "/api/health")).json() as { prices: { league: string; ageMin: number; stale: boolean; failures: number } };
    expect(health.prices).toMatchObject({ league: "Test League", hardcore: "HC Test League", ageMin: 20, stale: false, failures: 0 });

    // the price source goes down for hours: the last prices stay, flagged, and an alert is logged.
    const down = { ...w.deps, fetch: async () => new Response("down", { status: 503 }), sleep: async () => {} };
    w.clock.now += 4 * 3600 * 1000;
    expect(await refreshPrices(w.env, down)).toBe(false);
    expect(w.logs.some((l) => l.includes("prices_stale"))).toBe(true);
    const h2 = await (await request(w, "/api/health")).json() as { prices: { stale: boolean; failures: number; error: string } };
    expect(h2.prices).toMatchObject({ stale: true, failures: 1 });
    const p = (await latestPrices(w.env))!;
    const now = w.clock.now / 1000;
    expect(pricesFreshness(p, now)).toMatch(/Test League, updated 4 h ago \(poe\.ninja hasn't answered/);
    expect(freshSheet(p, now)).not.toBeNull();
    expect(freshSheet(p, p.at + MAX_AGE + 1)).toBeNull();
  });

  it("says how long ago, in plain words", () => {
    expect(updatedAgo(1000, 1030)).toBe("updated just now");
    expect(updatedAgo(1000, 1000 + 12 * 60)).toBe("updated 12 min ago");
    expect(updatedAgo(1000, 1000 + 3 * 3600)).toBe("updated 3 h ago");
    expect(updatedAgo(1000, 1000 + 3 * 86400)).toBe("updated 3 days ago");
  });
});

describe("a new league starting (PoE2 1.0)", () => {
  it("drops last league's prices at once and waits for the new league's", async () => {
    const w = await world();
    const sleep = async () => {};
    const old = fakeNinja({ leagues: ["Rise of the Abyssal", "HC Rise of the Abyssal"], currency: { "Rise of the Abyssal": currency(), "HC Rise of the Abyssal": currency() } });
    expect(await refreshPrices(w.env, { ...w.deps, fetch: old.fetch, sleep })).toBe(true);
    // Launch: the price source lists the new league, with almost nothing traded yet.
    const launch = fakeNinja({ leagues: ["Conquerors of Wraeclast", "Hardcore Conquerors of Wraeclast", "Early Access"], currency: { "Conquerors of Wraeclast": [["Divine Orb", 1]] } });
    w.clock.now += 3600 * 1000;
    expect(await refreshPrices(w.env, { ...w.deps, fetch: launch.fetch, sleep })).toBe(false);
    const waiting = (await latestPrices(w.env))!;
    expect(waiting).toMatchObject({ league: "Conquerors of Wraeclast", items: {} });
    // Half an hour later the economy is up: the new league's prices are used.
    const up = fakeNinja({ leagues: ["Conquerors of Wraeclast", "Hardcore Conquerors of Wraeclast"], currency: { "Conquerors of Wraeclast": currency(), "Hardcore Conquerors of Wraeclast": currency() } });
    w.clock.now += 1800 * 1000;
    expect(await refreshPrices(w.env, { ...w.deps, fetch: up.fetch, sleep })).toBe(true);
    const p = (await latestPrices(w.env))!;
    expect(p.league).toBe("Conquerors of Wraeclast");
    expect(p.hardcore?.league).toBe("Hardcore Conquerors of Wraeclast");
    expect(Object.keys(p.items).length).toBeGreaterThan(10);
  });
});
