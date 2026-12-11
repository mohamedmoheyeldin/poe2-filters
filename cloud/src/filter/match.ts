/**
 * Runs an item through a filter like the game does: rules top to bottom, the first match
 * wins, and rules with Continue add their look and keep going. Used by the editor's preview
 * and item tester ("why is my item hidden?").
 */
import { keyword, listOf, tokens, type Block, type Node } from "./parse";
import { readStyle, type Style } from "./style";

export interface Item {
  baseType: string;
  name?: string;
  class: string;
  rarity: "Normal" | "Magic" | "Rare" | "Unique";
  areaLevel: number;
  itemLevel?: number;
  dropLevel?: number;
  quality?: number;
  stackSize?: number;
  sockets?: number;
  width?: number;
  height?: number;
  gemLevel?: number;
  waystoneTier?: number;
  unidentifiedItemTier?: number;
  identified?: boolean;
  corrupted?: boolean;
  mirrored?: boolean;
  [k: string]: unknown;
}

export interface MatchResult {
  /** Final look; `hide` true when the item is hidden. */
  style: Style;
  /** Index (in the node list) of the rule that decided, and any Continue rules before it. */
  decided: number | null;
  continued: number[];
}

const RARITY = ["Normal", "Magic", "Rare", "Unique"];
const PROP: Record<string, string> = {
  AreaLevel: "areaLevel", ItemLevel: "itemLevel", DropLevel: "dropLevel", Quality: "quality", StackSize: "stackSize",
  Sockets: "sockets", Width: "width", Height: "height", GemLevel: "gemLevel", WaystoneTier: "waystoneTier",
  UnidentifiedItemTier: "unidentifiedItemTier", Identified: "identified", Corrupted: "corrupted", Mirrored: "mirrored",
};

function cmp(op: string, a: number, b: number): boolean {
  switch (op) {
    case "<": return a < b;
    case "<=": return a <= b;
    case ">": return a > b;
    case ">=": return a >= b;
    case "!":
    case "!=": return a !== b;
    default: return a === b;
  }
}

function condition(line: string, item: Item): boolean {
  const kw = keyword(line);
  if (kw === "Class" || kw === "BaseType") {
    const { op, values } = listOf(line);
    const v = kw === "Class" ? item.class : item.baseType;
    const exact = op === "==";
    const hit = values.some((x) => (exact ? v === x : v.includes(x)));
    return op === "!" || op === "!=" ? !hit : hit;
  }
  if (kw === "Rarity") {
    const { op, values } = listOf(line);
    const r = RARITY.indexOf(item.rarity);
    if (op && /^[<>]/.test(op)) return cmp(op, r, RARITY.indexOf(values[0]));
    const hit = values.includes(item.rarity);
    return op === "!" || op === "!=" ? !hit : hit;
  }
  const t = tokens(line);
  const prop = PROP[kw] ?? kw.charAt(0).toLowerCase() + kw.slice(1);
  const val = item[prop];
  if (t[1] === "True" || t[1] === "False") return (val === true) === (t[1] === "True");
  const args = t.slice(1);
  const op = args.length && /^[<>=!]/.test(args[0]) ? args.shift()! : "==";
  if (args.length && args.every((a) => /^-?\d+$/.test(a))) {
    const n = typeof val === "number" ? val : 0;
    return op === "==" || op === "=" ? args.some((a) => n === Number(a)) : cmp(op, n, Number(args[0]));
  }
  // Mod and enchantment conditions: the tester's items have none.
  return op === "!" || op === "!=";
}

const STYLE_KWS = new Set([
  "SetTextColor", "SetBorderColor", "SetBackgroundColor", "SetFontSize", "PlayAlertSound", "PlayAlertSoundPositional",
  "CustomAlertSound", "CustomAlertSoundOptional", "MinimapIcon", "PlayEffect", "Continue", "DisableDropSound",
  "EnableDropSound", "DisableDropSoundIfAlertSound", "EnableDropSoundIfAlertSound",
]);

export function matches(b: Block, item: Item): boolean {
  return b.lines.every((l) => {
    const kw = keyword(l);
    return kw.startsWith("#") || STYLE_KWS.has(kw) || condition(l, item);
  });
}

function merge(into: Style, s: Style): void {
  for (const k of Object.keys(s) as (keyof Style)[]) if (s[k] !== undefined && k !== "hide") (into as Record<string, unknown>)[k] = s[k];
}

export function evaluate(nodes: Node[], item: Item): MatchResult {
  const style: Style = {};
  const continued: number[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.kind !== "block" || n.disabled || !matches(n, item)) continue;
    merge(style, readStyle(n));
    style.hide = n.action === "Hide";
    if (n.lines.some((l) => keyword(l) === "Continue")) {
      continued.push(i);
      continue;
    }
    return { style, decided: i, continued };
  }
  // No rule matched: the game shows the item with its default look.
  return { style: { ...style, hide: continued.length ? style.hide : false }, decided: null, continued };
}

/**
 * An item copied in game (Ctrl+C on it) -> Item. `bases` are the base type names the filter
 * knows, to find the base inside magic item names ("Glowing Ruby Ring of the Whale").
 */
export function parseCopiedItem(text: string, bases: Iterable<string>, areaLevel = 80): Item | null {
  const lines = text.replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim());
  const get = (k: string) => {
    const l = lines.find((x) => x.startsWith(`${k}:`));
    return l ? l.slice(k.length + 1).trim() : undefined;
  };
  const cls = get("Item Class");
  const rarityRaw = get("Rarity");
  if (!cls || !rarityRaw) return null;
  const rarity = (RARITY.includes(rarityRaw) ? rarityRaw : "Normal") as Item["rarity"];
  const start = lines.findIndex((l) => l.startsWith("Rarity:")) + 1;
  const names: string[] = [];
  for (let i = start; i < lines.length && !lines[i].startsWith("---"); i++) if (lines[i]) names.push(lines[i]);
  let baseType = names[names.length - 1] ?? "";
  const known = [...bases];
  if (!known.includes(baseType)) {
    const found = known.filter((b) => baseType.includes(b)).sort((a, b) => b.length - a.length)[0];
    if (found) baseType = found;
    else baseType = baseType.replace(/^Superior /, "");
  }
  const num = (k: string) => {
    const v = get(k);
    const m = v && /-?\d+/.exec(v.replaceAll(",", ""));
    return m ? Number(m[0]) : undefined;
  };
  const stack = get("Stack Size");
  return {
    class: cls,
    rarity,
    baseType,
    name: names.length > 1 ? names[0] : undefined,
    areaLevel,
    itemLevel: num("Item Level"),
    quality: num("Quality"),
    stackSize: stack ? Number(stack.split("/")[0].replace(/\D/g, "")) || 1 : 1,
    gemLevel: num("Level"),
    waystoneTier: num("Waystone Tier"),
    sockets: (get("Sockets")?.match(/S/g) || []).length || undefined,
    identified: !lines.includes("Unidentified"),
    corrupted: lines.includes("Corrupted"),
    mirrored: lines.includes("Mirrored"),
  };
}
