/**
 * The poe2filters.com base filter: every rule of a filter made on poe2filters.com, before a look
 * colors it (template.ts). Written for poe2filters.com.
 *
 * - Stackable items are tiered by name in dictionary.ts.
 * - Equipment is judged by what the game tells a filter about any item (rarity, item level,
 *   quality, sockets, unidentified tier), so new bases and new weapon types work without a list.
 * - `level` is the strictness, 0 (Soft) to 6 (Uber Plus): the stricter, the more low drops are
 *   hidden once you are in maps. In the campaign almost everything useful stays visible.
 * - Anything no rule knows is shown with an alert by the last rule, never hidden.
 * - Special states the game reports (mirrored, corrupted twice, enchanted, Vaal uniques) are caught
 *   before any rule that hides, so no strictness can hide them.
 * - A stack of a currency shows one rank louder than a single piece, and a big stack of a currency
 *   a strict filter hides still shows (StackSize).
 *
 * Which game conditions the rules use, and which are left out on purpose, is listed in
 * docs/FILTER-TOOLBOX.md ("What the base rules use").
 *
 * Every rule is tagged "$type->.. $tier->.. +rank:X +group:kind": the editor finds rules by type
 * and tier, and a look styles them by kind and rank.
 */
import { ENDGAME_LEVEL } from "../../shared/lists";
import { FAMILIES, LEGACY_PREFIX, type Family, type Group, type Rank } from "./dictionary";

export const OWN_BASE_VERSION = "1.3.0";
export const STRICTNESS_COUNT = 7;

type Action = "Show" | "Hide";
interface Rule {
  action: Action;
  type: string;
  tier: string;
  group: Group;
  rank: Rank;
  conds: string[];
}
type Item = Rule | { section: string } | { sub: string };

const RANKS: Rank[] = ["S", "A", "B", "C", "D", "E"];
const q = (names: string[]) => names.map((n) => `"${n}"`).join(" ");
const CAMPAIGN = `AreaLevel < ${ENDGAME_LEVEL}`;

/** Equipment item classes in PoE2 1.0 (shields split into Tower Shields, Crest Shields and Targes; swords, daggers and traps added). New ones are caught by size (see "Other gear"). */
export const ARMOUR_CLASSES = ["Body Armours", "Helmets", "Gloves", "Boots", "Tower Shields", "Crest Shields", "Targes", "Bucklers", "Foci", "Quivers"]; // us-english-ok (game keyword)
export const WEAPON_CLASSES = ["Bows", "Crossbows", "One Hand Maces", "Two Hand Maces", "Quarterstaves", "Spears", "Sceptres", "Staves", "Wands", "Talismans", "One Hand Swords", "Two Hand Swords", "Daggers", "Traps"];
export const JEWELRY_CLASSES = ["Rings", "Amulets", "Belts"];
const GEAR = `Class == ${q([...ARMOUR_CLASSES, ...WEAPON_CLASSES])}`;
const JEWELRY = `Class == ${q(JEWELRY_CLASSES)}`;
const ALL_GEAR = `Class == ${q([...ARMOUR_CLASSES, ...WEAPON_CLASSES, ...JEWELRY_CLASSES])}`;

/** Unique items on these bases include the rarest in the game: they get the top alert. */
const CHASE_UNIQUE_BASES = [
  "Heavy Belt", "Utility Belt", "Ring", "Stellar Amulet", "Silk Robe", "Grand Regalia", "Sacrificial Regalia",
  "Spiral Wraps", "Furtive Wraps", "Plumed Cap",
  "Moulded Mitts", "Conqueror Plate", "Desolate Crossbow", "Shrine Sceptre", "Timeless Jewel", "Time-Lost Diamond", "Diamond", "Sapphire",
];
const RELICS = ["Urn Relic", "Amphora Relic", "Vase Relic", "Seal Relic", "Coffer Relic", "Tapestry Relic", "Incense Relic"];
const TRIALS = ["Djinn Barya", "Test of Strength Barya", "Test of Will Barya", "Test of Cunning Barya", "Test of Time Barya", "Inscribed Ultimatum"];

/**
 * Which ranks of a tiered family are hidden in maps at each strictness. Ranks S to C always show.
 * (Hidden items still show while you hold Alt.)
 */
