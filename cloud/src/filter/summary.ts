/**
 * Save pipeline step 7: a plain-language list of what a filter changes versus its base, e.g.
 * "Exalted Orb: moved from the C tier to the S tier" or "Currency, S tier: sound changed".
 * Shown on filter pages, in the editor and in the desktop app.
 */
import type { DiffLine } from "../shared/manifest";
import { listOf, parse, type Block, type Node } from "./parse";
import { fixedTiers, HIDDEN, itemTiers, tierLists, type Recipe } from "./recipe";
import type { Style } from "./style";
import { normalizeBlock } from "./fingerprint";
import { ourSectionName, sectionOf } from "./layout";
import { isOriginalLook, soundPackById, templateById } from "./template";
import { PRICE_KINDS, pricesLabel, type PriceSheet } from "./prices";


/** the base's section names for each rule type ("currency->omen" -> "Omens"). */
export function typeTitles(nodes: Node[]): Map<string, string> {
  const m = new Map<string, string>();
  let section = "";
  let sub = "";
  for (const n of nodes) {
    if (n.kind === "raw") {
      const s = sectionOf(n.text);
      if (s?.level === 1) {
        section = ourSectionName(s.title);
        sub = "";
      } else if (s) sub = s.title;
    } else if (n.type && !m.has(n.type)) m.set(n.type, sub || section || n.type);
  }
  return m;
}

export function tierName(t: string): string {
  if (t === HIDDEN || t === "poe2filters_hidden") return "hidden";
  if (/^[a-z]$/.test(t)) return `${t.toUpperCase()} tier`;
  if (/^t\d+$/.test(t)) return `tier ${t.slice(1)}`;
  return t.replace(/[_-]+/g, " ");
}

const WHAT: Record<keyof Style, string> = {
  text: "text color", border: "border color", bg: "background", size: "text size", sound: "sound", effect: "light beam", icon: "minimap icon", dropSound: "game drop sound", dropSoundIfAlert: "game drop sound with an alert", hide: "visibility",
};

function styleWords(s: Style): string {
  const parts: string[] = [];
  for (const k of Object.keys(s) as (keyof Style)[]) {
    if (k === "hide") parts.push(s.hide ? "now hidden" : "now shown");
    else if (s[k] === null) parts.push(`${WHAT[k]} removed`);
    else parts.push(`${WHAT[k]} changed`);
  }
  return parts.join(", ");
}

