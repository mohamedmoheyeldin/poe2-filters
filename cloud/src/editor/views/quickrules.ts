/**
 * Ready-made custom rules (item level, quality, sockets, gold, waystones, weapon types...),
 * friendlier condition pickers for the rule builder, and the player's own saved rule presets.
 */
import type { CustomRule } from "../../filter/recipe";
import type { Style } from "../../filter/style";
import { h, toast } from "../dom";
import { change, newId, S } from "../state";

// ---------- conditions: friendly names, kinds and value choices ----------

export type CondKind = "num" | "list" | "bool" | "rarity";

/** The conditions Path of Exile 2 uses, grouped and named for players. */
export const COND_GROUPS: { name: string; items: [kw: string, label: string, kind: CondKind][] }[] = [
  { name: "What it is", items: [
    ["BaseType", "Item name (base type)", "list"],
    ["Class", "Item class (Rings, Bows...)", "list"],
    ["Rarity", "Rarity", "rarity"],
  ] },
  { name: "Numbers", items: [
    ["AreaLevel", "Area level (where you are)", "num"],
    ["ItemLevel", "Item level", "num"],
    ["DropLevel", "Drop level (the base's level)", "num"],
    ["Quality", "Quality", "num"],
    ["Sockets", "Sockets / rune slots", "num"],
    ["StackSize", "Stack size (gold, currency)", "num"],
    ["WaystoneTier", "Waystone tier", "num"],
    ["UnidentifiedItemTier", "Unidentified item tier", "num"],
    ["GemLevel", "Gem level", "num"],
    ["Width", "Width (inventory squares)", "num"],
    ["Height", "Height (inventory squares)", "num"],
    ["BaseArmour", "Base armor", "num"],
    ["BaseEvasion", "Base evasion", "num"],
    ["BaseEnergyShield", "Base energy shield", "num"],
  ] },
  { name: "Mods", items: [
    ["HasExplicitMod", "Has mod (name)", "list"],
    ["HasImplicitMod", "Has implicit mod", "list"],
  ] },
  { name: "Yes or no", items: [
    ["Identified", "Identified", "bool"],
    ["Corrupted", "Corrupted", "bool"],
    ["TwiceCorrupted", "Corrupted twice", "bool"],
    ["Mirrored", "Mirrored", "bool"],
    ["AnyEnchantment", "Has an enchantment", "bool"],
  ] },
];

const KIND = new Map(COND_GROUPS.flatMap((g) => g.items.map(([kw, , kind]) => [kw, kind] as const)));
export const condKind = (kw: string): CondKind => KIND.get(kw) ?? (/^(Has|Class|BaseType)/.test(kw) ? "list" : "num");
export const OPS: Record<CondKind, [op: string, label: string][]> = {
  num: [[">=", "at least"], ["<=", "at most"], ["==", "exactly"], [">", "more than"], ["<", "less than"], ["!=", "not"]],
  list: [["==", "is one of"], ["!=", "is not"]],
  rarity: [["==", "is"], [">=", "at least"], ["<=", "at most"], ["!=", "is not"]],
  bool: [["", "is"]],
};
export const RARITIES = ["Normal", "Magic", "Rare", "Unique"];

/** "ItemLevel >= 82" -> ["ItemLevel", ">=", "82"]. A missing operator reads as "==" ("is" for yes/no). */
export function splitCond(line: string): [kw: string, op: string, value: string] {
  const kw = line.trim().split(/\s+/)[0] ?? "";
  const rest = line.trim().slice(kw.length).trim();
  const op = /^(?:==|!=|<=|>=|<|>|=|!)/.exec(rest)?.[0] ?? "";
  const value = rest.slice(op.length).trimStart();
  const kind = condKind(kw);
  return [kw, kind === "bool" ? "" : (op === "=" ? "==" : op === "!" ? "!=" : op) || "==", value];
}
export const joinCond = (kw: string, op: string, value: string) => [kw, op, value].filter(Boolean).join(" ");

// ---------- quick rules ----------

