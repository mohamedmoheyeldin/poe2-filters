/**
 * Import: a .filter file built on another filter (from another tool, or edited by hand) -> a
 * recipe, by comparing it with the site's rules at its strictness. Tier moves and look
 * changes become editable again; rules we can't place go to the free-text top.
 */
import { blockText, listOf, parse, type Block } from "./parse";
import { applyRecipe, isStackRule, itemTiers, tierLists, HIDDEN, USER_HIDDEN_TIER, type Recipe } from "./recipe";
import { detectLook } from "./layout";
import { DEFAULT_TEMPLATE } from "./template";
import { readStyle, type Style } from "./style";
import { strictnessLevel } from "../shared/lists";

/** The header has "# TYPE: 3-STRICT" and "# STYLE: DARKMODE" in the header. */
export function detectBase(text: string): { level: number; style: string } | null {
  const head = text.slice(0, 4000);
  // Ours: "#  base ........... 3-STRICT DEFAULT" (filters drawn with a poe2filters.com look).
  const ours = /^#\s*base \.+ (\d+)-\S+ ([A-Z]+)/m.exec(head);
  if (ours) return { level: Number(ours[1]), style: ours[2] === "DEFAULT" ? "NORMAL" : ours[2] };
  // Ours since the site's own base rules: "#  strictness ..... Candle" (or an old name, "Very Strict").
  const strict = /^#\s*strictness \.+ (.+)$/m.exec(head);
  if (strict && /^#\s*made by \.+ poe2filters\.com/m.test(head)) {
    const level = strictnessLevel(strict[1]);
    if (level >= 0) return { level, style: "NORMAL" };
  }
  const type = /^#\s*TYPE:\s*(\d+)-/m.exec(head);
  const style = /^#\s*STYLE:\s*([A-Z]+)/m.exec(head);
  if (!type) return null;
  const st = style ? style[1].toUpperCase() : "NORMAL";
  return { level: Number(type[1]), style: st === "DEFAULT" ? "NORMAL" : st };
}

const KEYS: (keyof Style)[] = ["text", "border", "bg", "size", "sound", "effect", "icon", "hide"];

export function diffToRecipe(baseText: string, text: string, base: Recipe["base"]): { recipe: Recipe; notes: string[] } {
  // A filter made here names its look: compare with the site's rules drawn with that look, so the
  // look itself doesn't count as a change. Anything else is compared with the signature look.
  const look = detectLook(text) ?? { id: DEFAULT_TEMPLATE };
  const b = parse(applyRecipe(baseText, { v: 1, base, look }).text);
  const t = parse(text);
  const recipe: Recipe = { v: 1, base, look };
  const notes: string[] = [];

  // Looks: the plain rule of each type|tier (a single drop), not the louder copy for stacks before it.
  const firstOf = (nodes: typeof b) => {
    const m = new Map<string, Block>();
    for (const n of nodes) {
      if (n.kind !== "block" || !n.type || !n.tier) continue;
      const key = `${n.type}|${n.tier}`;
      const seen = m.get(key);
      if (!seen || (isStackRule(seen) && !isStackRule(n))) m.set(key, n);
    }
    return m;
  };
  const baseFirst = firstOf(b);
  const mineFirst = firstOf(t);
  for (const [key, mine] of mineFirst) {
    const orig = baseFirst.get(key);
    if (!orig) continue;
    const a = readStyle(orig);
    const c = readStyle(mine);
    const patch: Style = {};
    for (const k of KEYS) {
      const av = a[k] ?? (k === "hide" ? false : null);
      const cv = c[k] ?? (k === "hide" ? false : null);
      if (JSON.stringify(av) !== JSON.stringify(cv)) (patch as Record<string, unknown>)[k] = cv;
    }
    if (Object.keys(patch).length) (recipe.styles ??= {})[key] = patch;
  }

  // Mod lists of mod-based rules.
  for (const [key, mine] of mineFirst) {
    const orig = baseFirst.get(key);
    const a = orig?.lines.find((l) => l.startsWith("HasExplicitMod"));
    const c = mine.lines.find((l) => l.startsWith("HasExplicitMod"));
    if (a && c && a !== c) (recipe.mods ??= {})[key] = listOf(c).values;
  }

  // Tier moves.
  const baseLists = tierLists(b);
  const mineLists = tierLists(t);
  for (const [type, tiers] of mineLists) {
    const was = baseLists.get(type);
    if (!was) continue;
    const before = itemTiers(was);
    const after = itemTiers(tiers);
    for (const [item, tier] of after) {
      if (before.get(item) !== tier) ((recipe.tiers ??= {})[type] ??= {})[item] = tier === USER_HIDDEN_TIER ? HIDDEN : tier;
    }
    for (const item of before.keys()) if (!after.has(item)) ((recipe.tiers ??= {})[type] ??= {})[item] = HIDDEN;
  }

  // Rules that aren't in the base (no tags, or unknown tags) -> free text at the top.
  const extra = t.filter((n): n is Block => n.kind === "block" && (!n.type || !n.tier || !baseFirst.has(`${n.type}|${n.tier}`)) && n.tier !== USER_HIDDEN_TIER);
  if (extra.length) {
    recipe.top = extra.map(blockText).join("\n\n");
    notes.push(`${extra.length} rule(s) that aren't in the base were kept as free-text rules at the top.`);
  }
  return { recipe, notes };
}
