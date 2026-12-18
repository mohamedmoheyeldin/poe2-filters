/**
 * A custom filter is a *recipe*: the site's base rules plus the player's changes. The recipe
 * is re-applied to every new version of the rules, so custom filters keep getting the base's
 * economy and game updates without the player redoing anything.
 */
import type { FilterMeta } from "./header";
import { findLine, listLine, listOf, parse, serialize, type Block, type Node } from "./parse";
import { applyStyle, styleLines, type Style } from "./style";
import { BAR, credits, layoutBody, originalHeader } from "./layout";
import { houseFormat } from "./house";
import { OWN_BASE_VERSION, ownBase } from "./own/rules";
import { ALERT_KEYS, ALERT_PICK, applyTemplate, fillRuleLook, parseLibPick, RETIRED_LOOK, soundPackById, TEMPLATES, type LookOptions } from "./template";
import { libraryById } from "./sound-library";
import { PRICE_KINDS, priceMoves, priceRuleMoves, sheetFor, type PriceRules, type PriceSheet } from "./prices";
import { byText } from "./order";
import { SHIELDS_1_0 as SHIELD_CLASSES } from "../shared/lists";

export interface CustomRule {
  id: string;
  on: boolean;
  name: string;
  action: "Show" | "Hide";
  /** Condition lines, e.g. `BaseType == "Divine Orb"`. */
  conds: string[];
  style: Style;
  /** Let later rules also apply (Continue). */
  cont: boolean;
  /** The player's folder for this rule, only for organizing them in the editor. */
  folder?: string;
}

export interface Recipe {
  v: 1;
  /** the base: strictness level (0-6) and style ("NORMAL", "DARKMODE", ...). */
  base: { level: number; style: string };
  /** Tier list moves: type -> item -> tier name (or HIDDEN). */
  tiers?: Record<string, Record<string, string>>;
  /** Mod lists of mod-based rules (HasExplicitMod): "type|tier" -> the mod names to look for. */
  mods?: Record<string, string[]>;
  /** Look changes per rule: "type|tier" -> style change. */
  styles?: Record<string, Style>;
  rules?: CustomRule[];
  /** Every label size moved by this much (-10..10), on top of other changes. */
  fontShift?: number;
  /** The editor's own choices (game stage, class, label scheme...), so it can show them again. */
  prefs?: Record<string, string | number | boolean>;
  /** Free text inserted at the very top / bottom of the filter. */
  top?: string;
  bottom?: string;
  /** Version, co-author and description for the filter's header (see header.ts). */
  meta?: FilterMeta;
  /** Global one-click edits (Themes tab). Applied before every other change, so those win. */
  global?: GlobalEdits;
  /**
   * The look the filter is drawn with: one of poe2filters.com's own templates (template.ts, the
   * default when this is missing). Applied first, so every other change wins over it.
   */
  look?: LookOptions;
  /**
   * Currency, omens, essences, fragments, runes...: a poe2filters.com look re-sorts its value tiers
   * by today's trade prices (prices.ts) when prices are given to applyRecipe. Missing or "live" =
   * the league's prices, "hardcore" = Hardcore's, "fixed" = fixed tiers that never follow prices
   * (the value keeps its old name so saved filters still load). 2026-12-09: prices on by default.
   */
  economy?: "live" | "hardcore" | "fixed";
  /**
   * The player's price rules, per kind of priced item (prices.ts): hide what is worth less than
   * `hide`, show as top tier what is worth `highlight` or more, in Exalted Orbs, using live prices.
   * Only for filters in a poe2filters.com look.
   */
  priceRules?: PriceRules;
}

/** What applyRecipe may use besides the recipe: today's prices (optional). */
export interface ApplyContext {
  prices?: PriceSheet | null;
}

