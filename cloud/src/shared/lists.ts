/**
 * Fixed lists shared by the website, the editor, the API and the desktop app (bundled for it).
 * Update CLASSES when Grinding Gear Games adds classes or ascendancies.
 */

export const CLASSES: Record<string, string[]> = {
  Warrior: ["Titan", "Warbringer", "Smith of Kitava"],
  Mercenary: ["Witchhunter", "Gemling Legionnaire", "Tactician"],
  Ranger: ["Deadeye", "Pathfinder"],
  Huntress: ["Amazon", "Ritualist"],
  Monk: ["Invoker", "Acolyte of Chayula"],
  Witch: ["Infernalist", "Blood Mage", "Lich"],
  Sorceress: ["Stormweaver", "Chronomancer", "Disciple of Varashta"],
  Druid: ["Oracle", "Shaman"],
};
export const CLASS_NAMES = Object.keys(CLASSES);
export const ASCENDANCIES = Object.values(CLASSES).flat();

/** Weapon item classes each class levels with (used by the class preset). */
export const CLASS_WEAPONS: Record<string, string[]> = {
  Warrior: ["One Hand Maces", "Two Hand Maces", "Shields"],
  Mercenary: ["Crossbows", "Shields"],
  Ranger: ["Bows", "Quivers"],
  Huntress: ["Spears", "Bucklers"],
  Monk: ["Quarterstaves"],
  Witch: ["Wands", "Sceptres", "Foci"],
  Sorceress: ["Staves", "Wands", "Foci"],
  Druid: ["Talismans", "Staves"],
};

export const PURPOSES: Record<string, string> = {
  leveling: "Levelling",
  mapping: "Mapping",
  endgame: "Endgame",
  bossing: "Bossing",
  farming: "Farming",
  crafting: "Crafting",
  ssf: "Solo Self-Found",
  racing: "Racing",
};

/** NeverSink's strictness levels, by number (0 = Soft). */
export const STRICTNESS = ["soft", "regular", "semi-strict", "strict", "very-strict", "uber-strict", "uber-plus-strict"] as const;
export type Strictness = (typeof STRICTNESS)[number];
export const STRICTNESS_NAMES: Record<Strictness, string> = {
  soft: "Soft",
  regular: "Regular",
  "semi-strict": "Semi-Strict",
  strict: "Strict",
  "very-strict": "Very Strict",
  "uber-strict": "Uber Strict",
  "uber-plus-strict": "Uber Plus Strict",
};

export const BUILD_TAG_RE = /^[a-z0-9][a-z0-9 -]{0,23}$/;
export const MAX_BUILD_TAGS = 8;

/** "Smith of Kitava" -> "smith-of-kitava" */
export const slugPart = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 40);