/**
 * Repeated drops: the game draws one label per item on the floor and no filter can merge them, but
 * a stack (several of one currency as a single drop) is one label. A stack this big shows one rank
 * louder than a single piece, and a stack of a rank a strict filter hides still shows in maps.
 */
const STACK_UP: Partial<Record<Rank, number>> = { B: 3, C: 3, D: 5, E: 10 };
const RANK_UP: Partial<Record<Rank, Rank>> = { B: "A", C: "B", D: "C", E: "D" };
/** Bases the game starts dropping this late are the top bases of their kind. */
const TOP_BASE = "DropLevel >= 65";

function hiddenInMaps(level: number, rank: Rank, f: Family): boolean {
  if (!f.hideFrom) return false;
  if (rank === "E") return level >= 2;
  if (rank === "D") return level >= 4;
  return false;
}

function familyRules(f: Family, level: number): Item[] {
  const out: Item[] = [{ sub: f.title }];
  for (const rank of RANKS) {
    const names = f.tiers[rank];
    if (!names?.length) continue;
    const base = { type: f.type, tier: rank.toLowerCase(), group: f.group, conds: [`BaseType == ${q(names)}`] };
    // Gems never stack; everything else in the dictionary does.
    const up = f.group !== "gem" ? RANK_UP[rank] : undefined;
    if (up) out.push({ ...base, action: "Show", rank: up, conds: [...base.conds, `StackSize >= ${STACK_UP[rank]}`] });
    if (hiddenInMaps(level, rank, f)) {
      out.push({ ...base, action: "Show", rank, conds: [...base.conds, CAMPAIGN] });
      out.push({ ...base, action: "Hide", rank });
    } else {
      out.push({ ...base, action: "Show", rank });
    }
  }
  return out;
}

