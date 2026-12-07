/**
 * Preset rules shared by the editor (Presets tab, first-visit questions) and the starter filters
 * the site lists itself (community/listed.ts). Pure: no DOM.
 */
import { CLASS_WEAPONS, ENDGAME_LEVEL } from "../shared/lists";
import type { CustomRule, Recipe } from "./recipe";
import type { RGBA } from "./style";

const WEAPONS = [...new Set(Object.values(CLASS_WEAPONS).flat())];
const quoted = (list: string[]) => list.map((w) => `"${w}"`).join(" ");

/** The class preset: while levelling, hide normal and magic weapons the class can't use. */
export function applyClassRule(x: Recipe, c: string): void {
  x.rules = (x.rules ?? []).filter((rule) => rule.id !== "preset-class");
  if (!c || c === "Any" || !CLASS_WEAPONS[c]) return;
  const hide = WEAPONS.filter((w) => !CLASS_WEAPONS[c].includes(w));
  x.rules.unshift({ id: "preset-class", on: true, name: `Levelling: hide weapons a ${c} can't use`, action: "Hide", conds: [`AreaLevel < ${ENDGAME_LEVEL}`, "Rarity <= Magic", `Class == ${quoted(hide)}`], style: {}, cont: false });
}

/** Weapons and off-hands for "Your endgame build" (every class's weapons, plus off-hands). */
export const ENDGAME_GEAR = [...new Set([...WEAPONS, "Shields", "Bucklers", "Foci", "Quivers"])].sort();

/**
 * Endgame build preset (areas ENDGAME_LEVEL and up), independent from the campaign class preset: rares of the
 * weapon and off-hand types you use always show, with a gold border; optionally, normal and magic
 * weapons of the other types are hidden.
 */
export function applyEndgameRules(x: Recipe, gear: string[], hideOthers: boolean): void {
  x.rules = (x.rules ?? []).filter((rule) => rule.id !== "preset-endgame" && rule.id !== "preset-endgame-hide");
  if (!gear.length) return;
  const added: CustomRule[] = [{
    id: "preset-endgame", on: true, name: `Endgame: show rare ${gear.join(", ")}`, action: "Show",
    conds: [`AreaLevel >= ${ENDGAME_LEVEL}`, "Rarity == Rare", `Class == ${quoted(gear)}`],
    style: { border: [232, 194, 122, 255] as RGBA, size: 38 }, cont: false,
  }];
  const others = ENDGAME_GEAR.filter((w) => !gear.includes(w));
  if (hideOthers && others.length) {
    added.push({
      id: "preset-endgame-hide", on: true, name: "Endgame: hide normal and magic weapons you don't use", action: "Hide",
      conds: [`AreaLevel >= ${ENDGAME_LEVEL}`, "Rarity <= Magic", `Class == ${quoted(others)}`], style: {}, cont: false,
    });
  }
  x.rules = [...added, ...x.rules];
}
