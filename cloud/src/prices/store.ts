/**
 * Trade prices. There is no price source right now: every filter uses its own fixed tiers. The plan
 * is to use Grinding Gear Games' own Currency Exchange data once GGG approves the developer
 * application; the tier machinery below (checkPriceTiers, PriceSheet) is kept for that.
 *
 * A sheet stored by the earlier price source is removed on the next scheduled run, and the filters
 * that followed it are rebuilt once on their fixed tiers.
 */
import { getMeta, setMeta } from "../db/meta";
import { parse } from "../filter/parse";
import { freshSheet, isPriceSheet, staleAfter, tierSignature, type PriceSheet } from "../filter/prices";
import { ownBase, STRICTNESS_COUNT } from "../filter/own/rules";
import { nowSec, type Deps, type Env } from "../types";
import { log } from "../util/log";
import { LEGACY_FIXED } from "../filter/recipe";

export const PRICES_KEY = "prices/latest.json";
export const HISTORY_KEY = "prices/history.json";

/**
 * The scheduled run's price step: removes a stored sheet (and its history) left by the earlier
 * price source, then queues one tier check per strictness so those filters go back to fixed tiers.
 * Makes no outside request. Returns true when something was removed.
 */
export async function refreshPrices(env: Env, _deps: Deps): Promise<boolean> {
  const stored = await env.FILTERS.head(PRICES_KEY);
  const history = await env.FILTERS.head(HISTORY_KEY);
  if (!stored && !history) return false;
  await env.FILTERS.delete([PRICES_KEY, HISTORY_KEY]);
  await setMeta(env, "prices_at", "");
  await setMeta(env, "prices_error", "");
  log("prices_removed", {});
  await queueTierChecks(env);
  return true;
}

/** One tier check per strictness (each fits easily in one queue run), plus filters with their own price rules. */
async function queueTierChecks(env: Env): Promise<void> {
  const msgs = Array.from({ length: STRICTNESS_COUNT }, (_, level) => ({ body: { kind: "price_tiers" as const, level } }));
  await env.SYNC_QUEUE.sendBatch(msgs);
}

/** Live poe2filters.com-look filters that follow prices, at one strictness (SQL, for the rebuild). */
const FOLLOWS_PRICES =
  "source = 'poe2filters' AND status = 'live' AND recipe_json IS NOT NULL" +
  " AND COALESCE(json_extract(recipe_json, '$.economy'), 'live') NOT IN ('fixed', '" + LEGACY_FIXED + "')";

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

/** For /api/health: whether any price sheet is stored (none is, while there is no price source). */
export async function priceStatus(env: Env, deps: Deps): Promise<Record<string, unknown>> {
  const p = await latestPrices(env);
  const age = p ? nowSec(deps) - p.at : null;
  return {
    source: null, league: p?.league ?? null, hardcore: p?.hardcore?.league ?? null, at: p?.at ?? null,
    ageMin: age === null ? null : Math.round(age / 60),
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