/** Whole-filter edits (one click changes every matching rule). */
export interface GlobalEdits {
  /** Back to the game's defaults: remove these from every rule. */
  noSizes?: boolean;
  noBg?: boolean;
  noBorder?: boolean;
  noText?: boolean;
  noSounds?: boolean;
  noIcons?: boolean;
  noBeams?: boolean;
  /** Every shown label at the largest size (45). */
  maxSize?: boolean;
  /** Every size moved by this much (-20..20). */
  sizeShift?: number;
  /** Squeeze the sizes into [sizeMin..45], keeping their order (e.g. 18-45 becomes 30-45). */
  sizeMin?: number;
  /** Background opacity, in percent of what each rule sets (10..100). */
  bgOpacity?: number;
}

const GLOBAL_FLAGS = ["noSizes", "noBg", "noBorder", "noText", "noSounds", "noIcons", "noBeams", "maxSize"] as const;

/** Applies the global edits to every rule. */
export function applyGlobal(nodes: Node[], g: GlobalEdits | undefined): void {
  if (!g) return;
  const drop = new Set<string>();
  if (g.noSizes) drop.add("SetFontSize");
  if (g.noBg) drop.add("SetBackgroundColor");
  if (g.noBorder) drop.add("SetBorderColor");
  if (g.noText) drop.add("SetTextColor");
  if (g.noSounds) ["PlayAlertSound", "PlayAlertSoundPositional", "CustomAlertSound", "CustomAlertSoundOptional"].forEach((k) => drop.add(k));
  if (g.noIcons) drop.add("MinimapIcon");
  if (g.noBeams) drop.add("PlayEffect");
  const blocks = nodes.filter((n): n is Block => n.kind === "block");
  const sizes = blocks.map((b) => Number(b.lines[findLine(b, "SetFontSize")]?.split(/\s+/)[1])).filter((v) => Number.isFinite(v) && v > 0);
  const lo = sizes.length ? Math.min(...sizes) : 18;
  for (const b of blocks) {
    if (drop.size) b.lines = b.lines.filter((l) => !drop.has(l.trim().split(/\s+/)[0]));
    const i = findLine(b, "SetFontSize");
    if (i >= 0 && !g.noSizes) {
      let v = Number(b.lines[i].split(/\s+/)[1]);
      if (Number.isFinite(v)) {
        if (g.sizeMin && g.sizeMin > lo && lo < 45) v = g.sizeMin + ((v - lo) * (45 - g.sizeMin)) / (45 - lo);
        if (g.sizeShift) v += Math.max(-20, Math.min(20, g.sizeShift));
        if (g.maxSize && b.action === "Show") v = 45;
        b.lines[i] = `SetFontSize ${Math.max(1, Math.min(45, Math.round(v)))}`;
      }
    } else if (i < 0 && g.maxSize && b.action === "Show" && !g.noSizes) {
      applyStyle(b, { size: 45 });
    }
    if (g.bgOpacity !== undefined && g.bgOpacity < 100 && !g.noBg) {
      const j = findLine(b, "SetBackgroundColor");
      if (j >= 0) {
        const t = b.lines[j].trim().split(/\s+/);
        const a = t[4] !== undefined ? Number(t[4]) : 255;
        const pct = Math.max(10, Math.min(100, g.bgOpacity));
        b.lines[j] = `SetBackgroundColor ${t[1]} ${t[2]} ${t[3]} ${Math.round((a * pct) / 100)}`;
      }
    }
  }
}

/** Adds a module's changes (part of a recipe) on top of a recipe; the module wins where both change the same thing. */
export function mergeModule(r: Recipe, m: Partial<Recipe>): void {
  if (m.tiers) { r.tiers ??= {}; for (const [t, items] of Object.entries(m.tiers)) r.tiers[t] = { ...(r.tiers[t] ?? {}), ...items }; }
  if (m.styles) { r.styles ??= {}; for (const [k, s] of Object.entries(m.styles)) r.styles[k] = { ...(r.styles[k] ?? {}), ...s }; }
  if (m.mods) r.mods = { ...(r.mods ?? {}), ...m.mods };
  if (m.rules?.length) { const ids = new Set(m.rules.map((x) => x.id)); r.rules = [...m.rules, ...(r.rules ?? []).filter((x) => !ids.has(x.id))]; }
  if (m.global) r.global = { ...(r.global ?? {}), ...m.global };
}

