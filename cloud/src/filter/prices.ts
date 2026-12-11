/**
 * Live currency tiers: re-sorts the value-tiered lists (currency, omens, essences, emotions,
 * catalysts, fragments, runes and soul cores) by today's trade prices, so a currency that just
 * became valuable shows as valuable on the same day. Prices come from the price source (prices/ninja.ts),
 * fetched by the Worker every hour. The plan is to move to GGG's own Currency Exchange data
 * (web.poecdn.com/api/currency-exchange) once GGG approves the site's developer application.
 *
 * Careful by design:
 *   - only the base letter tiers (S..E) are re-sorted; what he hides stays hidden and what he
 *     shows stays shown (prices never hide an item);
 *   - an item is only moved when it trades enough to trust its price;
 *   - the player's own tier moves win over prices (they are applied afterwards).
 * Pure: no network, shared by the Worker, the editor and the website.
 */
import type { Node } from "./parse";
import { itemTiers, tierLists, type Recipe } from "./recipe";
import { FAMILIES } from "./own/dictionary";
import { byText } from "./order";

/** One item's price. */
export interface ItemPrice {
  /** Value in Divine Orbs. */
  div: number;
  /** How much of it traded, in Divine Orbs (0 for uniques, which aren't on the exchange). */
  vol: number;
  /** Price category, e.g. "Currency", "Runes", "UniqueWeapons". */
  cat?: string;
  /** Too little trade (or too few listings) to trust: shown with a warning, never used to sort. */
  low?: boolean;
  /** Uniques: how many were listed. */
  n?: number;
  /** Today's price looked wrong (a jump on thin trade), so the last good price was kept. */
  held?: boolean;
}

export interface PriceSheet {
  /** League the prices are from. */
  league: string;
  /** Where the prices come from, e.g. "the price source" (named in filter headers and on the website). */
  source?: string;
  /** When they were fetched (unix seconds). */
  at: number;
  /** Seconds between updates (PRICE_UPDATE_HOURS when fetched); sets when the sheet is stale or too old. */
  every?: number;
  /** Item name -> price. */
  items: Record<string, ItemPrice>;
  /** The same for the current Hardcore league, when the source has it. */
  hardcore?: { league: string; items: Record<string, ItemPrice> };
  /** Added when served (/api/prices): seconds since "at", and true when past staleAfter(). */
  age?: number;
  stale?: boolean;
}

/** For sheets without `every` (hourly updates): stale after 3 hours, unused after 36. */
export const STALE_AFTER = 3 * 3600;
export const MAX_AGE = 36 * 3600;
/** Stale (shown with a warning) once an update is 3 hours overdue. */
export const staleAfter = (p: Pick<PriceSheet, "every">) => (p.every ?? 0) + STALE_AFTER;
/** Not used to build filters any more once an update is a day and a half overdue: tiers go back to fixed. */
export const maxAge = (p: Pick<PriceSheet, "every">) => (p.every ?? 0) + MAX_AGE;

/** The sheet if it is recent enough to build filters with, else null (the tiers stay fixed). */
export function freshSheet(p: PriceSheet | null | undefined, nowSec: number): PriceSheet | null {
  // An empty sheet (a new league whose prices aren't in yet) counts as none.
  return p && nowSec - p.at <= maxAge(p) && Object.keys(p.items).length ? p : null;
}

/** "updated 12 min ago", "updated 3 h ago", "updated 2 days ago". */
export function updatedAgo(at: number, nowSec: number): string {
  const s = Math.max(0, nowSec - at);
  if (s < 90) return "updated just now";
  if (s < 3600) return `updated ${Math.round(s / 60)} min ago`;
  if (s < 48 * 3600) return `updated ${Math.round(s / 3600)} h ago`;
  return `updated ${Math.round(s / 86400)} days ago`;
}

/** The prices a filter uses: Hardcore's for economy "hardcore" (when known), else the league's. */
export function sheetFor(prices: PriceSheet | null | undefined, economy: string | undefined): PriceSheet | null {
  if (!prices) return null;
  if (economy === "hardcore" && prices.hardcore) return { league: prices.hardcore.league, at: prices.at, items: prices.hardcore.items };
  return prices;
}

/**
 * Tier lists sorted by value: the ones live prices may re-sort. poe2filters.com's own dictionary
 * (own/dictionary.ts: currency, currency->omen, sockets->rune, fragments...), plus the older names.
 */
