/**
 * Main filters: one per look. /filters lists each look once ("Emberforge"); the strictness, the
 * class and the sounds are choices made on it, and the finished filter is built from them here.
 * Shared by the website (web/src/pages/filters.tsx) and the starter list (community/listed.ts).
 */
import { CLASS_DEFENSES, CLASS_WEAPONS, STRICTNESS, STRICTNESS_NAMES } from "../shared/lists";
import { applyClassRule, applyDefenseRules, applyEndgameRules } from "./presets";
import type { Recipe } from "./recipe";
import { libraryById } from "./sound-library";
import { NEVERSINK_LOOK, soundPackById, templateById, type LookOptions } from "./template";

export interface MainChoice {
  /** A look id, or "neversink" for NeverSink's own filter. */
  look: string;
  /** Strictness, 0 (Soft) to 6 (Uber Plus Strict). */
  level: number;
  /** A class name, or "" for every class. */
  cls?: string;
  /** A sound library pack, "none" for the game's alerts only, or "" for the look's own. */
  library?: string;
  /** An alert pack (SOUND_PACKS), or "" for the look's own alerts. */
  pack?: string;
  /** NeverSink's color style (NeverSink's own filter only). */
  style?: string;
  /**
   * Auto strictness: the desktop app changes the strictness as the character levels ("Match my
   * character"). `level` is then only what a file built on its own holds.
   */
  auto?: boolean;
  /** Auto class: the desktop app reads the class from the game. Until it has, the filter is for every class. */
  clsAuto?: boolean;
}

/** What Auto strictness loads with the desktop app's own settings: Regular in the campaign, Strict from maps on. */
export const AUTO_LEVELS = { campaign: 1, maps: 3 } as const;
/** The word a filter's name carries in place of a strictness while it is Auto: "Frostbound Auto". */
export const AUTO_NAME = "Auto";

/** A class's rules: its weapons while leveling, then its weapons and its armor's defenses in the endgame. */
export function classRules(r: Recipe, cls: string, hide = true): void {
  const weapons = CLASS_WEAPONS[cls] ?? [];
  const defenses = CLASS_DEFENSES[cls] ?? [];
  applyEndgameRules(r, weapons, hide);
  applyDefenseRules(r, defenses, false);
  r.prefs = { ...(r.prefs ?? {}), cls, endgame: weapons.join(","), ...(hide ? { endgameHide: true } : {}), ...(defenses.length ? { defense: defenses.join(",") } : {}) };
}

/** The recipe for a main filter with these choices. Unknown choices fall back to the defaults. */
export function mainRecipe(c: MainChoice): Recipe {
  const level = Number.isInteger(c.level) && c.level >= 0 && c.level < STRICTNESS.length ? c.level : 3;
  if (c.look === NEVERSINK_LOOK) return { v: 1, base: { level, style: (c.style || "NORMAL").toUpperCase() }, look: { id: NEVERSINK_LOOK } };
  const look: LookOptions = { id: templateById(c.look)?.id };
  if (c.library === "none" || libraryById(c.library)) look.library = c.library;
  if (soundPackById(c.pack)) look.pack = c.pack;
  const r: Recipe = { v: 1, base: { level, style: "NORMAL" }, look };
  if (c.auto) r.prefs = { auto: true };
  if (c.cls && CLASS_WEAPONS[c.cls]) {
    classRules(r, c.cls);
    applyClassRule(r, c.cls);
  }
  return r;
}

/** "Emberforge Auto", "Emberforge Strict", "Emberforge Strict (Monk)". */
export function mainName(c: MainChoice): string {
  const base = c.look === NEVERSINK_LOOK ? "NeverSink" : templateById(c.look)?.name ?? "Filter";
  const level = c.auto ? AUTO_NAME : STRICTNESS_NAMES[STRICTNESS[c.level] ?? "strict"];
  return `${base} ${level}${c.cls && CLASS_WEAPONS[c.cls] ? ` (${c.cls})` : ""}`;
}
