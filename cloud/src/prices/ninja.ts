/**
 * Trade prices from the price source's public PoE2 economy data, fetched by the Worker once every
 * PRICE_UPDATE_HOURS (default 24; the price source asks apps to fetch from their own back end, with a
 * descriptive User-Agent). Stored in R2 at prices/latest.json; the editor and the website read
 * them through /api/prices.
 *
 * Kept cheap for the Workers Free plan (Eldin, 2026-12-09):
 *   - one fetch every PRICE_UPDATE_HOURS: 13 small requests (the league list and the 12 exchange
 *     categories the site's tiers use; no unique prices), plus 12 for Hardcore only when a filter
 *     asks for Hardcore prices;
 *   - after a fetch, one queue message per strictness works out which tier every priced item lands
 *     in (tierSignature). Only when that changed since the last fetch are that strictness's filters
 *     rebuilt, and a rebuilt filter is only written when its text changed (publish.ts).
 *
 * the price source is the price source for now. The plan is to move to GGG's own Currency Exchange data
 * (web.poecdn.com/api/currency-exchange/poe2) once GGG approves the developer application; only
 * this file would change, PriceSheet stays the same.
 * See  Item art does not come from here (art/icons.ts, GGG's own data).
 */
import { getMeta, setMeta } from "../db/meta";
import { parse } from "../filter/parse";
import { freshSheet, isPriceSheet, maxAge, MIN_VOLUME, staleAfter, tierSignature, type ItemPrice, type PriceSheet } from "../filter/prices";
import { ownBase, STRICTNESS_COUNT } from "../filter/own/rules";
import { nowSec, type Deps, type Env } from "../types";
import { log } from "../util/log";

export const SOURCE = "the price source";
const BASE = "";
export const PRICES_KEY = "prices/latest.json";
/** One price per item per UTC day (the day's last fetch), up to HISTORY_DAYS days, oldest first. */
export const HISTORY_KEY = "prices/history.json";
export const HISTORY_DAYS = 14;
const UA = "poe2filters.com loot filters (+https://poe2filters.com/contact)";
/**
 * Exchange categories (the price source's PoE2 "exchange" types) holding the items the site's tiers sort
 * by price: currency, Vaal currency, omens (Ritual), essences, emotions (Delirium), catalysts
 * (Breach), abyss bones, expedition items and Verisium (the expedition list), runes, soul cores, idols and fragments.
 */
export const TYPES = ["Currency", "Fragments", "Essences", "SoulCores", "Runes", "Idols", "Ritual", "Delirium", "Breach", "Abyss", "Expedition", "Verisium"];
const HOUR = 3600;
/** A price that moves more than this many times since the last fetch, on thin trade, is held back. */
const JUMP = 5;

/** Hours between price updates: PRICE_UPDATE_HOURS, 24 when unset, kept between 1 hour and a week. */
export function updateHours(env: Pick<Env, "PRICE_UPDATE_HOURS">): number {
  const h = Number(env.PRICE_UPDATE_HOURS);
  return Number.isFinite(h) && h > 0 ? Math.min(168, Math.max(1, h)) : 24;
}

