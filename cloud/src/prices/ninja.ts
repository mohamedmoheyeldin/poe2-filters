/**
 * Today's PoE2 prices from the price source's public exchange data, fetched by the Worker at most once an
 * hour (the price source refreshes about hourly and asks apps to fetch from their own back end, with a
 * descriptive User-Agent). Stored in R2 at prices/latest.json; the editor and the website read
 * them through /api/prices, and rebuilt filters get them in applyRecipe.
 * See 
 */
import { getMeta, setMeta } from "../db/meta";
import { isPriceSheet, MIN_VOLUME, STALE_AFTER, type ItemPrice, type PriceSheet } from "../filter/prices";
import { nowSec, type Deps, type Env } from "../types";
import { log } from "../util/log";

const BASE = "";
export const PRICES_KEY = "prices/latest.json";
/** One price per item per UTC day (the day's last fetch), up to HISTORY_DAYS days, oldest first. */
export const HISTORY_KEY = "prices/history.json";
export const HISTORY_DAYS = 14;
/**
 * Item art: name -> image path on GGG's CDN (web.poecdn.com/gen/image/...), as the price source lists it.
 * Only the path is stored; pages hotlink the image from GGG's CDN (never copied or hosted here).
 * Shown on the website only, for display: icons can't appear in a .filter or in the game.
 */
export const ICONS_KEY = "prices/icons.json";
export const ICON_HOST = "https://web.poecdn.com";
/** A GGG CDN image path, from the price source's relative "/gen/image/..." or a full web.poecdn.com URL. */
export function iconPath(x: unknown): string | null {
  if (typeof x !== "string") return null;
  const p = x.startsWith(ICON_HOST) ? x.slice(ICON_HOST.length) : x;
  return /^\/gen\/image\/[\w\-=/.,%]+$/.test(p) && p.length < 600 ? p : null;
}
const UA = "poe2filters.com loot filters (+https://poe2filters.com/contact)";
/** Exchange categories (the price source's PoE2 "exchange" types). */
export const TYPES = ["Currency", "Fragments", "Essences", "SoulCores", "Runes", "Idols", "Ritual", "Delirium", "Breach", "Abyss", "Expedition", "Verisium", "UncutGems", "LineageSupportGems"];
/** Unique items (the price source's "stash" types): priced from listings, for the Prices page and previews. */
export const UNIQUE_TYPES = ["UniqueWeapons", "UniqueArmours", "UniqueAccessories", "UniqueFlasks", "UniqueCharms", "UniqueJewels", "UniqueSanctumRelics", "UniqueTablets", "PrecursorTablets"];
const HOUR = 3600;
/** Uniques with fewer listings than this are flagged low. */
const MIN_LISTINGS = 5;
/** A price that moves more than this many times since the last fetch, on thin trade, is held back. */
const JUMP = 5;

interface Overview {
  core?: { primary?: string; rates?: Record<string, number> };
  lines?: { id: string; primaryValue?: number; volumePrimaryValue?: number }[];
  items?: { id: string; name: string; image?: string }[];
}
interface StashOverview {
  lines?: { name?: string; primaryValue?: number; listingCount?: number; corrupted?: boolean; variant?: string | null; icon?: string; image?: string }[];
}

