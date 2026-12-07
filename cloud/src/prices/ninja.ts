/**
 * Today's PoE2 prices from the price source's public exchange data, fetched by the Worker at most once an
 * hour (the price source refreshes about hourly and asks apps to fetch from their own back end, with a
 * descriptive User-Agent). Stored in R2 at prices/latest.json; the editor and the website read
 * them through /api/prices, and rebuilt filters get them in applyRecipe.
 * See 
 */
import { getMeta, setMeta } from "../db/meta";
import { isPriceSheet, type PriceSheet } from "../filter/prices";
import { nowSec, type Deps, type Env } from "../types";
import { log } from "../util/log";

const BASE = "";
export const PRICES_KEY = "prices/latest.json";
/** One price per item per UTC day (the day's last fetch), up to HISTORY_DAYS days, oldest first. */
export const HISTORY_KEY = "prices/history.json";
export const HISTORY_DAYS = 14;
const UA = "poe2filters.com loot filters (+https://poe2filters.com/contact)";
/** Exchange categories whose items NeverSink tiers by value. */
const TYPES = ["Currency", "Fragments", "Essences", "SoulCores", "Runes", "Ritual", "Delirium", "Breach", "Abyss", "Expedition", "Verisium"];
const HOUR = 3600;

interface Overview {
  core?: { primary?: string; rates?: Record<string, number> };
  lines?: { id: string; primaryValue?: number; volumePrimaryValue?: number }[];
  items?: { id: string; name: string }[];
}

const get = async <T>(deps: Deps, url: string): Promise<T> => {
  const res = await deps.fetch(url, { headers: { "user-agent": UA, accept: "application/json" } });
  if (!res.ok) throw new Error(`the price source ${res.status} for ${url}`);
  return (await res.json()) as T;
};

/** The current challenge league (the price source lists it first), skipping hardcore and Standard. */
export function pickLeague(leagues: { id: string; name: string }[]): string | null {
  const l = leagues.find((x) => !/^(HC |Hardcore|Standard|SSF)/i.test(x.id)) ?? leagues[0];
  return l?.id ?? null;
}

/** The current challenge league's Hardcore version ("HC Forbidden Rites"), if listed. */
export function pickHardcoreLeague(leagues: { id: string; name: string }[], softcore: string): string | null {
  const l = leagues.find((x) => x.id !== softcore && /^(HC |Hardcore )/i.test(x.id) && x.id.toLowerCase().includes(softcore.toLowerCase()))
    ?? leagues.find((x) => /^(HC |Hardcore )\S/i.test(x.id) && !/standard/i.test(x.id));
  return l?.id ?? null;
}

/** Fetches every category and merges them into one sheet (values in Divine Orbs), with Hardcore's alongside. */
export async function fetchPrices(deps: Deps): Promise<PriceSheet> {
  const leagues = await get<{ id: string; name: string }[]>(deps, `${BASE}/leagues`);
  const league = pickLeague(leagues);
  if (!league) throw new Error("the price source lists no league");
  const items = await leagueItems(deps, league);
  if (Object.keys(items).length < 10) throw new Error("the price source returned too few prices");
  const sheet: PriceSheet = { league, at: nowSec(deps), items };
  const hc = pickHardcoreLeague(leagues, league);
  if (hc) {
    const hcItems = await leagueItems(deps, hc).catch(() => ({}));
    if (Object.keys(hcItems).length >= 10) sheet.hardcore = { league: hc, items: hcItems };
    else log("prices_hardcore_missing", { league: hc });
  }
  return sheet;
}

async function leagueItems(deps: Deps, league: string): Promise<PriceSheet["items"]> {
  const items: PriceSheet["items"] = {};
  for (const type of TYPES) {
    let o: Overview;
    try {
      o = await get<Overview>(deps, `${BASE}/exchange/current/overview?league=${encodeURIComponent(league)}&type=${type}`);
    } catch (e) {
      log("prices_type_failed", { type, error: String(e) });
      continue;
    }
    // Values are in the "primary" currency; rates say how many of each currency one primary buys.
    const primary = o.core?.primary ?? "divine";
    const toDiv = primary === "divine" ? 1 : o.core?.rates?.divine ?? 0;
    if (!toDiv) continue;
    const names = new Map((o.items ?? []).map((i) => [i.id, i.name]));
    for (const line of o.lines ?? []) {
      const name = names.get(line.id);
      if (!name || !(Number(line.primaryValue) > 0)) continue;
      items[name] = { div: Number(line.primaryValue) * toDiv, vol: Number(line.volumePrimaryValue ?? 0) * toDiv, cat: type };
    }
  }
  return items;
}