interface Overview {
  core?: { primary?: string; rates?: Record<string, number> };
  lines?: { id: string; primaryValue?: number; volumePrimaryValue?: number }[];
  items?: { id: string; name: string }[];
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
 * picked up by itself as soon as the price source lists it. Between leagues, Standard is used.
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

/** Fetches every category and merges them into one sheet (values in Divine Orbs), with Hardcore's when asked for. */
export async function fetchPrices(deps: Deps, prev: PriceSheet | null = null, opts: { hardcore?: boolean; every?: number } = {}): Promise<PriceSheet> {
  const leagues = await get<{ id: string; name: string }[]>(deps, `${BASE}/leagues`);
  if (!Array.isArray(leagues)) throw new Error("the price source league list isn't a list");
  const league = pickLeague(leagues);
  if (!league) throw new Error("the price source lists no league");
  const items = await leagueItems(deps, league, prev?.league === league ? prev.items : null);
  try {
    checkSheet(items, prev?.league === league ? prev.items : null);
  } catch (e) {
    // A new league whose prices aren't in yet: the old league's prices must not be used for it.
    if (prev && prev.league !== league) throw new LeagueNotReady(league, String(e));
    throw e;
  }
  const sheet: PriceSheet = { source: SOURCE, league, at: nowSec(deps), ...(opts.every ? { every: opts.every } : {}), items };
  if (prev && prev.league !== league) log("prices_league_changed", { from: prev.league, to: league });
  const hc = opts.hardcore === false ? null : pickHardcoreLeague(leagues, league);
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
 * is a hiccup at the source, not the economy.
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
async function leagueItems(deps: Deps, league: string, prev: Record<string, ItemPrice> | null): Promise<Record<string, ItemPrice>> {
  const items: Record<string, ItemPrice> = {};
  const q = `league=${encodeURIComponent(league)}`;
  const keepOld = (cat: string) => {
    for (const [name, p] of Object.entries(prev ?? {})) if (p.cat === cat && !items[name]) items[name] = p;
  };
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
    const names = new Map((o.items ?? []).map((i) => [i.id, i.name]));
    for (const line of o.lines ?? []) {
      const name = names.get(line.id);
      const value = Number(line.primaryValue);
      if (!name || !(value > 0) || !Number.isFinite(value)) continue;
      const vol = Number(line.volumePrimaryValue ?? 0) * toDiv;
      items[name] = held({ div: value * toDiv, vol, cat: type, ...(vol < MIN_VOLUME ? { low: true } : {}) }, prev?.[name]);
    }
  }
  return items;
}

/** Thin trade and a big jump since the last fetch: keep the last price, marked held, until the next fetch. */
function held(now: ItemPrice, before: ItemPrice | undefined): ItemPrice {
  if (!before || before.held || !now.low) return now;
  const ratio = now.div / before.div;
  return ratio > JUMP || ratio < 1 / JUMP ? { ...now, div: before.div, held: true } : now;
}

/** True when some live filter asks for Hardcore prices (then, and only then, Hardcore is fetched too). */
async function hardcoreWanted(env: Env): Promise<boolean> {
  const row = await env.DB.prepare("SELECT 1 AS x FROM filters WHERE status = 'live' AND recipe_json LIKE '%\"economy\":\"hardcore\"%' LIMIT 1").first<{ x: number }>();
  return !!row;
}

/**
 * Fetches and stores new prices when the last ones are PRICE_UPDATE_HOURS old (the scheduled run
 * calls this every 30 minutes; it returns after one small database read otherwise). After a new
 * sheet, queues the tier check (one message per strictness). Returns true when prices were stored.
 */
export async function refreshPrices(env: Env, deps: Deps, force = false): Promise<boolean> {
  const every = updateHours(env) * HOUR;
  const last = Number(await getMeta(env, "prices_at")) || 0;
  const now = nowSec(deps);
  if (!force && now - last < every - 300) return false;
  const prev = await latestPrices(env);
  try {
    const sheet = await fetchPrices(deps, prev, { hardcore: await hardcoreWanted(env), every });
    await env.FILTERS.put(PRICES_KEY, JSON.stringify(sheet), { httpMetadata: { contentType: "application/json" } });
    await setMeta(env, "prices_at", String(sheet.at));
    await setMeta(env, "prices_failures", "0");
    await setMeta(env, "prices_error", "");
    await recordHistory(env, sheet);
    log("prices_stored", { league: sheet.league, items: Object.keys(sheet.items).length, hardcore: sheet.hardcore?.league ?? null, low: Object.values(sheet.items).filter((p) => p.low).length, held: Object.values(sheet.items).filter((p) => p.held).length, everyHours: every / HOUR });
    await queueTierChecks(env);
    return true;
  } catch (e) {
    // Try again in an hour, not every run; the last good prices stay in place.
    const failures = (Number(await getMeta(env, "prices_failures")) || 0) + 1;
    await setMeta(env, "prices_at", String(now - every + HOUR));
    await setMeta(env, "prices_failures", String(failures));
    await setMeta(env, "prices_error", String(e).slice(0, 300));
    log("prices_failed", { error: String(e), failures });
    if (e instanceof LeagueNotReady && prev) {
      // Stop using last league's prices right away: an empty sheet for the new league means every
      // filter keeps its fixed tiers until the new league's prices are in.
      const waiting: PriceSheet = { source: SOURCE, league: e.league, at: now, every, items: {} };
      await env.FILTERS.put(PRICES_KEY, JSON.stringify(waiting), { httpMetadata: { contentType: "application/json" } });
      log("prices_league_waiting", { from: prev.league, to: e.league });
      await queueTierChecks(env);
      return false;
    }
    const age = prev ? now - prev.at : null;
    if (age === null || age > staleAfter(prev!)) log("prices_stale", { level: "alert", league: prev?.league ?? null, ageMin: age === null ? null : Math.round(age / 60), failures });
    // Too old to use: once, put the filters back on their fixed tiers.
    if (prev && age !== null && age > maxAge(prev) && (await getMeta(env, "prices_expired_at")) !== String(prev.at)) {
      await setMeta(env, "prices_expired_at", String(prev.at));
      log("prices_expired", { league: prev.league, ageHours: Math.round(age / HOUR) });
      await queueTierChecks(env);
    }
    return false;
  }
}

/** One tier check per strictness (each fits easily in one queue run), plus filters with their own price rules. */
async function queueTierChecks(env: Env): Promise<void> {
  const msgs = Array.from({ length: STRICTNESS_COUNT }, (_, level) => ({ body: { kind: "price_tiers" as const, level } }));
  await env.SYNC_QUEUE.sendBatch(msgs);
}

/** Live poe2filters.com-look filters that follow prices, at one strictness (SQL, for the rebuild). */
const FOLLOWS_PRICES =
  "source = 'poe2filters' AND status = 'live' AND recipe_json IS NOT NULL" +
  " AND COALESCE(json_extract(recipe_json, '$.look.id'), '') <> 'neversink'" +
  " AND COALESCE(json_extract(recipe_json, '$.economy'), 'live') <> 'neversink'";

/**
 * The queue's price step for one strictness: which tier each priced item lands in today, compared
 * with the last fetch. Unchanged: nothing is written or queued. Changed: that strictness's filters
 * are rebuilt (and only those whose text changes get a new version). Filters with their own price
 * rules or Hardcore prices depend on the exact prices, so they are rebuilt with strictness 0's check.
 * Returns how many filters were queued.
 */
export async function checkPriceTiers(env: Env, deps: Deps, level: number): Promise<number> {
  const sheet = freshSheet(await latestPrices(env), nowSec(deps));
  const sig = await shortHash(tierSignature(parse(ownBase(level)), sheet));
  const key = `price_tiers_${level}`;
  let queued = 0;
  if ((await getMeta(env, key)) !== sig) {
    await env.DB.prepare(`UPDATE filters SET base_version = 'prices' WHERE ${FOLLOWS_PRICES} AND json_extract(recipe_json, '$.base.level') = ?`).bind(level).run();
    queued += await queuePriceRebuilds(env, level);
    await setMeta(env, key, sig);
  }
  if (level === 0) {
    // Price rules and Hardcore prices: few filters, rebuilt on every new sheet.
    await env.DB.prepare(`UPDATE filters SET base_version = 'prices' WHERE ${FOLLOWS_PRICES} AND (json_extract(recipe_json, '$.priceRules') IS NOT NULL OR json_extract(recipe_json, '$.economy') = 'hardcore')`).run();
    queued += await queuePriceRebuilds(env, null);
  }
  log("price_tiers", { level, changed: queued > 0, queued });
  return queued;
}

async function queuePriceRebuilds(env: Env, level: number | null): Promise<number> {
  const rows = level === null
    ? await env.DB.prepare("SELECT id FROM filters WHERE status = 'live' AND base_version = 'prices' AND (json_extract(recipe_json, '$.priceRules') IS NOT NULL OR json_extract(recipe_json, '$.economy') = 'hardcore')").all<{ id: string }>()
    : await env.DB.prepare("SELECT id FROM filters WHERE status = 'live' AND base_version = 'prices' AND json_extract(recipe_json, '$.base.level') = ?").bind(level).all<{ id: string }>();
  for (let i = 0; i < rows.results.length; i += 100) {
    await env.SYNC_QUEUE.sendBatch(rows.results.slice(i, i + 100).map((r) => ({ body: { kind: "rebase" as const, filter_id: r.id } })));
  }
  return rows.results.length;
}

async function shortHash(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d).slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** For /api/health: how fresh the prices are, how often they update, and whether fetching is failing. */
export async function priceStatus(env: Env, deps: Deps): Promise<Record<string, unknown>> {
  const p = await latestPrices(env);
  const age = p ? nowSec(deps) - p.at : null;
  return {
    source: p?.source ?? SOURCE, league: p?.league ?? null, hardcore: p?.hardcore?.league ?? null, at: p?.at ?? null,
    everyHours: updateHours(env), ageMin: age === null ? null : Math.round(age / 60),
    stale: age === null || age > staleAfter(p!), used: !!freshSheet(p, nowSec(deps)),
    failures: Number(await getMeta(env, "prices_failures")) || 0, error: (await getMeta(env, "prices_error")) || null,
  };
}

/** The stored prices, or null (filters then keep their fixed currency tiers). */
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