/** True when the global edits change anything. */
export const hasGlobal = (g: GlobalEdits | undefined) =>
  !!g && (GLOBAL_FLAGS.some((k) => g[k]) || !!g.sizeShift || !!g.sizeMin || (g.bgOpacity !== undefined && g.bgOpacity < 100));

export const HIDDEN = "hidden";
export const USER_HIDDEN_TIER = "poe2filters_hidden";

/**
 * Moves one item to a tier in the recipe (its base tier = no change). Refuses keys like
 * "__proto__" that a crafted recipe or link could carry, so nothing reaches Object.prototype.
 */
export function setItemTier(r: Pick<Recipe, "tiers">, type: string, item: string, target: string, base: string | undefined): void {
  if (type === "__proto__" || type === "constructor" || type === "prototype") return;
  if (item === "__proto__" || item === "constructor" || item === "prototype") return;
  r.tiers ??= {};
  const list = (r.tiers[type] ??= {});
  if (base === target) delete list[item];
  else list[item] = target;
}

export const tierKey = (type: string, tier: string) => `${type}|${tier}`;

export interface TierInfo {
  tier: string;
  blocks: Block[];
  items: string[];
}

/**
 * The tier lists in a filter: for each type, its tiers (file order) that list base types.
 * An item belongs to the first tier that lists it (that's the rule the game matches first).
 */
export function tierLists(nodes: Node[]): Map<string, TierInfo[]> {
  const out = new Map<string, TierInfo[]>();
  const seen = new Map<TierInfo, Set<string>>();
  for (const n of nodes) {
    if (n.kind !== "block" || !n.type || !n.tier || n.disabled) continue;
    const i = findLine(n, "BaseType");
    if (i < 0) continue;
    const { op, values } = listOf(n.lines[i]);
    if (op !== "==" && op !== "") continue;
    let tiers = out.get(n.type);
    if (!tiers) out.set(n.type, (tiers = []));
    let t = tiers.find((x) => x.tier === n.tier);
    if (!t) tiers.push((t = { tier: n.tier, blocks: [], items: [] }));
    t.blocks.push(n);
    let has = seen.get(t);
    if (!has) seen.set(t, (has = new Set(t.items)));
    for (const v of values) if (!has.has(v)) { has.add(v); t.items.push(v); }
  }
  // The base rules put a louder copy for stacks before a tier's plain rule. The plain rule (a single
  // drop) is the tier's look in the editor, so it goes first; the game's file order doesn't change.
  for (const tiers of out.values()) for (const t of tiers) if (t.blocks.length > 1) t.blocks.sort((a, b) => Number(isStackRule(a)) - Number(isStackRule(b)));
  return out;
}

/** A rule that only matches stacks ("StackSize >= 3"), not a single drop. */
export const isStackRule = (b: Block): boolean => findLine(b, "StackSize") >= 0;

/** Which tier each item is in (first tier listing it). */
export function itemTiers(tiers: TierInfo[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const t of tiers) for (const item of t.items) if (!m.has(item)) m.set(item, t.tier);
  return m;
}

function setItems(b: Block, items: string[]): void {
  const i = findLine(b, "BaseType");
  const { kw, op } = listOf(b.lines[i]);
  if (items.length === 0) {
    b.disabled = true; // a rule with no base types left matches nothing useful: comment it out
    return;
  }
  b.disabled = false;
  b.lines[i] = listLine(kw, op || "==", items);
}

function blockItems(b: Block): string[] {
  const i = findLine(b, "BaseType");
  return i < 0 ? [] : listOf(b.lines[i]).values;
}

export interface ApplyReport {
  /** Changes that no longer fit the newest rules (e.g. a tier was removed). */
  skipped: string[];
}

