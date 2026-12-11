/**
 * Filter syntax check, line by line, so mistakes in custom rules show up before the game
 * refuses the filter. Unknown condition names are warnings (the game adds new ones), broken
 * values are errors.
 */
import { tokens } from "./parse";
import { COLORS, SHAPES } from "./style";
import { byText } from "./order";

export interface Problem {
  line: number; // 1-based
  level: "error" | "warning";
  message: string;
}

const NUMERIC = new Set([
  "AreaLevel", "ItemLevel", "DropLevel", "Quality", "Sockets", "Height", "Width", "StackSize", "GemLevel",
  "UnidentifiedItemTier", "WaystoneTier", "BaseArmour", "BaseEnergyShield", "BaseEvasion", "BaseWard",
  "CorruptedMods", "EnchantmentPassiveNum", "MapTier", "LinkedSockets", "BaseDefencePercentile", "MemoryStrands",
  "HasEaterOfWorldsImplicit", "HasSearingExarchImplicit",
]);
const LISTS = new Set(["Class", "BaseType", "HasExplicitMod", "HasEnchantment", "HasImplicitMod", "EnchantmentPassiveNode", "Rarity", "HasInfluence", "SocketGroup", "GemQualityType", "ArchnemesisMod"]);
const BOOLS = new Set([
  "Identified", "Corrupted", "Mirrored", "TwiceCorrupted", "HasVaalUniqueMod", "IsVaalUnique", "AnyEnchantment",
  "FracturedItem", "SynthesisedItem", "Replica", "TransfiguredGem", "ZanaMemory", "Scourged", "BlightedMap", "UberBlightedMap",
  "ElderMap", "ShapedMap", "ShaperItem", "ElderItem", "HasCruciblePassiveTree", "AlternateQuality", "Sanctified", "AlwaysShow",
  "Exceptional", "Fated", "Foulborn", "Imbued", "MirageMap", "Vestigial",
]);
const RARITIES = new Set(["Normal", "Magic", "Rare", "Unique"]);
const NUM_OPS = new Set(["<", "<=", ">", ">=", "=", "==", "!=", "!"]);
const LIST_OPS = new Set(["=", "==", "!", "!="]);
const FLAGS = new Set(["Continue", "DisableDropSound", "EnableDropSound", "DisableDropSoundIfAlertSound", "EnableDropSoundIfAlertSound"]);

export const CONDITIONS = [...LISTS, ...NUMERIC, ...BOOLS].sort(byText);
export const ACTIONS = [
  "SetTextColor", "SetBorderColor", "SetBackgroundColor", "SetFontSize", "PlayAlertSound", "PlayAlertSoundPositional",
  "CustomAlertSound", "CustomAlertSoundOptional", "MinimapIcon", "PlayEffect", ...FLAGS,
];

const isInt = (s: string | undefined) => s !== undefined && /^-?\d+$/.test(s);
const inRange = (s: string | undefined, lo: number, hi: number) => isInt(s) && Number(s) >= lo && Number(s) <= hi;

