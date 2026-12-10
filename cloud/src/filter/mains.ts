/**
 * Main filters: one per look. /filters lists each look once ("Emberforge"); the strictness, the
 * class and the sounds are choices made on it, and the finished filter is built from them here.
 * Shared by the website (web/src/pages/filters.tsx) and the starter list (community/listed.ts).
 */
import { CLASS_DEFENSES, CLASS_WEAPONS, STRICTNESS, STRICTNESS_NAMES, STRICTNESS_OLD_NAMES } from "../shared/lists";
import { applyClassRule, applyDefenseRules, applyEndgameRules } from "./presets";
import { TEXT_SIZES, textSizeOf } from "./counts";
import type { Recipe } from "./recipe";
import { libraryById } from "./sound-library";
import { soundPackById, templateById, type LookOptions } from "./template";

export interface MainChoice {
  /** A look id. */
  look: string;
  /** Strictness, 0 (I Bonfire, shows the most) to 6 (VII Spark, shows the least). */
  level: number;
  /** A class name, or "" for every class. */
  cls?: string;
  /** An extra sound pack that needs .mp3 files (sound-library.ts); "" or "none" is the game's own sounds, the default. */
  library?: string;
  /** An alert pack (SOUND_PACKS), or "" for the look's own alerts. */
  pack?: string;
  /** Text size of every label: "small", "large" or "xlarge" ("" = the look's own sizes). See TEXT_SIZES. */
  size?: string;
  /**
   * Auto strictness: the desktop app changes the strictness as the character levels (Adaptive
   * Filtering). `level` is then only what a file built on its own holds.
   */
  auto?: boolean;
  /** Auto class: the desktop app reads the class from the game. Until it has, the filter is for every class. */
  clsAuto?: boolean;
}

/** What Auto strictness loads with the desktop app's own settings: II Brazier in the campaign, IV Torch from maps on. */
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
  const look: LookOptions = { id: templateById(c.look)?.id };
  if (libraryById(c.library)) look.library = c.library;
  if (soundPackById(c.pack)) look.pack = c.pack;
  const r: Recipe = { v: 1, base: { level, style: "NORMAL" }, look };
  const shift = TEXT_SIZES[textSizeOf(c.size)];
  if (shift) r.fontShift = shift;
  if (c.auto) r.prefs = { auto: true };
  if (c.cls && CLASS_WEAPONS[c.cls]) {
    classRules(r, c.cls);
    applyClassRule(r, c.cls);
  }
  return r;
}

/** "Emberforge Auto", "Emberforge Torch", "Emberforge Torch (Monk)". */
export function mainName(c: MainChoice, old = false): string {
  const base = templateById(c.look)?.name ?? "Filter";
  // `old`: the name these choices gave before the strictness levels were renamed ("Emberforge Strict").
  const level = c.auto ? AUTO_NAME : (old ? STRICTNESS_OLD_NAMES : STRICTNESS_NAMES)[STRICTNESS[c.level] ?? "strict"];
  return `${base} ${level}${c.cls && CLASS_WEAPONS[c.cls] ? ` (${c.cls})` : ""}`;
}