function applyTiers(nodes: Node[], moves: Recipe["tiers"], report: ApplyReport): Node[] {
  if (!moves) return nodes;
  const lists = tierLists(nodes);
  const extra = new Map<Node, Node[]>(); // hide blocks to insert before a node
  for (const [type, items] of Object.entries(moves)) {
    const tiers = lists.get(type);
    if (!tiers) {
      report.skipped.push(`Tier list "${type}" isn't in this filter any more`);
      continue;
    }
    const current = itemTiers(tiers);
    const hidden: string[] = [];
    for (const [item, target] of Object.entries(items)) {
      const from = current.get(item);
      if (from === target) continue;
      const to = target === HIDDEN ? null : tiers.find((t) => t.tier === target);
      if (target !== HIDDEN && !to) {
        report.skipped.push(`${item}: tier "${target}" isn't in this filter any more`);
        continue;
      }
      if (from) {
        for (const b of tiers.find((t) => t.tier === from)!.blocks) setItems(b, blockItems(b).filter((x) => x !== item));
      }
      if (to) {
        for (const b of to.blocks) {
          const list = blockItems(b);
          if (!list.includes(item)) setItems(b, [...list, item].sort((a, b) => a.localeCompare(b)));
        }
      } else {
        hidden.push(item);
      }
    }
    if (hidden.length) {
      // One Hide rule for the type, before its first tier, with the same item class conditions.
      const first = tiers[0].blocks[0];
      const conds = first.lines.filter((l) => /^(Class|Rarity)\b/.test(l));
      const hide: Block = {
        kind: "block",
        action: "Hide",
        rest: ` # $type->${type} $tier->${USER_HIDDEN_TIER} (hidden with PoE2 Filters)`,
        type,
        tier: USER_HIDDEN_TIER,
        lines: [...conds, listLine("BaseType", "==", hidden.sort((a, b) => a.localeCompare(b)))],
        indent: first.indent,
      };
      extra.set(first, [...(extra.get(first) ?? []), hide, { kind: "raw", text: "" }]);
    }
  }
  if (!extra.size) return nodes;
  return nodes.flatMap((n) => [...(extra.get(n) ?? []), n]);
}

function applyMods(nodes: Node[], mods: Recipe["mods"], report: ApplyReport): void {
  if (!mods) return;
  for (const [key, list] of Object.entries(mods)) {
    const [type, tier] = key.split("|");
    let hit = false;
    for (const n of nodes) {
      if (n.kind !== "block" || n.type !== type || n.tier !== tier) continue;
      const i = findLine(n, "HasExplicitMod");
      if (i < 0) continue;
      hit = true;
      const { kw, op } = listOf(n.lines[i]);
      const clean = list.map((m) => m.replaceAll('"', "").trim()).filter(Boolean);
      if (!clean.length) n.disabled = true;
      else n.lines[i] = listLine(kw, op, clean);
    }
    if (!hit) report.skipped.push(`Mod list "${tier}" isn't in this filter any more`);
  }
}

function applyStyles(nodes: Node[], styles: Recipe["styles"], report: ApplyReport): void {
  if (!styles) return;
  for (const [key, s] of Object.entries(styles)) {
    const [type, tier] = key.split("|");
    let hit = false;
    for (const n of nodes) {
      if (n.kind === "block" && n.type === type && n.tier === tier) {
        applyStyle(n, s);
        hit = true;
      }
    }
    if (!hit) report.skipped.push(`Style for "${type}" tier "${tier}": that rule isn't in this filter any more`);
  }
}