/** GET with up to 3 tries (1 s, then 4 s apart) on network errors, 429 and 5xx. */
async function get<T>(deps: Deps, url: string): Promise<T> {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await deps.sleep(attempt === 1 ? 1000 : 4000);
    try {
      const res = await deps.fetch(url, { headers: { "user-agent": UA, accept: "application/json" } });
      if (res.ok) return (await res.json()) as T;
      last = new Error(`the price source ${res.status} for ${url}`);
      if (res.status !== 429 && res.status < 500) break;
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

/** Leagues that are never "the current league": Hardcore, Solo Self-Found, Ruthless, Standard, old Early Access ones. */
const NOT_MAIN = /\b(HC|Hardcore|SSF|Solo|Ruthless|Standard|Early Access|Private)\b/i;

/**
 * The current challenge league. the price source lists it first; Hardcore, SSF, Ruthless, Standard and the
 * old "Early Access" leagues are skipped, so a new league (PoE2 1.0's Conquerors of Wraeclast) is
 * picked up by itself as soon as the price source lists it.
 */
export function pickLeague(leagues: { id: string; name: string }[]): string | null {
  const l = leagues.find((x) => !NOT_MAIN.test(x.id)) ?? leagues.find((x) => !/\b(HC|Hardcore)\b/i.test(x.id)) ?? leagues[0];
  return l?.id ?? null;
}

/** The current league's Hardcore version ("HC Conquerors of Wraeclast", "Hardcore X"), if listed. */
export function pickHardcoreLeague(leagues: { id: string; name: string }[], softcore: string): string | null {
  const hc = leagues.filter((x) => x.id !== softcore && /\b(HC|Hardcore)\b/i.test(x.id) && !/\b(SSF|Solo|Ruthless|Early Access)\b/i.test(x.id));
  const l = hc.find((x) => x.id.toLowerCase().includes(softcore.toLowerCase())) ?? hc.find((x) => !/standard/i.test(x.id));
  return l?.id ?? null;
}

/** Fetches every category and merges them into one sheet (values in Divine Orbs), with Hardcore's alongside. */
export async function fetchPrices(deps: Deps, prev: PriceSheet | null = null, icons?: Record<string, string>): Promise<PriceSheet> {
  const leagues = await get<{ id: string; name: string }[]>(deps, `${BASE}/leagues`);
  const league = pickLeague(leagues);
  if (!league) throw new Error("the price source lists no league");
  const items = await leagueItems(deps, league, prev?.league === league ? prev.items : null, icons);
  try {
    checkSheet(items, prev?.league === league ? prev.items : null);
  } catch (e) {
    // A new league whose prices aren't in yet: the old league's prices must not be used for it.
    if (prev && prev.league !== league) throw new LeagueNotReady(league, String(e));
    throw e;
  }
  const sheet: PriceSheet = { league, at: nowSec(deps), items };
  if (prev && prev.league !== league) log("prices_league_changed", { from: prev.league, to: league });
  const hc = pickHardcoreLeague(leagues, league);
  if (hc) {
    const before = prev?.hardcore?.league === hc ? prev.hardcore.items : null;
    try {
      const hcItems = await leagueItems(deps, hc, before);
      checkSheet(hcItems, before);
      sheet.hardcore = { league: hc, items: hcItems };
    } catch (e) {
      log("prices_hardcore_missing", { league: hc, error: String(e) });
      if (before) sheet.hardcore = { league: hc, items: before };
    }
  }
  return sheet;
}

/** the price source has moved to a new league but doesn't have enough of its prices yet. */
export class LeagueNotReady extends Error {
  constructor(readonly league: string, why: string) {
    super(`New league ${league} has no reliable prices yet: ${why}`);
  }
}

/**
 * Sanity checks before a sheet replaces the last one: the anchors must be there (Divine Orb worth
 * one, Exalted Orb priced), and a fetch that lost more than half of the items of the same league
 * is a the price source hiccup, not the economy.
 */
export function checkSheet(items: Record<string, ItemPrice>, prev: Record<string, ItemPrice> | null): void {
  const exchange = Object.values(items).filter((p) => p.vol > 0).length;
  if (exchange < 10) throw new Error(`the price source returned too few prices (${exchange})`);
  const ex = items["Exalted Orb"];
  if (!ex || !(ex.div > 0) || ex.div >= 1) throw new Error("Exalted Orb price missing or wrong");
  const div = items["Divine Orb"];
  if (div && Math.abs(div.div - 1) > 0.05) throw new Error(`Divine Orb priced at ${div.div} Divine Orbs`);
  if (prev) {
    const before = Object.values(prev).filter((p) => p.vol > 0).length;
    if (exchange < before / 2) throw new Error(`the price source returned ${exchange} prices, down from ${before}`);
  }
}

/** One league's prices. A category that fails keeps its last prices (when the league didn't change). */
async function leagueItems(deps: Deps, league: string, prev: Record<string, ItemPrice> | null, icons?: Record<string, string>): Promise<Record<string, ItemPrice>> {
  const items: Record<string, ItemPrice> = {};
  const q = `league=${encodeURIComponent(league)}`;
  const keepOld = (cat: string) => {
    for (const [name, p] of Object.entries(prev ?? {})) if (p.cat === cat && !items[name]) items[name] = p;
  };
  let divPerPrimary = 0;
  for (const type of TYPES) {
    let o: Overview;
    try {
      o = await get<Overview>(deps, `${BASE}/exchange/current/overview?${q}&type=${type}`);
    } catch (e) {
      log("prices_type_failed", { league, type, error: String(e) });
      keepOld(type);
      continue;
    }
    // Values are in the "primary" currency; rates say how many of each currency one primary buys.
    const primary = o.core?.primary ?? "divine";
    const toDiv = primary === "divine" ? 1 : (o.core?.rates?.divine ?? 0);
    if (!(toDiv > 0)) { keepOld(type); continue; }
    divPerPrimary ||= toDiv;
    const names = new Map((o.items ?? []).map((i) => [i.id, i.name]));
    if (icons) for (const i of o.items ?? []) { const path = iconPath(i.image); if (i.name && path) icons[i.name] = path; }
    for (const line of o.lines ?? []) {
      const name = names.get(line.id);
      const value = Number(line.primaryValue);
      if (!name || !(value > 0) || !Number.isFinite(value)) continue;
      const vol = Number(line.volumePrimaryValue ?? 0) * toDiv;
      items[name] = held({ div: value * toDiv, vol, cat: type, ...(vol < MIN_VOLUME ? { low: true } : {}) }, prev?.[name]);
    }
  }
  for (const type of UNIQUE_TYPES) {
    let o: StashOverview;
    try {
      o = await get<StashOverview>(deps, `${BASE}/stash/current/item/overview?${q}&type=${type}`);
    } catch (e) {
      log("prices_type_failed", { league, type, error: String(e) });
      keepOld(type);
      continue;
    }
    // Stash values are in the same primary currency as the exchange's (Divine Orbs on PoE2).
    const toDiv = divPerPrimary || 1;
    // The most listed plain copy of each unique (corrupted copies and variants trade differently).
    const best = new Map<string, { div: number; n: number }>();
    for (const line of o.lines ?? []) {
      const art = iconPath(line.icon ?? line.image);
      if (icons && line.name && art && !icons[line.name]) icons[line.name] = art;
      const value = Number(line.primaryValue);
      if (!line.name || line.corrupted || !(value > 0) || !Number.isFinite(value)) continue;
      const n = Number(line.listingCount ?? 0);
      const was = best.get(line.name);
      if (!was || n > was.n) best.set(line.name, { div: value * toDiv, n });
    }
    for (const [name, b] of best) {
      if (items[name]) continue; // an exchange item of the same name wins
      items[name] = held({ div: b.div, vol: 0, cat: type, n: b.n, ...(b.n < MIN_LISTINGS ? { low: true } : {}) }, prev?.[name]);
    }
  }
  return items;
}

/** Thin trade and a big jump since the last fetch: keep the last price, marked held, for one more hour. */
function held(now: ItemPrice, before: ItemPrice | undefined): ItemPrice {
  if (!before || before.held || !now.low) return now;
  const ratio = now.div / before.div;
  return ratio > JUMP || ratio < 1 / JUMP ? { ...now, div: before.div, held: true } : now;
}

/** Refreshes the stored prices when they are an hour old. Returns true when new prices were stored. */
export async function refreshPrices(env: Env, deps: Deps, force = false): Promise<boolean> {
  const last = Number(await getMeta(env, "prices_at")) || 0;
  if (!force && nowSec(deps) - last < HOUR - 300) return false;
  const prev = await latestPrices(env);
  try {
    const icons: Record<string, string> = {};
    const sheet = await fetchPrices(deps, prev, icons);
    await storeIcons(env, icons);
    await env.FILTERS.put(PRICES_KEY, JSON.stringify(sheet), { httpMetadata: { contentType: "application/json" } });
    await setMeta(env, "prices_at", String(sheet.at));
    await setMeta(env, "prices_failures", "0");
    await setMeta(env, "prices_error", "");
    await recordHistory(env, sheet);
    log("prices_stored", { league: sheet.league, items: Object.keys(sheet.items).length, hardcore: sheet.hardcore?.league ?? null, low: Object.values(sheet.items).filter((p) => p.low).length, held: Object.values(sheet.items).filter((p) => p.held).length });
    return true;
  } catch (e) {
    // Try again in 15 minutes, not every run; the last good prices stay in place.
    const failures = (Number(await getMeta(env, "prices_failures")) || 0) + 1;
    await setMeta(env, "prices_at", String(nowSec(deps) - HOUR + 900));
    await setMeta(env, "prices_failures", String(failures));
    await setMeta(env, "prices_error", String(e).slice(0, 300));
    log("prices_failed", { error: String(e), failures });
    if (e instanceof LeagueNotReady && prev) {
      // Stop using last league's prices right away: an empty sheet for the new league means every
      // filter keeps NeverSink's tiers until the price source has the new league's prices.
      const waiting: PriceSheet = { league: e.league, at: nowSec(deps), items: {} };
      await env.FILTERS.put(PRICES_KEY, JSON.stringify(waiting), { httpMetadata: { contentType: "application/json" } });
      log("prices_league_waiting", { from: prev.league, to: e.league });
      return false;
    }
    const age = prev ? nowSec(deps) - prev.at : null;
    if (age === null || age > STALE_AFTER) log("prices_stale", { level: "alert", league: prev?.league ?? null, ageMin: age === null ? null : Math.round(age / 60), failures });
    return false;
  }
}

/** Adds the fetch's item art paths to the stored ones (art rarely changes; items that leave the price source keep theirs). */
async function storeIcons(env: Env, found: Record<string, string>): Promise<void> {
  if (!Object.keys(found).length) return;
  try {
    const all = { ...((await itemIcons(env)) ?? {}), ...found };
    await env.FILTERS.put(ICONS_KEY, JSON.stringify(all), { httpMetadata: { contentType: "application/json" } });
  } catch (e) {
    log("icons_failed", { error: String(e) });
  }
}

/** Stored item art paths (name -> /gen/image/... on web.poecdn.com). */
export async function itemIcons(env: Env): Promise<Record<string, string> | null> {
  const obj = await env.FILTERS.get(ICONS_KEY);
  if (!obj) return null;
  try {
    const raw = (await obj.json()) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) { const p = iconPath(v); if (p) out[k] = p; }
    return out;
  } catch {
    return null;
  }
}

/** For /api/health: how fresh the prices are and whether fetching is failing. */
export async function priceStatus(env: Env, deps: Deps): Promise<Record<string, unknown>> {
  const p = await latestPrices(env);
  const age = p ? nowSec(deps) - p.at : null;
  return {
    league: p?.league ?? null, hardcore: p?.hardcore?.league ?? null, at: p?.at ?? null,
    ageMin: age === null ? null : Math.round(age / 60), stale: age === null || age > STALE_AFTER,
    failures: Number(await getMeta(env, "prices_failures")) || 0, error: (await getMeta(env, "prices_error")) || null,
  };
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
  await env.DB.prepare("UPDATE filters SET base_version = 'prices' WHERE source = 'poe2filters' AND status = 'live' AND (recipe_json LIKE '%\"economy\":\"live\"%' OR recipe_json LIKE '%\"economy\":\"hardcore\"%' OR recipe_json LIKE '%\"priceRules\"%')").run();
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
  // Exchange items only: uniques would make the file (read by every preview) many times larger.
  for (const [name, p] of Object.entries(sheet.items)) if (!p.cat?.startsWith("Unique") && p.cat !== "PrecursorTablets") items[name] = Math.round(p.div * 1e6) / 1e6;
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
