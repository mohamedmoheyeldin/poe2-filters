/**
 * Drop tiers S..F: NeverSink's tiers of every list mapped onto one scale, so Tier Lists and
 * Cosmetic can show columns S (best) .. E (visible) and F (hidden) for whole pages of lists.
 */
import { rankOf } from "../filter/template";
import { HOUSE_HEADER } from "../filter/parse";
import { USER_HIDDEN_TIER, HIDDEN, itemTiers, type TierInfo } from "../filter/recipe";
import { S, niceType } from "./state";

export const RANKS = ["S", "A", "B", "C", "D", "E", "F"] as const;
export type Rank = (typeof RANKS)[number];
export const RANK_INFO: Record<Rank, { name: string; color: string; note: string }> = {
  S: { name: "S-Tier", color: "purple", note: "the best drops" },
  A: { name: "A-Tier", color: "red", note: "very valuable" },
  B: { name: "B-Tier", color: "orange", note: "valuable" },
  C: { name: "C-Tier", color: "yellow", note: "worth a look" },
  D: { name: "D-Tier", color: "white", note: "useful" },
  E: { name: "E-Tier", color: "visible", note: "shown, no highlight" },
  F: { name: "F-Tier", color: "hidden", note: "hidden" },
};

export interface Page {
  id: string;
  name: string;
  test: (type: string) => boolean;
  explain: string;
}

const EQUIP = /^(leveling|rr|ut|hidelayer|questlike|legacytemp|lowstrictness|decorators|endgame->(conditionalhiders|salvagable|jewellery)|exotic->state|anyremaining)/;
const GEAR = /(normalcraft|exoticbases|exotic->exceptional|xenotiering|endgame->flasks|endgame->charms|endgame->salvagable)/;

export const PAGES: Page[] = [
  { id: "uniques", name: "Uniques", test: (t) => /^uniques/.test(t), explain: "Unique items are tiered by their base type: the most valuable unique on that base decides the tier. Drag a base to another tier to highlight it more or less." },
  { id: "chance", name: "Chance Bases", test: (t) => /^chancing/.test(t), explain: "Normal items worth using an Orb of Chance on, because a valuable unique uses that base. Drag bases between tiers to show the ones you're hunting." },
  { id: "gear", name: "Gear Bases", test: (t) => GEAR.test(t) && !/jewellery/.test(t), explain: "Crafting bases, flasks and charms. Higher tiers are better bases for crafting. Move bases to match your build." },
  { id: "jewellery", name: "Jewelry Bases", test: (t) => /jewellery/.test(t), explain: "Rings, amulets and belts by how good they are as crafting bases." },
  { id: "items", name: "Items", test: (t) => EQUIP.test(t) && !GEAR.test(t) && !/jewellery/.test(t), explain: "Equipment while leveling and in the endgame: which kinds of items are shown, and how strongly." },
  { id: "currency", name: "Currency", test: () => true, explain: "Currency and everything that stacks or socketing: orbs, runes, soul cores, omens, catalysts, fragments, gems and more. They are tiered by how rare and useful they are. Drag an item to another tier to change how it looks and sounds, or to F to hide it. Your moves stay when NeverSink updates the filter." },
];

/** The page a list belongs to (first match; Currency takes the rest). */
export function pageOf(type: string): Page {
  return PAGES.find((p) => p.id !== "currency" && p.test(type)) ?? PAGES.find((p) => p.id === "currency")!;
}

export function displayOrder(): Page[] {
  const order = ["currency", "uniques", "chance", "gear", "jewellery", "items"];
  return order.map((id) => PAGES.find((p) => p.id === id)!);
}

/** Rank of each tier of a list. */
export function tierRanks(tiers: TierInfo[]): Map<string, Rank> {
  const m = new Map<string, Rank>();
  for (const t of tiers) m.set(t.tier, rankOfTier(t));
  return m;
}