const clean = (s: string) => s.replace(/[\r\n#]/g, " ").trim();

/**
 * Keeps "Class == ..." conditions to item classes the base filter itself names. The game refuses
 * a filter that names an item class it doesn't know, so classes that are only coming in a later
 * game version (swords, daggers and traps before PoE2 1.0) are left out until the base filter
 * uses them. A rule left with no class at all is left out for now (not reported as a problem: it
 * comes back by itself when the base filter names the class).
 */
export function fitClasses(rules: CustomRule[] | undefined, base: string): CustomRule[] {
  const out: CustomRule[] = [];
  for (const r of rules ?? []) {
    let empty = false;
    const conds = r.conds.map((c) => {
      const m = /^\s*Class\s*==\s*(\S.*)$/.exec(c);
      if (!m) return c;
      // Rules saved before PoE2 1.0 may name "Shields", which 1.0 split into three classes.
      const names = [...new Set([...m[1].matchAll(/"([^"]+)"/g)].flatMap((x) => (x[1] === "Shields" ? SHIELD_CLASSES : [x[1]])))];
      if (!names.length) return c;
      const known = names.filter((n) => base.includes(`"${n}"`));
      if (known.length === names.length && !/"Shields"/.test(c)) return c;
      if (!known.length) empty = true;
      return `Class == ${known.map((n) => `"${n}"`).join(" ")}`;
    });
    if (empty) continue;
    out.push({ ...r, conds });
  }
  return out;
}

export function ruleNodes(rules: CustomRule[] | undefined, ours = false): Node[] {
  const on = (rules ?? []).filter((r) => r.on);
  if (!on.length) return [];
  const out: Node[] = ours
    ? [BAR, "#:: 00 :: Your own rules (these come first, so they win)", BAR, ""].map((text): Node => ({ kind: "raw", text }))
    : [
        { kind: "raw", text: "#===============================================================================================================" },
        { kind: "raw", text: "# [PoE2 Filters] Custom rules (these come first, so they win)" },
        { kind: "raw", text: "#===============================================================================================================" },
        { kind: "raw", text: "" },
      ];
  for (const r of on) {
    out.push({
      kind: "block",
      action: r.action,
      rest: ` # $type->custom $tier->${r.id} ${clean(r.name)}`.trimEnd(),
      type: "custom",
      tier: r.id,
      lines: [...r.conds.map((c) => c.trim()).filter(Boolean), ...(r.action === "Show" ? styleLines(r.style) : []), ...(r.cont ? ["Continue"] : [])],
      indent: "\t",
    });
    out.push({ kind: "raw", text: "" });
  }
  return out;
}

function shiftFonts(nodes: Node[], shift: number): void {
  const d = Math.max(-10, Math.min(10, Math.round(shift)));
  for (const n of nodes) {
    if (n.kind !== "block") continue;
    const i = findLine(n, "SetFontSize");
    if (i < 0) continue;
    const v = Number(n.lines[i].split(/\s+/)[1]);
    if (Number.isFinite(v)) n.lines[i] = `SetFontSize ${Math.max(18, Math.min(45, v + d))}`;
  }
}


/** Free text from the player: parsed, so its rules are real blocks. */
const freeText = (t: string | undefined, title: string): Node[] =>
  t && t.trim() ? parse(`# [PoE2 Filters] ${title}\n${t.replace(/\r\n?/g, "\n").trim()}\n`) : [];

/** Base text + recipe -> the custom filter text. */
/** True when the filter has opted in to trade prices: live tier sorting or price rules. */
export function usesPrices(r: Pick<Recipe, "economy" | "priceRules">): boolean {
  return usesLivePrices(r) || !!(r.priceRules && Object.keys(r.priceRules).length);
}
/** What older recipes stored for fixed tiers; still read, never written. */
export const LEGACY_FIXED = RETIRED_LOOK;
export const fixedTiers = (r: { economy?: string }) => r.economy === "fixed" || r.economy === LEGACY_FIXED;

/** True when currency tiers follow trade prices: every poe2filters.com look unless set to fixed tiers. */
export function usesLivePrices(r: Pick<Recipe, "economy">): boolean {
  return !fixedTiers(r);
}

export function applyRecipe(base: string, recipe: Recipe, name?: string, ctx: ApplyContext = {}): { text: string; report: ApplyReport } {
  const report: ApplyReport = { skipped: [] };
  // Every filter runs on poe2filters.com's own rules and item tiers (own/rules.ts); the `base`
  // text is not used (kept in the signature for its callers).
  void base;
  const own = ownBase(recipe.base.level);
  return applyOriginal(parse(own), recipe, name, report, ctx.prices ?? null, own);
}

const newReport = (): ApplyReport => ({ skipped: [] });

/**
 * The player's changes on a set of tagged rules: one-click edits, prices, tier moves, mod lists,
 * styles and sizes, in that order (later ones win). No look, header or layout: applyRecipe adds those.
 */
export function applyChanges(nodes: Node[], recipe: Recipe, report: ApplyReport = newReport(), prices: PriceSheet | null = null, sheet: PriceSheet | null = prices): Node[] {
  applyGlobal(nodes, recipe.global);
  // Today's prices first, then the player's own moves on top (theirs win).
  const moved = prices ? priceMoves(nodes, prices) : {};
  // The player's price rules on top of that.
  if (sheet && recipe.priceRules) {
    for (const [type, items] of Object.entries(priceRuleMoves(nodes, sheet, recipe.priceRules, HIDDEN))) moved[type] = { ...(moved[type] ?? {}), ...items };
  }
  for (const [type, items] of Object.entries(recipe.tiers ?? {})) moved[type] = { ...(moved[type] ?? {}), ...items };
  nodes = applyTiers(nodes, moved, report);
  applyMods(nodes, recipe.mods, report);
  applyStyles(nodes, recipe.styles, report);
  if (recipe.fontShift) shiftFonts(nodes, recipe.fontShift);
  return nodes;
}

/** The rules with a poe2filters.com look, in our own file layout (see template.ts and layout.ts). */
function applyOriginal(parsed: Node[], recipe: Recipe, name: string | undefined, report: ApplyReport, all: PriceSheet | null, base: string): { text: string; report: ApplyReport } {
  // The league's prices, or Hardcore's when the filter asks for them.
  const sheet = sheetFor(all, recipe.economy);
  // Live re-sorting can be turned off; the player's own price rules still use the prices.
  // Prices on by default (2026-12-09); economy "fixed" keeps the tiers fixed.
  const prices = usesLivePrices(recipe) ? sheet : null;
  applyTemplate(parsed, recipe.look);
  const { body, sections } = layoutBody(parsed);
  let nodes = body;
  nodes = applyChanges(nodes, recipe, report, prices, sheet);
  const info = { name, meta: recipe.meta, look: recipe.look, level: recipe.base.level, baseVersion: OWN_BASE_VERSION, sections, prices: prices ?? (recipe.priceRules ? sheet : null) };
  const rules = ruleNodes(fitClasses(recipe.rules, base), true);
  // The site's own extra rules (class presets, starters) take the rest of their look from the
  // chosen look and follow the text size; the player's own rules stay exactly as they wrote them.
  const builtIn = rules.filter((n): n is Block => n.kind === "block" && /^(preset|p2f)-/.test(n.tier ?? ""));
  for (const b of builtIn) fillRuleLook(b, recipe.look);
  if (recipe.fontShift) shiftFonts(builtIn, recipe.fontShift);
  // Our own way of writing rules (house.ts); the player's free text stays as they wrote it.
  houseFormat(nodes);
  houseFormat(rules);
  const top = [...freeText(recipe.top, "Your rules (top)"), ...rules];
  const bottom = freeText(recipe.bottom, "Your rules (bottom)");
  const out: Node[] = [...originalHeader(info), ...top, ...(top.length ? [{ kind: "raw", text: "" } as Node] : []), ...nodes];
  if (bottom.length) out.push({ kind: "raw", text: "" }, ...bottom);
  out.push(...credits(info));
  return { text: serialize(out) + "\n", report };
}

/** Stable short hash of a recipe (decides whether a custom filter needs uploading again). */
export async function recipeHash(recipe: Recipe): Promise<string> {
  const data = new TextEncoder().encode(canonical(recipe));
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return [...d.slice(0, 10)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v)
      .sort(byText)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}

/** Checks a recipe from the network: shape and sizes. Returns an error message or null. */
export function recipeProblem(r: unknown): string | null {
  if (!r || typeof r !== "object") return "Recipe must be an object";
  const x = r as Recipe;
  if (x.v !== 1) return "Unknown recipe version";
  if (!x.base || !Number.isInteger(x.base.level) || typeof x.base.style !== "string") return "Recipe needs a base filter";
  if (JSON.stringify(r).length > 200_000) return "This filter has too many changes (200 KB max)";
  if (x.rules && (!Array.isArray(x.rules) || x.rules.length > 200)) return "At most 200 custom rules";
  for (const rule of x.rules ?? []) {
    if (!rule || typeof rule.id !== "string" || !/^[\w-]{1,40}$/.test(rule.id)) return "Bad custom rule id";
    if (!Array.isArray(rule.conds) || rule.conds.some((c) => typeof c !== "string")) return "Bad custom rule conditions";
    if (rule.folder !== undefined && (typeof rule.folder !== "string" || rule.folder.length > 40)) return "Bad custom rule folder";
  }
  for (const k of ["top", "bottom"] as const) if (x[k] !== undefined && typeof x[k] !== "string") return `${k} must be text`;
  if (x.global !== undefined) {
    if (!x.global || typeof x.global !== "object") return "Bad global edits";
    for (const [k, v] of Object.entries(x.global)) {
      if ((GLOBAL_FLAGS as readonly string[]).includes(k)) { if (typeof v !== "boolean") return `Global edit ${k} must be on or off`; }
      else if (k === "sizeShift" || k === "sizeMin" || k === "bgOpacity") { if (typeof v !== "number" || !Number.isFinite(v)) return `Global edit ${k} must be a number`; }
      else return `Unknown global edit ${k}`;
    }
  }
  if (x.economy !== undefined && x.economy !== "live" && x.economy !== "hardcore" && x.economy !== "fixed" && x.economy !== LEGACY_FIXED) return "Currency tiers must be live, hardcore or fixed";
  if (x.priceRules !== undefined) {
    if (!x.priceRules || typeof x.priceRules !== "object") return "Bad price rules";
    for (const [k, v] of Object.entries(x.priceRules)) {
      if (!PRICE_KINDS.some((p) => p.id === k)) return `Unknown price rule ${k}`;
      if (!v || typeof v !== "object") return `Bad price rule ${k}`;
      for (const [f, n] of Object.entries(v)) {
        if (f === "unit") { if (n !== "ex" && n !== "div") return "Price rule unit must be ex or div"; continue; }
        if (f !== "hide" && f !== "highlight") return `Unknown price rule field ${f}`;
        if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 1_000_000) return `Price rule ${k} ${f} must be a price (a number, 0 or more)`;
      }
    }
  }
  if (x.look !== undefined) {
    if (!x.look || typeof x.look !== "object") return "Bad look";
    const id = x.look.id;
    if (id !== undefined && id !== RETIRED_LOOK && !TEMPLATES.some((t) => t.id === id)) return "Unknown look";
    if (x.look.sounds !== undefined && !["quiet", "normal", "loud"].includes(x.look.sounds)) return "Sounds must be quiet, normal or loud";
    if (x.look.minimal !== undefined && typeof x.look.minimal !== "boolean") return "Minimal must be on or off";
    if (x.look.pack !== undefined && !soundPackById(x.look.pack)) return "Unknown sound pack";
    if (x.look.alerts !== undefined) {
      if (!x.look.alerts || typeof x.look.alerts !== "object") return "Bad alert sounds";
      for (const [k, v] of Object.entries(x.look.alerts)) {
        if (!(ALERT_KEYS as readonly string[]).includes(k)) return `Unknown alert ${k}`;
        if (typeof v !== "string" || !ALERT_PICK.test(v) || (v.startsWith("lib:") && !parseLibPick(v))) return `Alert ${k} must be 1 to 16, one of the site's library sounds, or none`;
      }
    }
    if (x.look.positional !== undefined && typeof x.look.positional !== "boolean") return "Sound from the drop's spot must be on or off";
    if (x.look.library !== undefined && x.look.library !== "none" && !libraryById(x.look.library)) return "Unknown sound library pack";
    for (const k of Object.keys(x.look)) if (!["id", "sounds", "minimal", "pack", "alerts", "positional", "library"].includes(k)) return `Unknown look option ${k}`;
  }
  if (x.meta !== undefined) {
    if (!x.meta || typeof x.meta !== "object") return "Bad filter details";
    for (const [k, max] of [["version", 20], ["coauthor", 40], ["description", 200]] as const) {
      const v = x.meta[k];
      if (v !== undefined && (typeof v !== "string" || v.length > max)) return `The filter's ${k} must be text (${max} characters at most)`;
    }
  }
  return null;
}