/** Problems with one body line (no indentation). Empty = fine. */
export function checkLine(line: string): { level: "error" | "warning"; message: string } | null {
  const raw = line.trim();
  if (!raw || raw.startsWith("#")) return null;
  if ((raw.match(/"/g) || []).length % 2) return { level: "error", message: "A quote (\") is missing" };
  const t = tokens(raw);
  const kw = t[0];
  const args = t.slice(1);
  const colorOk = () => args.length >= 3 && args.length <= 4 && args.every((a) => inRange(a, 0, 255));

  switch (kw) {
    case "SetTextColor":
    case "SetBorderColor":
    case "SetBackgroundColor":
      return colorOk() ? null : { level: "error", message: `${kw} needs 3 or 4 numbers from 0 to 255 (red green blue [opacity])` };
    case "SetFontSize":
      return inRange(args[0], 1, 45) && args.length === 1 ? null : { level: "error", message: "SetFontSize needs one number from 1 to 45" };
    case "PlayAlertSound":
    case "PlayAlertSoundPositional":
      if (args[0] === "None" && args.length === 1) return null;
      if (!args[0] || (!inRange(args[0], 1, 16) && !/^Sh[A-Za-z]+$/.test(args[0]))) return { level: "error", message: `${kw} needs a sound from 1 to 16` };
      if (args[1] !== undefined && !inRange(args[1], 0, 300)) return { level: "error", message: "Volume must be 0 to 300" };
      return null;
    case "CustomAlertSound":
    case "CustomAlertSoundOptional":
      if (!/^\S+\s+"[^"]+"/.test(raw)) return { level: "error", message: `${kw} needs a file name in quotes` };
      return null;
    case "MinimapIcon":
      if (args[0] === "-1") return null;
      if (!inRange(args[0], 0, 2)) return { level: "error", message: "MinimapIcon size must be 0 (large), 1 or 2 (small)" };
      if (!COLORS.includes(args[1])) return { level: "error", message: `Icon color must be one of: ${COLORS.join(", ")}` };
      if (!SHAPES.includes(args[2])) return { level: "error", message: `Icon shape must be one of: ${SHAPES.join(", ")}` };
      return null;
    case "PlayEffect":
      if (args[0] === "None") return null;
      if (!COLORS.includes(args[0])) return { level: "error", message: `Beam color must be one of: ${COLORS.join(", ")}` };
      if (args[1] !== undefined && args[1] !== "Temp") return { level: "error", message: 'Only "Temp" can follow the beam color' };
      return null;
  }
  if (FLAGS.has(kw)) {
    const ok = args.length === 0 || (kw !== "Continue" && args.length === 1 && (args[0] === "True" || args[0] === "False"));
    return ok ? null : { level: "error", message: kw === "Continue" ? "Continue takes no values" : `${kw} takes True, False or nothing` };
  }

  if (NUMERIC.has(kw)) {
    const op = args[0] && NUM_OPS.has(args[0]) ? args.shift() : "";
    if (kw === "Sockets" && args.length === 1 && /^\d*[RGBADW]*$/i.test(args[0]) && args[0]) return null;
    if (!args.length || !args.every((a) => isInt(a))) return { level: "error", message: `${kw} needs a whole number, e.g. ${kw} >= 2` };
    if (op && op !== "==" && op !== "=" && args.length > 1) return { level: "error", message: `Only one number after ${op}` };
    return null;
  }
  if (BOOLS.has(kw)) {
    return args.length === 1 && (args[0] === "True" || args[0] === "False") ? null : { level: "error", message: `${kw} needs True or False` };
  }
  if (LISTS.has(kw)) {
    const op = args[0] && (LIST_OPS.has(args[0]) || NUM_OPS.has(args[0])) ? args.shift()! : "";
    if (!args.length) return { level: "error", message: `${kw} needs at least one value` };
    if (kw === "Rarity") {
      if (!args.every((a) => RARITIES.has(a))) return { level: "error", message: "Rarity is Normal, Magic, Rare or Unique" };
      return null;
    }
    if (kw === "HasExplicitMod" && op && /^[<>]=?$/.test(op)) return null;
    if (op && !LIST_OPS.has(op) && !/^[<>]=?\d*$/.test(op)) return { level: "error", message: `${kw} can't use ${op}` };
    if (!/"/.test(raw) && args.some((a) => /\s/.test(a))) return { level: "warning", message: "Put names with spaces in quotes" };
    return null;
  }
  return { level: "warning", message: `"${kw}" isn't a known filter keyword; the game may reject it` };
}

/** Whole filter (or a free-text part of one). */
export function validate(text: string): Problem[] {
  const out: Problem[] = [];
  let inBlock = false;
  let sawBlock = false;
  let blockLine = 0;
  let bodyCount = 0;
  const closeBlock = () => {
    if (inBlock && bodyCount === 0) out.push({ line: blockLine, level: "warning", message: "This rule has no conditions: it matches every item" });
    inBlock = false;
  };
  text.replace(/\r\n?/g, "\n").split("\n").forEach((line, i) => {
    const n = i + 1;
    if (/^(Show|Hide|Minimal)\b/.test(line)) {
      closeBlock();
      inBlock = sawBlock = true;
      blockLine = n;
      bodyCount = 0;
      const after = line.replace(/^(Show|Hide|Minimal)/, "");
      if (after.trim() && !after.trim().startsWith("#")) out.push({ line: n, level: "error", message: "Only a # comment can follow Show / Hide" });
      return;
    }
    if (!line.trim()) {
      closeBlock();
      return;
    }
    if (/^\s*#/.test(line)) return;
    if (/^Import\b/.test(line)) {
      closeBlock();
      if (!/^Import\s+"[^"]+"(\s+Optional)?\s*(#.*)?$/.test(line)) out.push({ line: n, level: "error", message: 'Import needs a file name in quotes, e.g. Import "extra.filter" Optional' });
      return;
    }
    if (/^\S/.test(line)) {
      const kw = line.trim().split(/\s/)[0];
      out.push({
        line: n,
        level: "error",
        message: inBlock || [...ACTIONS, ...CONDITIONS].includes(kw)
          ? "Indent the lines inside a rule (start them with a tab or spaces)"
          : "Every rule starts with Show, Hide or Minimal",
      });
      return;
    }
    if (!inBlock) {
      out.push({ line: n, level: "error", message: sawBlock ? "This line isn't inside a rule (an empty line ends a rule)" : "Start a rule with Show or Hide first" });
      return;
    }
    if (!/^\s*Continue\b/.test(line) && !ACTIONS.includes(line.trim().split(/\s/)[0])) bodyCount++;
    const p = checkLine(line);
    if (p) out.push({ line: n, ...p });
  });
  closeBlock();
  return out;
}