/**
 * NeverSink marks how important each rule is in its header: "!apex_stier" for the very best,
 * and "%H8" / "%D7" (highlight level 1-9) for the rest. Letter tiers (s, a, b...) keep their letter.
 */
export function rankOfTier(t: TierInfo): Rank {
  const b = t.blocks[0];
  if (t.tier === USER_HIDDEN_TIER || !b || b.action === "Hide") return "F";
  if (/^[sabcde]$/.test(t.tier)) return t.tier.toUpperCase() as Rank;
  // Our own tag (filters drawn with a poe2filters.com look) or NeverSink's tags.
  if (/\+rank:[A-F]\b/.test(b.rest) || HOUSE_HEADER.exec(b.rest)?.[2]) return rankOf(b) as Rank;
  if (/!apex_stier\b/.test(b.rest)) return "S";
  const m = /%[HD](\d)/.exec(b.rest);
  const n = m ? Number(m[1]) : 0;
  if (n >= 8) return "A";
  if (n === 7) return "B";
  if (n === 6) return "C";
  if (n === 5) return "D";
  return "E";
}

/** The tier of a list to put an item in when it's dropped on a rank column. */
export function tierForRank(tiers: TierInfo[], rank: Rank): string {
  if (rank === "F") return HIDDEN;
  const ranks = tierRanks(tiers);
  const want = RANKS.indexOf(rank);
  let best: string | null = null;
  let bestD = 99;
  for (const [tier, r] of ranks) {
    if (r === "F") continue;
    const d = Math.abs(RANKS.indexOf(r) - want) + (RANKS.indexOf(r) < want ? 0.5 : 0); // prefer the lower tier on ties
    if (d < bestD) {
      bestD = d;
      best = tier;
    }
  }
  return best ?? HIDDEN;
}

export interface RankedItem {
  type: string;
  item: string;
  tier: string;
  rank: Rank;
}

/** Every item of a page with its rank, grouped by list title. */
export function pageItems(page: Page): { type: string; title: string; items: RankedItem[] }[] {
  const out: { type: string; title: string; items: RankedItem[] }[] = [];
  for (const [type, tiers] of S.out.lists) {
    if (pageOf(type).id !== page.id) continue;
    const ranks = tierRanks(tiers);
    const g = S.groups.find((x) => x.type === type);
    const catchAll = new Set(tiers.filter(isCatchAll).map((t) => t.tier));
    const items = [...itemTiers(tiers)].filter(([, tier]) => !catchAll.has(tier)).map(([item, tier]) => ({ type, item, tier, rank: ranks.get(tier) ?? "E" }));
    out.push({ type, title: g ? niceType(g) : type, items });
  }
  // The page's main lists first (Currency before Omens, Gold...), then by name.
  out.sort((a, b) => Number(b.type === page.id || b.type === "currency") - Number(a.type === page.id || a.type === "currency") || a.type.split("->").length - b.type.split("->").length || a.title.localeCompare(b.title));
  // Same title twice: add NeverSink's list name.
  for (const g of out) if (out.filter((x) => x.title === g.title).length > 1) g.title = `${g.title} · ${g.type.split("->").slice(-1)[0]}`;
  return out;
}

/** "type|tier" keys of a page at a rank (for Cosmetic drop tier styles). */
export function keysAtRank(page: Page, rank: Rank): string[] {
  const keys: string[] = [];
  for (const [type, tiers] of S.out.lists) {
    if (pageOf(type).id !== page.id) continue;
    for (const [tier, r] of tierRanks(tiers)) if (r === rank && tier !== USER_HIDDEN_TIER) keys.push(`${type}|${tier}`);
  }
  return keys;
}

/** NeverSink's pink "unknown item" safety rules: not a real tier. */
export function isCatchAll(t: TierInfo): boolean {
  return /!utility_unknownitem/.test(t.blocks[0]?.rest ?? "") || t.tier === "restex";
}