export const PRICED_TYPES = /^(currency(->(omen|essence|emotions?|catalysts?|vaal|abyss|expedition))?|fragments(->generic)?|sockets->(general|rune|soulcore|idol))$/;
const LETTERS = ["s", "a", "b", "c", "d", "e"];
/** Lowest value (in Divine Orbs) for each letter tier. */
export const THRESHOLDS: [string, number][] = [["s", 0.5], ["a", 0.1], ["b", 0.03], ["c", 0.01], ["d", 0.003], ["e", 0]];
/** Below this much traded (in Divine Orbs), a price isn't trusted. */
export const MIN_VOLUME = 2;

const letterFor = (div: number) => THRESHOLDS.find(([, min]) => div >= min)![0];

/** The tier moves today's prices suggest: type -> item -> tier. */
export function priceMoves(nodes: Node[], prices: PriceSheet): NonNullable<Recipe["tiers"]> {
  const out: NonNullable<Recipe["tiers"]> = {};
  for (const [type, tiers] of tierLists(nodes)) {
    if (!PRICED_TYPES.test(type)) continue;
    const have = tiers.map((t) => t.tier).filter((t) => LETTERS.includes(t));
    if (have.length < 2) continue;
    for (const [item, tier] of itemTiers(tiers)) {
      if (!LETTERS.includes(tier)) continue; // hidden or special tiers stay the base's
      const p = prices.items[item];
      if (!p || !(p.div > 0) || p.vol < MIN_VOLUME || p.low) continue;
      // The wanted letter, or the closest one this list has.
      const want = LETTERS.indexOf(letterFor(p.div));
      const target = safeTarget(type, tier, have.reduce((best, t) => (Math.abs(LETTERS.indexOf(t) - want) < Math.abs(LETTERS.indexOf(best) - want) ? t : best), have[0]), have);
      if (target !== tier) (out[type] ??= {})[item] = target;
    }
  }
  return out;
}

/** The lowest rank each of the site's own tier lists may hide at higher strictness (own/dictionary.ts). */
const HIDE_FROM = new Map(FAMILIES.filter((f) => f.hideFrom).map((f) => [f.type, f.hideFrom!.toLowerCase()]));

/**
 * Prices may raise an item as far as its price says, but lower it by one tier at most, and never
 * into a tier a stricter filter hides: a cheap day on the market never hides an item the site's tiers
 * show (an Exalted Orb stays visible however many of them trade).
 */
function safeTarget(type: string, from: string, to: string, have: string[]): string {
  const i = LETTERS.indexOf(from);
  if (LETTERS.indexOf(to) <= i) return to;
  // One step down: the next lower tier this list has.
  const next = have.map((t) => LETTERS.indexOf(t)).filter((x) => x > i).sort((a, b) => a - b)[0];
  if (next === undefined) return from;
  const hide = HIDE_FROM.get(type);
  if (hide && i < LETTERS.indexOf(hide) && next >= LETTERS.indexOf(hide)) return from;
  return LETTERS[next];
}

