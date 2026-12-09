/**
 * Preset rules shared by the editor (Presets tab, first-visit questions) and the starter filters
 * the site lists itself (community/listed.ts). Pure: no DOM.
 */
import { ARMOR_CLASSES, ASC_FOCUS, CLASS_WEAPONS, DEFENSES, DEFENSE_NAMES, ENDGAME_LEVEL, type Defense } from "../shared/lists";
import type { CustomRule, Recipe } from "./recipe";
import type { RGBA } from "./style";

const WEAPONS = [...new Set(Object.values(CLASS_WEAPONS).flat())];
const quoted = (list: string[]) => list.map((w) => `"${w}"`).join(" ");

/** The class preset: while leveling, hide normal and magic weapons the class can't use. */
export function applyClassRule(x: Recipe, c: string): void {
  x.rules = (x.rules ?? []).filter((rule) => rule.id !== "preset-class");
  if (!c || c === "Any" || !CLASS_WEAPONS[c]) return;
  const hide = WEAPONS.filter((w) => !CLASS_WEAPONS[c].includes(w));
  x.rules.unshift({ id: "preset-class", on: true, name: `Leveling: hide weapons a ${c} can't use`, action: "Hide", conds: [`AreaLevel < ${ENDGAME_LEVEL}`, "Rarity <= Magic", `Class == ${quoted(hide)}`], style: {}, cont: false });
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

const GOLD: RGBA = [232, 194, 122, 255];
const DEFENSE_KEYS = Object.keys(DEFENSES) as Defense[];
const listWords = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0] ?? "");

/**
 * Armor preset (areas ENDGAME_LEVEL and up): rare body armors, helmets, gloves and boots with only
 * the defenses you use always show, with a gold border; optionally, normal and magic armor with
 * a defense you don't use is hidden. "Only the defenses you use" is written as "none of the
 * others" (BaseEvasion == 0 ...), which also covers pieces that mix two of yours.
 */
export function applyDefenseRules(x: Recipe, defenses: Defense[], hideOthers: boolean): void {
  x.rules = (x.rules ?? []).filter((rule) => !rule.id.startsWith("preset-defense"));
  const mine = DEFENSE_KEYS.filter((d) => defenses.includes(d));
  const others = DEFENSE_KEYS.filter((d) => !mine.includes(d));
  if (!mine.length || !others.length) return;
  const names = listWords(mine.map((d) => DEFENSE_NAMES[d]));
  const added: CustomRule[] = [{
    id: "preset-defense", on: true, name: `Endgame: show rare ${names} armor`, action: "Show",
    conds: [`AreaLevel >= ${ENDGAME_LEVEL}`, "Rarity == Rare", `Class == ${quoted(ARMOR_CLASSES)}`, ...others.map((d) => `${DEFENSES[d]} == 0`)],
    style: { border: GOLD, size: 38 }, cont: false,
  }];
  if (hideOthers) {
    for (const d of others) {
      added.push({
        id: `preset-defense-hide-${d}`, on: true, name: `Endgame: hide normal and magic ${DEFENSE_NAMES[d]} armor`, action: "Hide",
        conds: [`AreaLevel >= ${ENDGAME_LEVEL}`, "Rarity <= Magic", `Class == ${quoted(ARMOR_CLASSES)}`, `${DEFENSES[d]} > 0`], style: {}, cont: false,
      });
    }
  }
  x.rules = [...added, ...x.rules];
}

/** Ascendancy preset: the item classes an ascendancy builds on (lists.ts ASC_FOCUS) always show, with a gold border. */
export function applyAscendancyRule(x: Recipe, asc: string | undefined): void {
  x.rules = (x.rules ?? []).filter((rule) => rule.id !== "preset-ascendancy");
  const f = asc ? ASC_FOCUS[asc] : undefined;
  if (!asc || !f) return;
  const what = f.exact ? `${f.rarity.toLowerCase()}` : f.rarity === "Rare" ? "rare" : `${f.rarity.toLowerCase()} and better`;
  x.rules.unshift({
    id: "preset-ascendancy", on: true, name: `${asc}: show ${what} ${f.classes.join(", ")}`, action: "Show",
    conds: [`Rarity ${f.exact || f.rarity === "Rare" ? "==" : ">="} ${f.rarity}`, `Class == ${quoted(f.classes)}`],
    style: { border: GOLD, size: 38 }, cont: false,
  });
}