/** Refreshes the stored prices when they are an hour old. Returns true when new prices were stored. */
export async function refreshPrices(env: Env, deps: Deps, force = false): Promise<boolean> {
  const last = Number(await getMeta(env, "prices_at")) || 0;
  if (!force && nowSec(deps) - last < HOUR - 300) return false;
  try {
    const sheet = await fetchPrices(deps);
    await env.FILTERS.put(PRICES_KEY, JSON.stringify(sheet), { httpMetadata: { contentType: "application/json" } });
    await setMeta(env, "prices_at", String(sheet.at));
    await recordHistory(env, sheet);
    log("prices_stored", { league: sheet.league, items: Object.keys(sheet.items).length });
    return true;
  } catch (e) {
    // Try again in 15 minutes, not every run.
    await setMeta(env, "prices_at", String(nowSec(deps) - HOUR + 900));
    log("prices_failed", { error: String(e) });
    return false;
  }
}

/** The stored prices, or null (filters then keep NeverSink's currency tiers). */
export async function latestPrices(env: Env): Promise<PriceSheet | null> {
  const obj = await env.FILTERS.get(PRICES_KEY);
  if (!obj) return null;
  try {
    const p = await obj.json();
    return isPriceSheet(p) ? p : null;
  } catch {
    return null;
  }
}

/**
 * Once a day, the site's own filters are rebuilt with the day's prices (a patch version, and only
 * when the currency tiers actually changed; see rebaseFilter).
 */
export async function queueDailyPriceRebuilds(env: Env, deps: Deps): Promise<number> {
  const day = String(Math.floor(nowSec(deps) / 86400));
  if ((await getMeta(env, "prices_rebuilt_day")) === day) return 0;
  if (!(await latestPrices(env))) return 0;
  await env.DB.prepare("UPDATE filters SET base_version = 'prices' WHERE source = 'poe2filters' AND status = 'live' AND (recipe_json NOT LIKE '%\"economy\":\"neversink\"%' OR recipe_json LIKE '%\"priceRules\"%')").run();
  const rows = await env.DB.prepare("SELECT id FROM filters WHERE source = 'poe2filters' AND status = 'live' AND base_version = 'prices'").all<{ id: string }>();
  for (let i = 0; i < rows.results.length; i += 100) {
    await env.SYNC_QUEUE.sendBatch(rows.results.slice(i, i + 100).map((r) => ({ body: { kind: "rebase" as const, filter_id: r.id } })));
  }
  await setMeta(env, "prices_rebuilt_day", day);
  return rows.results.length;
}

export interface PriceHistory {
  league: string;
  days: { day: string; items: Record<string, number> }[];
}

const dayOf = (sec: number) => new Date(sec * 1000).toISOString().slice(0, 10);

/** Adds the sheet to the daily history (replacing today's entry). A new league starts a new history. */
export function addToHistory(h: PriceHistory | null, sheet: PriceSheet): PriceHistory {
  const day = dayOf(sheet.at);
  const items: Record<string, number> = {};
  for (const [name, p] of Object.entries(sheet.items)) items[name] = Math.round(p.div * 1e6) / 1e6;
  const days = h && h.league === sheet.league ? h.days.filter((d) => d.day !== day) : [];
  days.push({ day, items });
  days.sort((a, b) => a.day.localeCompare(b.day));
  return { league: sheet.league, days: days.slice(-HISTORY_DAYS) };
}

export async function priceHistory(env: Env): Promise<PriceHistory | null> {
  const obj = await env.FILTERS.get(HISTORY_KEY);
  if (!obj) return null;
  try {
    const h = (await obj.json()) as PriceHistory;
    return h && typeof h.league === "string" && Array.isArray(h.days) ? h : null;
  } catch {
    return null;
  }
}

async function recordHistory(env: Env, sheet: PriceSheet): Promise<void> {
  try {
    const next = addToHistory(await priceHistory(env), sheet);
    await env.FILTERS.put(HISTORY_KEY, JSON.stringify(next), { httpMetadata: { contentType: "application/json" } });
  } catch (e) {
    log("prices_history_failed", { error: String(e) });
  }
}
