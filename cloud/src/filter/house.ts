/**
 * poe2filters.com's own way of writing rules ("house format"), used by every filter drawn in one
 * of our looks. NeverSink's look keeps his format untouched.
 *
 *   Show # [craft B] chancing / chancea
 *       BaseType == "Heavy Belt" "Utility Belt"
 *       Rarity Normal
 *       Mirrored False
 *       Corrupted False
 *       SetTextColor 200 200 200 255
 *       SetBorderColor 176 168 156 255
 *       SetBackgroundColor 81 72 65 240
 *       SetFontSize 40
 *       MinimapIcon 1 Grey Square
 *       PlayEffect Grey Temp
 *
 * - The header tag reads "[group rank] type / tier": what kind of drop, how good it is, and the
 *   rule's type and tier (the editor and imports find rules by those).
 * - Four-space indentation.
 * - What the rule matches first (item class and base type, then rarity), then the other
 *   conditions, then the look in a fixed order: colours, size, map icon, beam, sound.
 *   Conditions are all required together, so their order never changes what a rule matches.
 *   Continue stays last.
 *
 * Rules are never reordered among themselves: the game uses the first rule that matches.
 */
import { HOUSE_HEADER, keyword, type Block, type Node } from "./parse";

export const HOUSE_INDENT = "    ";


const FIRST = ["Class", "BaseType", "Rarity"];
const LOOK = [
  "SetTextColor", "SetBorderColor", "SetBackgroundColor", "SetFontSize",
  "MinimapIcon", "PlayEffect", "PlayAlertSound", "PlayAlertSoundPositional", "CustomAlertSound", "CustomAlertSoundOptional", "DisableDropSound", "EnableDropSound", "DisableDropSoundIfAlertSound", "EnableDropSoundIfAlertSound",
];

function order(lines: string[]): string[] {
  const rank = (l: string): number => {
    const k = keyword(l);
    if (k === "Continue") return 900;
    const look = LOOK.indexOf(k);
    if (look >= 0) return 500 + look;
    if (k.startsWith("#")) return 400;
    const first = FIRST.indexOf(k);
    return first >= 0 ? first : 100;
  };
  // Stable: lines with the same rank keep their order.
  return lines.map((l, i) => [l, rank(l), i] as const).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([l]) => l);
}

/** The header comment in our format, keeping any extra words (a custom rule's name, notes). */
function header(b: Block): string {
  const own = HOUSE_HEADER.exec(b.rest);
  const group = /\+group:([a-z]+)/.exec(b.rest)?.[1] ?? own?.[1];
  const rank = /\+rank:([SABCDEF])\b/.exec(b.rest)?.[1] ?? own?.[2];
  const extra = b.rest
    .replace(HOUSE_HEADER, "")
    .replace(/^\s*#\s*/, "")
    .replace(/\$type->\S+|\$tier->\S+|\+rank:\S+|\+group:\S+|%[HD]\d\b|![a-z]+_[a-z0-9]+\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const tag = group ? `[${group}${rank ? ` ${rank}` : ""}] ` : "";
  const id = b.type && b.tier ? `${b.type} / ${b.tier}` : "";
  const text = [tag + id, extra].filter(Boolean).join(" ").trim();
  return text ? ` # ${text}` : "";
}

/** Rewrites every rule in our house format. */
export function houseFormat(nodes: Node[]): void {
  for (const n of nodes) {
    if (n.kind !== "block") continue;
    n.rest = header(n);
    n.indent = HOUSE_INDENT;
    n.lines = order(n.lines);
  }
}