/** Every rule of the base filter at one strictness, in file order (the first match wins). */
export function ownRules(level: number): Item[] {
  const L = Math.max(0, Math.min(STRICTNESS_COUNT - 1, Math.round(level) || 0));
  const out: Item[] = [];
  const show = (group: Group, rank: Rank, type: string, tier: string, ...conds: string[]) => out.push({ action: "Show", group, rank, type, tier, conds });
  const hide = (group: Group, type: string, tier: string, ...conds: string[]) => out.push({ action: "Hide", group, rank: "E", type, tier, conds });
  /** Shown up to a strictness, hidden above it. */
  const upTo = (max: number, group: Group, rank: Rank, type: string, tier: string, ...conds: string[]) => (L <= max ? show(group, rank, type, tier, ...conds) : hide(group, type, tier, ...conds));

  // ----- Gold
  out.push({ section: "Gold" });
  show("gold", "B", "gold", "pile4", 'BaseType == "Gold"', "StackSize >= 3000");
  show("gold", "C", "gold", "pile3", 'BaseType == "Gold"', "StackSize >= 1000");
  show("gold", "D", "gold", "pile2", 'BaseType == "Gold"', "StackSize >= 300");
  show("gold", "D", "gold", "early", 'BaseType == "Gold"', "StackSize >= 60", "AreaLevel < 30");
  upTo(4, "gold", "E", "gold", "pile1", 'BaseType == "Gold"');

  // ----- Quest items and trials
  out.push({ section: "Quest items and trials" });
  show("quest", "A", "quest", "items", 'Class == "Quest Items"');
  show("fragment", "B", "fragments->trial", "b", `BaseType == ${q(TRIALS)}`);

  // ----- Uniques
  out.push({ section: "Uniques" });
  show("unique", "S", "uniques", "chase", "Rarity Unique", `BaseType == ${q(CHASE_UNIQUE_BASES)}`);
  show("unique", "A", "uniques", "vaal", "Rarity Unique", "IsVaalUnique True");
  show("unique", "A", "uniques", "vaalmod", "Rarity Unique", "HasVaalUniqueMod True");
  show("unique", "A", "uniques", "twicecorrupted", "Rarity Unique", "TwiceCorrupted True");
  show("unique", "A", "uniques", "jewelry", "Rarity Unique", `Class == ${q([...JEWELRY_CLASSES, "Jewels"])}`);
  show("unique", "A", "uniques", "maps", "Rarity Unique", 'Class == "Tablet" "Waystones"');
  show("unique", "A", "uniques", "relics", "Rarity Unique", `BaseType == ${q(RELICS)}`);
  show("unique", "B", "uniques", "any", "Rarity Unique");

  // ----- Currency and everything that stacks
  out.push({ section: "Currency" });
  for (const f of FAMILIES.filter((x) => x.group === "currency")) out.push(...familyRules(f, L));
  show("currency", "C", "currency->expedition", "flux", 'BaseType "Thaumaturgic Flux"');

  out.push({ section: "Runes, soul cores and idols" });
  for (const f of FAMILIES.filter((x) => x.group === "socket")) out.push(...familyRules(f, L));
  out.push({ sub: "Legacy runes" });
  show("socket", "A", "sockets->legacy", "a", `BaseType "${LEGACY_PREFIX}"`);

  out.push({ section: "Fragments, keys and tablets" });
  for (const f of FAMILIES.filter((x) => x.group === "fragment")) out.push(...familyRules(f, L));
  show("fragment", "S", "fragments->pinnacle", "keys", 'Class == "Pinnacle Keys"');
  show("fragment", "A", "fragments->logbook", "any", 'Class == "Expedition Logbook"');
  show("fragment", "B", "fragments->tablet", "rare", 'Class == "Tablet"', "Rarity Rare");
  show("fragment", "B", "fragments->tablet", "any", 'Class == "Tablet"');
  show("fragment", "C", "relics", "any", `BaseType == ${q(RELICS)}`);

  // ----- Gems
  out.push({ section: "Gems" });
  for (const f of FAMILIES.filter((x) => x.group === "gem")) out.push(...familyRules(f, L));
  show("gem", "S", "gems->uncut", "skill20", 'BaseType "Uncut Skill Gem" "Uncut Spirit Gem"', "GemLevel >= 20");
  show("gem", "B", "gems->uncut", "skill19", 'BaseType "Uncut Skill Gem" "Uncut Spirit Gem"', "GemLevel >= 19");
  show("gem", "B", "gems->uncut", "support5", 'BaseType "Uncut Support Gem"', "GemLevel >= 5");
  show("gem", "C", "gems->uncut", "support4", 'BaseType "Uncut Support Gem"', "GemLevel >= 4");
  show("gem", "C", "gems->uncut", "spirit", 'BaseType "Uncut Spirit Gem"');
  show("gem", "C", "gems->uncut", "support", 'BaseType "Uncut Support Gem"', CAMPAIGN);
  upTo(3, "gem", "D", "gems->uncut", "supportmaps", 'BaseType "Uncut Support Gem"');
  show("gem", "C", "gems->uncut", "skill17", 'BaseType "Uncut Skill Gem"', "GemLevel >= 17");
  show("gem", "C", "gems->uncut", "skillcampaign", 'BaseType "Uncut Skill Gem"', CAMPAIGN);
  upTo(2, "gem", "D", "gems->uncut", "skillmaps", 'BaseType "Uncut Skill Gem"');
  show("gem", "A", "gems", "level20", 'Class == "Skill Gems" "Support Gems"', "GemLevel >= 20");
  show("gem", "A", "gems", "quality20", 'Class == "Skill Gems" "Support Gems"', "Quality >= 20");
  show("gem", "B", "gems", "corrupted", 'Class == "Skill Gems" "Support Gems"', "Corrupted True");
  show("gem", "B", "gems", "quality", 'Class == "Skill Gems" "Support Gems"', "Quality >= 10");
  upTo(4, "gem", "D", "gems", "any", 'Class == "Skill Gems" "Support Gems"');

  // ----- Waystones
  out.push({ section: "Waystones" });
  show("map", "A", "waystones", "t16", 'Class == "Waystones"', "WaystoneTier >= 16");
  show("map", "A", "waystones", "t15corrupted", 'Class == "Waystones"', "WaystoneTier >= 15", "Corrupted True");
  show("map", "B", "waystones", "t15", 'Class == "Waystones"', "WaystoneTier >= 15");
  show("map", "B", "waystones", "twicecorrupted", 'Class == "Waystones"', "TwiceCorrupted True");
  if (L >= 5) hide("map", "waystones", "low3", 'Class == "Waystones"', "WaystoneTier <= 12", "AreaLevel >= 79");
  if (L >= 3) hide("map", "waystones", "low2", 'Class == "Waystones"', "WaystoneTier <= 9", "AreaLevel >= 78");
  if (L >= 1) hide("map", "waystones", "low1", 'Class == "Waystones"', "WaystoneTier <= 5", "AreaLevel >= 75");
  show("map", "B", "waystones", "rare", 'Class == "Waystones"', "Rarity Rare", "WaystoneTier >= 11");
  show("map", "C", "waystones", "high", 'Class == "Waystones"', "WaystoneTier >= 11");
  show("map", "C", "waystones", "mid", 'Class == "Waystones"', "WaystoneTier >= 6");
  show("map", "D", "waystones", "any", 'Class == "Waystones"');

  // ----- Jewels
  out.push({ section: "Jewels" });
  show("jewel", "A", "jewels", "timelost", 'Class == "Jewels"', 'BaseType "Time-Lost"');
  show("jewel", "B", "jewels", "corrupted", 'Class == "Jewels"', "Corrupted True", "Rarity Magic Rare");
  show("jewel", "B", "jewels", "rare", 'Class == "Jewels"', "Rarity Rare");
  show("jewel", "C", "jewels", "magic", 'Class == "Jewels"', "Rarity Magic");
  show("jewel", "D", "jewels", "any", 'Class == "Jewels"');

  // ----- Flasks and charms
  out.push({ section: "Flasks and charms" });
  show("flask", "C", "flasks", "quality", 'Class == "Life Flasks" "Mana Flasks" "Charms"', "Quality >= 10");
  show("flask", "D", "flasks", "campaign", 'Class == "Life Flasks" "Mana Flasks"', CAMPAIGN);
  show("flask", "D", "flasks", "best", 'Class == "Life Flasks" "Mana Flasks"', 'BaseType "Ultimate"', "ItemLevel >= 80");
  upTo(1, "flask", "E", "flasks", "any", 'Class == "Life Flasks" "Mana Flasks"');
  show("flask", "D", "charms", "campaign", 'Class == "Charms"', CAMPAIGN);
  upTo(3, "flask", "D", "charms", "any", 'Class == "Charms"');

  // ----- Equipment worth a look at any strictness
  out.push({ section: "Equipment: always worth a look" });
  show("gear", "A", "gear->special", "mirrored", ALL_GEAR, "Mirrored True");
  show("gear", "B", "gear->special", "twicecorrupted", ALL_GEAR, "TwiceCorrupted True");
  show("gear", "B", "gear->special", "enchanted", ALL_GEAR, "AnyEnchantment True");
  show("gear", "A", "gear->rare", "tier5", ALL_GEAR, "Rarity Rare", "UnidentifiedItemTier >= 5");
  show("gear", "B", "gear->rare", "tier4", ALL_GEAR, "Rarity Rare", "UnidentifiedItemTier >= 4");
  show("gear", "B", "gear->sockets", "three", GEAR, "Sockets >= 3");
  show("craft", "B", "gear->quality", "q20", ALL_GEAR, "Rarity Normal Magic", "Quality >= 20");
  show("gear", "B", "gear->rare", "jewelry", JEWELRY, "Rarity Rare");
  upTo(4, "gear", "C", "gear->rare", "tier3", ALL_GEAR, "Rarity Rare", "UnidentifiedItemTier >= 3");

  // ----- Equipment in the campaign
  out.push({ section: "Equipment: campaign" });
  show("gear", "C", "leveling->rare", "any", ALL_GEAR, "Rarity Rare", CAMPAIGN);
  show("gear", "D", "leveling->jewelry", "magic", JEWELRY, "Rarity Normal Magic", CAMPAIGN);
  show("craft", "D", "leveling->salvage", "quality", GEAR, "Rarity Normal Magic", "Quality >= 1", CAMPAIGN);
  show("craft", "D", "leveling->salvage", "sockets", GEAR, "Rarity Normal Magic", "Sockets >= 1", CAMPAIGN);
  show("gear", "D", "leveling->magic", "early", GEAR, "Rarity Magic", `AreaLevel < ${L <= 1 ? 45 : L <= 3 ? 30 : 16}`);
  show("gear", "E", "leveling->normal", "first", GEAR, "Rarity Normal", `AreaLevel < ${L <= 1 ? 16 : 8}`);
  upTo(0, "gear", "E", "leveling->magic", "any", GEAR, "Rarity Magic", CAMPAIGN);
  hide("gear", "leveling->normal", "any", GEAR, "Rarity Normal Magic", CAMPAIGN);

  // ----- Equipment in maps
  out.push({ section: "Equipment: maps" });
  upTo(5, "gear", "C", "endgame->rare", "topbase", GEAR, "Rarity Rare", "ItemLevel >= 80", TOP_BASE);
  upTo(3, "gear", "C", "endgame->rare", "high", GEAR, "Rarity Rare", "ItemLevel >= 79");
  upTo(1, "gear", "D", "endgame->rare", "any", GEAR, "Rarity Rare");
  upTo(2, "craft", "D", "endgame->craft", "jewelry", JEWELRY, "Rarity Normal Magic", "ItemLevel >= 79");
  upTo(2, "craft", "D", "endgame->craft", "quality", GEAR, "Rarity Normal Magic", "Quality >= 10");
  upTo(1, "craft", "D", "endgame->craft", "sockets", GEAR, "Rarity Normal", "Sockets >= 2");
  upTo(3, "craft", "D", "endgame->craft", "topbase", GEAR, "Rarity Normal Magic", "ItemLevel >= 82", TOP_BASE);
  upTo(0, "craft", "E", "endgame->craft", "top", GEAR, "Rarity Normal Magic", "ItemLevel >= 82");
  hide("gear", "endgame->normalmagic", "any", ALL_GEAR, "Rarity Normal Magic");

  // ----- Equipment of a kind this filter has no name for yet (a new weapon type, for example):
  // anything two or more slots tall that has a rarity. Shown plainly, never with the alert below.
  out.push({ section: "Other gear" });
  show("gear", "B", "othergear", "special", "Height >= 2", "Mirrored True");
  show("gear", "C", "othergear", "rare", "Height >= 2", "Rarity Rare");
  upTo(2, "gear", "E", "othergear", "normalmagic", "Height >= 2", "Rarity Normal Magic");

  // ----- Everything else: new and unknown items always show, with an alert.
  out.push({ section: "New and unknown items" });
  show("unknown", "A", "unknown", "any");
  return out;
}