const gold: Style = { size: 42, text: [255, 215, 120, 255], border: [255, 215, 120, 255], bg: [40, 25, 5, 240] };
const loud: Style = { size: 45, text: [255, 255, 255, 255], border: [255, 255, 255, 255], bg: [180, 40, 40, 255], effect: { color: "Red", temp: false }, icon: { size: 0, color: "Red", shape: "Star" } };
const marked: Style = { border: [120, 200, 255, 255], icon: { size: 2, color: "Blue", shape: "Diamond" } };

interface Quick { id: string; name: string; text: string; rule: Omit<CustomRule, "id" | "on"> }

/** Common customizations as ready-made rules the player then adjusts. */
export const QUICK: Quick[] = [
  { id: "item", name: "Highlight an item", text: "Pick any item by name and make it impossible to miss.",
    rule: { name: "Highlight an item", action: "Show", conds: ['BaseType == "Divine Orb"'], style: loud, cont: false } },
  { id: "hide-item", name: "Hide an item I never want", text: "Hide a base type everywhere (Alt still shows it).",
    rule: { name: "Hide an item", action: "Hide", conds: ['BaseType == ""'], style: {}, cont: false } },
  { id: "weapon", name: "My weapon type", text: "Show and mark the weapon class your build uses, at any rarity.",
    rule: { name: "My weapon type", action: "Show", conds: ['Class == "Bows"', "Rarity <= Rare"], style: marked, cont: true } },
  { id: "hide-weapons", name: "Hide other weapon types in maps", text: "Hide normal and magic weapons your build won't use.",
    rule: { name: "Hide other weapons", action: "Hide", conds: ["AreaLevel >= 65", 'Class == "Two Hand Maces" "Crossbows" "Spears"', "Rarity <= Magic"], style: {}, cont: false } },
  { id: "ilvl", name: "High item level bases", text: "Normal and magic bases at item level 82+, for crafting.",
    rule: { name: "High item level bases", action: "Show", conds: ["ItemLevel >= 82", "Rarity <= Magic", 'Class == "Body Armours" "Rings" "Amulets"'], style: gold, cont: false } },
  { id: "quality", name: "Quality gear", text: "Gear with 20% quality or more.",
    rule: { name: "Quality gear", action: "Show", conds: ["Quality >= 20", "Rarity <= Rare"], style: marked, cont: true } },
  { id: "sockets", name: "Sockets and rune slots", text: "Gear with two or more sockets for runes and soul cores.",
    rule: { name: "Sockets", action: "Show", conds: ["Sockets >= 2", "Rarity <= Rare"], style: marked, cont: true } },
  { id: "gold", name: "Only big gold piles", text: "Hide small gold piles once you're in maps.",
    rule: { name: "Hide small gold", action: "Hide", conds: ['BaseType == "Gold"', "StackSize < 300", "AreaLevel >= 65"], style: {}, cont: false } },
  { id: "waystones", name: "Waystones from a tier", text: "Show waystones from a tier you pick, big and with a beam.",
    rule: { name: "Good waystones", action: "Show", conds: ["WaystoneTier >= 13"], style: { ...gold, effect: { color: "White", temp: false }, icon: { size: 1, color: "White", shape: "Square" } }, cont: false } },
  { id: "mod", name: "Items with a mod", text: "Show identified items that have a mod you want.",
    rule: { name: "Items with a mod", action: "Show", conds: ['HasExplicitMod == "of the Sniper"', "Identified True"], style: gold, cont: false } },
  { id: "small", name: "Small items only", text: "Hide big normal and magic gear (3+ squares tall) in maps, to save trips.",
    rule: { name: "Hide big items", action: "Hide", conds: ["Height >= 3", "Rarity <= Magic", "AreaLevel >= 65"], style: {}, cont: false } },
  { id: "no-armour", name: "Hide armor gear", text: "Hide normal and magic gear with armor in maps, if your build uses evasion or energy shield.",
    rule: { name: "Hide armor gear", action: "Hide", conds: ["BaseArmour > 0", "Rarity <= Magic", "AreaLevel >= 65"], style: {}, cont: false, folder: "Defense type" } },
  { id: "no-evasion", name: "Hide evasion gear", text: "Hide normal and magic gear with evasion in maps.",
    rule: { name: "Hide evasion gear", action: "Hide", conds: ["BaseEvasion > 0", "Rarity <= Magic", "AreaLevel >= 65"], style: {}, cont: false, folder: "Defense type" } },
  { id: "no-es", name: "Hide energy shield gear", text: "Hide normal and magic gear with energy shield in maps.",
    rule: { name: "Hide energy shield gear", action: "Hide", conds: ["BaseEnergyShield > 0", "Rarity <= Magic", "AreaLevel >= 65"], style: {}, cont: false, folder: "Defense type" } },
  { id: "my-defence", name: "Mark my defense type", text: "Mark rare gear of your defense type (pick armor, evasion or energy shield).",
    rule: { name: "My defense type", action: "Show", conds: ["BaseEvasion > 0", "Rarity == Rare"], style: marked, cont: true, folder: "Defense type" } },
  { id: "uniques", name: "Every unique", text: "All uniques with a beam and a map icon.",
    rule: { name: "Every unique", action: "Show", conds: ["Rarity == Unique"], style: { effect: { color: "Brown", temp: false }, icon: { size: 1, color: "Brown", shape: "Star" } }, cont: true } },
  { id: "corrupted", name: "Hide corrupted gear", text: "Hide corrupted normal and magic gear you can't craft on.",
    rule: { name: "Hide corrupted", action: "Hide", conds: ["Corrupted True", "Rarity <= Magic", "AreaLevel >= 65"], style: {}, cont: false } },
];

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Add rules at the end of the player's custom rules. Returns the new ids. */
export function addRules(rules: Omit<CustomRule, "id" | "on">[]): string[] {
  const ids: string[] = [];
  change((r) => {
    for (const x of rules) {
      const id = newId().slice(0, 10);
      ids.push(id);
      (r.rules ??= []).push({ ...copy(x), id, on: true });
    }
  });
  return ids;
}

