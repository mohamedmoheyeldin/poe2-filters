/**
 * Fixed lists shared by the website, the editor, the API and the desktop app (bundled for it).
 * Update CLASSES when Grinding Gear Games adds classes or ascendancies.
 */

/**
 * PoE2 1.0 launches on 11 December 2026 (Pacific time; GGG hasn't given the hour). From midnight
 * Pacific that day the Duelist and the Shadow show in every class picker, on /filters and in the
 * ready-made filters, with no deploy needed. Their weapon classes are only written into a filter
 * once NeverSink's filter names them (recipe.ts fitClasses), so a filter never names an item class
 * the game doesn't know yet. See docs/LAUNCH-1.0.md.
 */
export const LAUNCH_1_0_AT = Date.UTC(2026, 11, 11, 8); // 00:00 PST, 11 Dec 2026
/** The pre-built pages are made as if 1.0 were out (scripts/prerender.mjs sets P2F_FORCE_1_0), so the
 *  Duelist's and Shadow's filter pages already exist when their filters appear at launch. */
export const LAUNCH_1_0 = Date.now() >= LAUNCH_1_0_AT || (globalThis as { P2F_FORCE_1_0?: boolean }).P2F_FORCE_1_0 === true;
/** The game version a new filter is made for: "1.0" from launch, "0.5" before. Shown as a tag on filters. */
export const gameVersionAt = (ms: number = Date.now()): string => (ms >= LAUNCH_1_0_AT ? "1.0" : "0.5");

/** The classes, ascendancies and weapons 1.0 adds (Master-at-Arms may arrive a little later). */
export const CLASSES_1_0: Record<string, string[]> = {
  Duelist: ["Knight", "Master-at-Arms"],
  Shadow: ["Assassin", "Infiltrator"],
};
/**
 * 1.0 is reported to split shields into three item classes (bucklers stay shields). Rules only
 * ever write a class name NeverSink's filter already uses (recipe.ts fitClasses), so listing
 * them is safe before his 1.0 release and they switch on by themselves after it.
 */
export const SHIELDS_1_0 = ["Tower Shields", "Crest Shields", "Targes"];
export const CLASS_WEAPONS_1_0: Record<string, string[]> = {
  Duelist: ["One Hand Swords", "Two Hand Swords", "Shields", ...SHIELDS_1_0],
  Shadow: ["Daggers", "Traps"],
};

/**
 * Area level where maps (the endgame) start: the class presets switch from campaign to endgame
 * rules here. 65 in Early Access; check it after 1.0 adds Acts 5 and 6 (docs/LAUNCH-1.0.md).
 */
export const ENDGAME_LEVEL = 65;

export const CLASSES: Record<string, string[]> = {
  Warrior: ["Titan", "Warbringer", "Smith of Kitava"],
  Mercenary: ["Witchhunter", "Gemling Legionnaire", "Tactician"],
  Ranger: ["Deadeye", "Pathfinder"],
  Huntress: ["Amazon", "Ritualist"],
  Monk: ["Invoker", "Acolyte of Chayula"],
  Witch: ["Infernalist", "Blood Mage", "Lich"],
  Sorceress: ["Stormweaver", "Chronomancer", "Disciple of Varashta"],
  Druid: ["Oracle", "Shaman"],
  ...(LAUNCH_1_0 ? CLASSES_1_0 : {}),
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
  ...(LAUNCH_1_0 ? CLASS_WEAPONS_1_0 : {}),
};

/** The defenses on armor pieces, as filters name them. */
export const DEFENSES = { armor: "BaseArmour", evasion: "BaseEvasion", es: "BaseEnergyShield" } as const; // us-english-ok (game keyword)
export type Defense = keyof typeof DEFENSES;
export const DEFENSE_NAMES: Record<Defense, string> = { armor: "armor", evasion: "evasion", es: "energy shield" };
/**
 * The defenses each class's starting attributes give (Strength: armor, Dexterity: evasion,
 * Intelligence: energy shield). A player can pick others in the editor.
 */
export const CLASS_DEFENSES: Record<string, Defense[]> = {
  Warrior: ["armor"], Mercenary: ["armor", "evasion"], Ranger: ["evasion"], Huntress: ["evasion"], Monk: ["evasion", "es"],
  Witch: ["es"], Sorceress: ["es"], Druid: ["armor", "es"], Duelist: ["armor", "evasion"], Shadow: ["evasion", "es"],
};
/** Armor item classes (their defense type is read from the item, not its class). */
export const ARMOR_CLASSES = ["Body Armours", "Helmets", "Gloves", "Boots"];

/**
 * What an ascendancy cares about beyond its class's weapons and defenses: item classes its
 * passives build on, which the ascendancy preset keeps in view. Only ascendancies with a clear
 * item focus are listed; the others use their class's weapons and defenses alone.
 */
export const ASC_FOCUS: Record<string, { classes: string[]; rarity: "Normal" | "Magic" | "Rare"; exact?: boolean; why: string }> = {
  Pathfinder: { classes: ["Life Flasks", "Mana Flasks", "Charms"], rarity: "Magic", why: "its passives build on flasks and charms" },
  Ritualist: { classes: ["Rings", "Charms"], rarity: "Magic", why: "it wears an extra ring and builds on charms" },
  "Smith of Kitava": { classes: ["Body Armours"], rarity: "Normal", exact: true, why: "its Smith's Masterwork passives work on a normal body armor" },
  Warbringer: { classes: ["Shields", ...SHIELDS_1_0], rarity: "Rare", why: "its passives build on blocking with a shield" },
  Lich: { classes: ["Jewels"], rarity: "Magic", why: "its passives build on a socketed jewel" },
};

export const PURPOSES: Record<string, string> = {
  leveling: "Leveling",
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