/** From a recipe (the editor's filters): precise and readable. */
export function summaryFromRecipe(baseText: string, r: Recipe, prices?: PriceSheet | null): DiffLine[] {
  const nodes = parse(baseText);
  const titles = typeTitles(nodes);
  const lists = tierLists(nodes);
  const out: DiffLine[] = [];
  for (const [type, items] of Object.entries(r.tiers ?? {})) {
    const where = lists.get(type) ? itemTiers(lists.get(type)!) : new Map<string, string>();
    for (const [item, tier] of Object.entries(items)) {
      const from = where.get(item);
      out.push({
        area: titles.get(type) ?? type,
        change: tier === HIDDEN ? `${item} hidden${from ? ` (was ${tierName(from)})` : ""}` : `${item} moved ${from ? `from ${tierName(from)} ` : ""}to ${tierName(tier)}`,
      });
    }
  }
  for (const [key, s] of Object.entries(r.styles ?? {})) {
    const [type, tier] = key.split("|");
    const words = styleWords(s);
    if (words) out.push({ area: titles.get(type) ?? type, change: `${tierName(tier)}: ${words}` });
  }
  for (const [key, list] of Object.entries(r.mods ?? {})) {
    const [type, tier] = key.split("|");
    out.push({ area: titles.get(type) ?? type, change: `${tierName(tier)}: mods changed (${list.length} mod${list.length === 1 ? "" : "s"})` });
  }
  const g = r.global;
  if (g) {
    const words = [
      g.noSizes && "game's default sizes", g.noBg && "no backgrounds", g.noBorder && "no borders", g.noText && "game's text colors",
      g.noSounds && "no sounds", g.noIcons && "no map icons", g.noBeams && "no beams", g.maxSize && "every shown label at the largest size",
      g.sizeShift && `sizes ${g.sizeShift > 0 ? "+" : ""}${g.sizeShift}`, g.sizeMin && `sizes from ${g.sizeMin} up`,
      g.bgOpacity !== undefined && g.bgOpacity < 100 && `backgrounds at ${g.bgOpacity}%`,
    ].filter(Boolean);
    if (words.length) out.unshift({ area: "All labels", change: words.join(", ") });
  }
  if (r.priceRules && isOriginalLook(r.look)) {
    const parts = PRICE_KINDS.filter((k) => r.priceRules![k.id]).map((k) => {
      const x = r.priceRules![k.id]!;
      return `${k.name}: ${[x.hide !== undefined && `hide below ${x.hide} ex`, x.highlight !== undefined && `highlight from ${x.highlight} ex`].filter(Boolean).join(", ")}`;
    });
    if (parts.length) out.unshift({ area: "Price rules", change: parts.join("; ") });
  }
  if (prices && Object.keys(prices.items).length && isOriginalLook(r.look) && !fixedTiers(r)) {
    out.unshift({ area: "Currency tiers", change: `Sorted by live trade prices (${pricesLabel({ ...prices, source: undefined })}), refreshed daily` });
  }
  if (isOriginalLook(r.look)) {
    const t = templateById(r.look?.id)!;
    const pack = soundPackById(r.look?.pack);
    const extras = [r.look?.minimal && "minimal", r.look?.sounds && r.look.sounds !== "normal" && `${r.look.sounds} sounds`, pack && `${pack.name} sounds`, r.look?.alerts && Object.keys(r.look.alerts).length && "own alert picks"].filter(Boolean).join(", ");
    out.unshift({ area: "Look", change: `${t.name}${extras ? ` (${extras})` : ""}: poe2filters.com's own colors, sizes, beams, map icons and sounds` });
  }
  if (r.fontShift) out.push({ area: "All labels", change: `Text ${r.fontShift > 0 ? "bigger" : "smaller"} by ${Math.abs(r.fontShift)}` });
  for (const rule of r.rules ?? []) {
    if (!rule.on) continue;
    const base = rule.conds.find((c) => c.startsWith("BaseType"));
    const what = base ? listOf(base).values.slice(0, 3).join(", ") : rule.conds.join("; ").slice(0, 80);
    // A named rule without a base type list reads better by its name than by its raw conditions.
    const change = !base && rule.name ? rule.name : `${rule.action === "Hide" ? "Hides" : "Shows"} ${what || "items"}${rule.name ? ` (“${rule.name}”)` : ""}`;
    out.push({ area: "Custom rules", change });
  }
  if (r.top?.trim()) out.push({ area: "Custom rules", change: "Hand-written rules at the top" });
  if (r.bottom?.trim()) out.push({ area: "Custom rules", change: "Hand-written rules at the bottom" });
  return out;
}

/** From two filter texts (uploads that aren't recipes): rule-level counts per section. */
export function summaryFromText(baseText: string, text: string): DiffLine[] {
  const a = parse(baseText).filter((n): n is Block => n.kind === "block" && !n.disabled);
  const b = parse(text).filter((n): n is Block => n.kind === "block" && !n.disabled);
  const titles = typeTitles(parse(baseText));
  const key = (x: Block) => (x.type && x.tier ? `${x.type}|${x.tier}` : null);
  const baseBy = new Map(a.map((x) => [key(x), normalizeBlock(x)] as const).filter(([k]) => k));
  const counts = new Map<string, { changed: number; added: number }>();
  const bump = (area: string, f: "changed" | "added") => {
    const c = counts.get(area) ?? { changed: 0, added: 0 };
    c[f]++;
    counts.set(area, c);
  };
  for (const x of b) {
    const k = key(x);
    const area = (x.type && titles.get(x.type)) || "Other rules";
    if (!k || !baseBy.has(k)) bump(area === "Other rules" ? "New rules" : area, "added");
    else if (baseBy.get(k) !== normalizeBlock(x)) bump(area, "changed");
  }
  const seen = new Set(b.map(key));
  const removed = a.filter((x) => key(x) && !seen.has(key(x))).length;
  const out: DiffLine[] = [];
  for (const [area, c] of counts) {
    if (c.changed) out.push({ area, change: `${c.changed} rule${c.changed > 1 ? "s" : ""} changed` });
    if (c.added) out.push({ area, change: `${c.added} rule${c.added > 1 ? "s" : ""} added` });
  }
  if (removed) out.push({ area: "Removed", change: `${removed} rule${removed > 1 ? "s" : ""} removed` });
  return out;
}