/** Neutral look lines: which parts of a look a rank uses. The look (template.ts) sets the values. */
function placeholder(r: Rule): string[] {
  const lines = ["SetTextColor 200 200 200 255", "SetBorderColor 200 200 200 255", "SetBackgroundColor 20 20 20 240", "SetFontSize 32"];
  if (r.action === "Hide") return lines;
  if (r.rank === "S" || r.rank === "A" || r.rank === "B") lines.push("MinimapIcon 0 White Circle", "PlayEffect White", "PlayAlertSound 2 300");
  else if (r.rank === "C") lines.push("MinimapIcon 1 White Circle", "PlayEffect White Temp");
  else if (r.rank === "D") lines.push("MinimapIcon 2 White Circle");
  return lines;
}

const BAR = "#==============================================================================";

/** The base filter as text, in the shape the recipe engine reads (parse.ts, layout.ts). */
export function ownBase(level: number): string {
  const out: string[] = [`# poe2filters.com base rules ${OWN_BASE_VERSION}`, ""];
  let sec = 0;
  let sub = 0;
  for (const it of ownRules(level)) {
    if ("section" in it) {
      sec++;
      sub = 0;
      out.push(BAR, `# [[${String(sec).padStart(2, "0")}00]] ${it.section}`, BAR, "");
      continue;
    }
    if ("sub" in it) {
      sub++;
      out.push("#------------------------------------", `#   [${String(sec).padStart(2, "0")}${String(sub).padStart(2, "0")}] ${it.sub}`, "#------------------------------------", "");
      continue;
    }
    out.push(`${it.action} # $type->${it.type} $tier->${it.tier} +rank:${it.action === "Hide" ? "F" : it.rank} +group:${it.group}`);
    for (const c of it.conds) out.push(`\t${c}`);
    for (const l of placeholder(it)) out.push(`\t${l}`);
    out.push("");
  }
  return out.join("\n");
}

/**
 * What a stored filter was last built on: the version of these rules
 * (for every poe2filters.com look). A change in either one queues a rebuild.
 */
export const buildStamp = (sha: string): string => `${sha.slice(0, 7)}.${OWN_BASE_VERSION}`;