export function quickRules(onAdd: (id: string) => void): HTMLElement {
  return h("div", { class: "quick-rules" },
    ...QUICK.map((q) => h("button", { type: "button", class: "quick-rule", title: "Adds this rule below, ready to adjust", onclick: () => onAdd(addRules([q.rule])[0]) },
      h("b", { text: q.name }), h("span", { text: q.text }))));
}

// ---------- the player's own rule presets ----------

const KEY = "poe2f.rulePresets";
interface Preset { name: string; rules: Omit<CustomRule, "id" | "on">[]; at: string }

function presets(): Preset[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
function savePresets(list: Preset[]): void { localStorage.setItem(KEY, JSON.stringify(list)); }

/** Save this filter's custom rules as a named set, and add saved sets to any filter. */
export function rulePresets(rerender: () => void): HTMLElement {
  const list = presets();
  const mine = S.doc.recipe.rules ?? [];
  const name = h("input", { class: "wide-input", maxLength: 40, placeholder: "e.g. My ranger rules", "aria-label": "Name for the preset" });
  const save = () => {
    const n = (name as HTMLInputElement).value.trim() || `${S.doc.name} rules`;
    if (!mine.length) return toast("Add a rule first", true);
    const next = [...presets().filter((p) => p.name !== n), { name: n, at: new Date().toISOString().slice(0, 10), rules: mine.map(({ id: _id, on: _on, ...rest }) => copy(rest)) }];
    savePresets(next);
    toast(`Saved “${n}” (${mine.length} rule${mine.length === 1 ? "" : "s"})`);
    rerender();
  };
  return h("div", { class: "panel rule-presets" },
    h("h3", { text: "My rule presets" }),
    h("p", { class: "muted", text: "Save your rules once and add them to any filter, like your build's weapon rules or your hide list. They stay in this browser and are part of a full backup." }),
    h("div", { class: "row" }, name, h("button", { text: "Save my rules as a preset", disabled: !mine.length, onclick: save })),
    list.length
      ? h("ul", { class: "preset-list" }, ...list.map((p) => h("li", {},
          h("span", { class: "preset-name" }, h("b", { text: p.name }), h("small", { class: "muted", text: ` ${p.rules.length} rule${p.rules.length === 1 ? "" : "s"} · ${p.at}` })),
          h("button", { text: "Add to this filter", onclick: () => { addRules(p.rules); toast(`Added “${p.name}”`); } }),
          h("button", { class: "danger", text: "Delete", onclick: () => { savePresets(presets().filter((x) => x.name !== p.name)); rerender(); } }))))
      : null);
}