/** Plain words for the filter header: "live prices, Forbidden Rites, 7 Dec 2026". */
export function pricesLabel(p: PriceSheet): string {
  const d = new Date(p.at * 1000);
  return `${p.source ? `${p.source}, ` : ""}${p.league}, ${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "Conquerors of Wraeclast, updated 12 min ago" (plus a warning when stale), for every place prices show. */
export function pricesFreshness(p: PriceSheet, nowSec: number): string {
  const old = nowSec - p.at > staleAfter(p);
  return `${p.league}, ${updatedAgo(p.at, nowSec)}${old ? " (not updated since: these may be out of date)" : ""}`;
}

/** Checks a price sheet from storage or the network. */
export function isPriceSheet(x: unknown): x is PriceSheet {
  const p = x as PriceSheet;
  return !!p && typeof p.league === "string" && typeof p.at === "number" && !!p.items && typeof p.items === "object" && (p.hardcore === undefined || (!!p.hardcore && typeof p.hardcore.league === "string" && !!p.hardcore.items && typeof p.hardcore.items === "object"));
}

// ---------------------------------------------------------------------------------------------
// Price rules: the player's own thresholds ("hide currency worth less than 1 Exalted Orb",
// "highlight anything worth 50 or more"), per kind of priced item, using the same live prices.

/** Kinds of priced items a rule can be for, and the tier lists they cover. */
export const PRICE_KINDS = [
  { id: "currency", name: "Currency", types: /^currency$/ },
  { id: "omen", name: "Omens", types: /^currency->omen$/ },
  { id: "essence", name: "Essences", types: /^currency->essence$/ },
  { id: "emotions", name: "Distilled emotions", types: /^currency->emotions?$/ },
  { id: "catalysts", name: "Catalysts", types: /^currency->catalysts?$/ },
  { id: "fragments", name: "Fragments", types: /^fragments(->generic)?$/ },
  { id: "runes", name: "Runes and soul cores", types: /^sockets->(general|rune|soulcore)$/ },
] as const;
export type PriceKind = (typeof PRICE_KINDS)[number]["id"];
/**
 * Hide what is worth less than `hide`, show as top tier what is worth `highlight` or more; values
 * in Exalted Orbs, or in Divine Orbs with unit "div".
 */
export interface PriceRule { hide?: number; highlight?: number; unit?: "ex" | "div" }
export type PriceRules = Partial<Record<PriceKind, PriceRule>>;

/**
 * Suggested thresholds (in Exalted Orbs) per strictness 0-6, the same for every kind: nothing is
 * hidden by price below IV Torch, and the bar for a top-tier highlight rises with strictness.
 */
export const PRICE_SUGGESTIONS: PriceRule[] = [
  { highlight: 20 }, { highlight: 20 }, { highlight: 30 }, { hide: 0.1, highlight: 50 }, { hide: 0.25, highlight: 50 }, { hide: 0.5, highlight: 100 }, { hide: 1, highlight: 100 },
];

/** Value of one Exalted Orb in Divine Orbs, from the sheet (null when it isn't priced). */
export function exaltInDivine(prices: PriceSheet): number | null {
  const e = prices.items["Exalted Orb"];
  return e && e.div > 0 ? e.div : null;
}

/** Value of an item in Exalted Orbs, when its price can be trusted. */
export function exaltValue(prices: PriceSheet, item: string): number | null {
  const ex = exaltInDivine(prices);
  const p = prices.items[item];
  if (!ex || !p || !(p.div > 0) || p.vol < MIN_VOLUME || p.low) return null;
  return p.div / ex;
}

/** Value of an item in Divine Orbs, when its price can be trusted. */
export function divValue(prices: PriceSheet, item: string): number | null {
  const p = prices.items[item];
  return p && p.div > 0 && p.vol >= MIN_VOLUME && !p.low ? p.div : null;
}

/**
 * Tier moves for the player's price rules: type -> item -> tier. Highlighted items go to the best
 * letter tier their list has (even ones hidden by default); items below the hide line go to the
 * player's hidden tier. Items without a trusted price are left alone.
 */
export function priceRuleMoves(nodes: Node[], prices: PriceSheet, rules: PriceRules, hiddenTier: string): NonNullable<Recipe["tiers"]> {
  const out: NonNullable<Recipe["tiers"]> = {};
  for (const [type, tiers] of tierLists(nodes)) {
    const kind = PRICE_KINDS.find((k) => k.types.test(type));
    const rule = kind && rules[kind.id];
    if (!rule || (rule.hide === undefined && rule.highlight === undefined)) continue;
    const best = LETTERS.find((l) => tiers.some((t) => t.tier === l));
    for (const [item, tier] of itemTiers(tiers)) {
      const v = rule.unit === "div" ? divValue(prices, item) : exaltValue(prices, item);
      if (v === null) continue;
      if (rule.highlight !== undefined && v >= rule.highlight && best && tier !== best) (out[type] ??= {})[item] = best;
      else if (rule.hide !== undefined && v < rule.hide && (rule.highlight === undefined || v < rule.highlight)) (out[type] ??= {})[item] = hiddenTier;
    }
  }
  return out;
}

/** How many items each rule would move, for the editor: kind -> { hidden, highlighted }. */
export function priceRuleCounts(nodes: Node[], prices: PriceSheet, rules: PriceRules, hiddenTier: string): Partial<Record<PriceKind, { hidden: number; highlighted: number }>> {
  const moves = priceRuleMoves(nodes, prices, rules, hiddenTier);
  const out: Partial<Record<PriceKind, { hidden: number; highlighted: number }>> = {};
  for (const [type, items] of Object.entries(moves)) {
    const kind = PRICE_KINDS.find((k) => k.types.test(type))!.id;
    const c = (out[kind] ??= { hidden: 0, highlighted: 0 });
    for (const tier of Object.values(items)) tier === hiddenTier ? c.hidden++ : c.highlighted++;
  }
  return out;
}

/**
 * Which tier every priced item lands in at one strictness, as a short text: when it matches the
 * last one, today's prices change nothing in the site's filters at that strictness, so nothing is
 * rebuilt (prices/ninja.ts). Sorted, so the same moves always give the same text.
 */
export function tierSignature(nodes: Node[], prices: PriceSheet | null): string {
  if (!prices) return "fixed";
  const moves = priceMoves(nodes, prices);
  return Object.keys(moves).sort(byText).map((t) => `${t}:${Object.entries(moves[t]).sort(([a], [b]) => a.localeCompare(b)).map(([i, to]) => `${i}=${to}`).join(",")}`).join(";") || "none";
}
