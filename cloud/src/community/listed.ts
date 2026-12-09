/**
 * Filters the site lists by itself on /filters, so players have plenty to start from:
 *   - every filter in NeverSink's PoE2 repository, unchanged ("From NeverSink"), one row per
 *     catalog entry, refreshed on each release (the text is the release copy in R2);
 *   - starter filters made by poe2filters.com ("Made by PoE2 Filters"): a recipe per class and
 *     purpose, built on NeverSink's filter and re-applied to every release like any editor filter.
 * syncListed is idempotent and cheap when nothing changed: run after each release and from the cron.
 */
import { getMeta, setMeta } from "../db/meta";
import { applyAscendancyRule, applyClassRule, applyDefenseRules, applyEndgameRules } from "../filter/presets";
import { SOUND_LIBRARY } from "../filter/sound-library";
import type { CustomRule, Recipe } from "../filter/recipe";
import type { RGBA } from "../filter/style";
import { filterVersion, type CatalogEntry } from "../github/catalog";
import { latestCatalog } from "../github/release";
import { ASC_FOCUS, CLASSES, CLASS_DEFENSES, CLASS_NAMES, CLASS_WEAPONS, DEFENSE_NAMES, ENDGAME_LEVEL, gameVersionAt, slugPart, STRICTNESS, STRICTNESS_NAMES } from "../shared/lists";
import { TEMPLATES, type LookOptions } from "../filter/template";
import { makeSlug, type PublishFields } from "../shared/manifest";
import { nowSec, type Deps, type Env } from "../types";
import { log } from "../util/log";

/** "a Titan" / "an Amazon". */
const an = (w: string): string => `${/^[aeiou]/i.test(w) ? "an" : "a"} ${w}`;

export const NEVERSINK_OWNER = "src_neversink";
export const SITE_OWNER = "src_poe2filters";

const list_ = (a: string[]) => `,${a.join(",")},`;
const idPart = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export const neverSinkId = (key: string) => `flt_ns${idPart(key)}`;

const STYLE_WORDS: Record<string, string> = { NORMAL: "", DARKMODE: "Dark Mode", CUSTOMSOUNDS: "Custom Sounds" };
const styleWord = (s: string) => STYLE_WORDS[s] ?? s.charAt(0) + s.slice(1).toLowerCase();
/** What each strictness is good for (NeverSink's own advice, in short). */
const PURPOSE_BY_LEVEL = [["leveling"], ["leveling", "mapping"], ["mapping"], ["mapping", "endgame"], ["endgame"], ["endgame", "farming"], ["endgame", "farming"]];

function neverSinkRow(e: CatalogEntry) {
  const strictness = STRICTNESS[e.level] ?? "strict";
  const style = styleWord(e.style);
  const description = `NeverSink's ${STRICTNESS_NAMES[strictness]} filter${style ? ` in the ${style} style` : ""}, exactly as NeverSink publishes it. Updated here automatically whenever NeverSink releases a new version.`;
  return { id: neverSinkId(e.key), name: e.default_name, description, strictness, purpose: PURPOSE_BY_LEVEL[e.level] ?? ["mapping"] };
}

// ---------------------------------------------------------------------------------------------
// The site's own filters ("Made by PoE2 Filters"). Every one is drawn with an original
// poe2filters.com look (filter/template.ts); the item tiers under it are NeverSink's, at the
// strictness named, re-applied on every NeverSink release. Every description says plainly what the
// filter changes; nothing is invented. Ids are stable: changing a recipe here rebuilds that filter.

export interface Starter {
  id: string;
  fields: Omit<PublishFields, "ascendancies" | "buildTags" | "gameVersion" | "changelog"> & { buildTags?: string[]; ascendancies?: string[] };
  recipe: Recipe;
}

const GOLD: RGBA = [232, 194, 122, 255];
const WHITE: RGBA = [255, 255, 255, 255];
const rule = (id: string, name: string, action: "Show" | "Hide", conds: string[], style: CustomRule["style"] = {}): CustomRule => ({ id, on: true, name, action, conds, style, cont: false });
const recipeWith = (level: number, look: LookOptions, edit: (r: Recipe) => void = () => {}): Recipe => {
  const r: Recipe = { v: 1, base: { level, style: "NORMAL" }, look };
  edit(r);
  return r;
};
const ARMOUR = ["Body Armours", "Helmets", "Gloves", "Boots"];
const JEWELLERY = ["Rings", "Amulets", "Belts"];
const q = (xs: string[]) => xs.map((x) => `"${x}"`).join(" ");
const lookName = (id: string) => TEMPLATES.find((t) => t.id === id)!.name;
const lookTag = (id: string) => slugPart(lookName(id)).replace(/-/g, " ");
const levelName = (level: number) => STRICTNESS_NAMES[STRICTNESS[level]];
/** Extra build tags per look, so lists can filter by kind of look. */
const lookTags = (id: string) => [lookTag(id), ...TEMPLATES.find((t) => t.id === id)!.tags.filter((t) => ["minimal", "quiet", "loud", "color-blind", "high-contrast", "monochrome", "large labels", "streaming", "light"].includes(t))];

/** The look each class and ascendancy filter is drawn with (just a matching mood). */
const CLASS_LOOK: Record<string, string> = { Warrior: "ember", Mercenary: "frost", Ranger: "verdant", Huntress: "bloodmoon", Monk: "arcane", Witch: "ember", Sorceress: "frost", Druid: "verdant", Duelist: "bloodmoon", Shadow: "ashen" };
const ASC_LOOK: Record<string, string> = {
  Titan: "verdant", Warbringer: "bloodmoon", "Smith of Kitava": "ember", Witchhunter: "frost", "Gemling Legionnaire": "arcane", Tactician: "ashen",
  Deadeye: "frost", Pathfinder: "verdant", Amazon: "verdant", Ritualist: "bloodmoon", Invoker: "frost", "Acolyte of Chayula": "arcane",
  Infernalist: "ember", "Blood Mage": "bloodmoon", Lich: "arcane", Stormweaver: "frost", Chronomancer: "arcane", "Disciple of Varashta": "ashen",
  Oracle: "arcane", Shaman: "verdant",
  Knight: "frost", "Master-at-Arms": "ember", Assassin: "ashen", Infiltrator: "arcane",
};

const EXCLUSIVE = ["starfall", "herald", "tide", "resonance"];
const defenseWords = (c: string) => (CLASS_DEFENSES[c] ?? []).map((d) => DEFENSE_NAMES[d]).join(" and ");
const focusWords = (a: string) => {
  const f = ASC_FOCUS[a];
  return f ? ` ${f.exact ? f.rarity : f.rarity === "Rare" ? "Rare" : `${f.rarity} and better`} ${f.classes.join(", ")} always show too, because ${f.why}.` : "";
};
/** A class's (and ascendancy's) endgame rules: its weapons, its armor's defenses and its ascendancy's items. */
function buildRules(r: Recipe, c: string, a?: string, hide = true): void {
  const weapons = CLASS_WEAPONS[c] ?? [];
  const defenses = CLASS_DEFENSES[c] ?? [];
  applyEndgameRules(r, weapons, hide);
  applyDefenseRules(r, defenses, false);
  applyAscendancyRule(r, a);
  r.prefs = { cls: c, endgame: weapons.join(","), ...(hide ? { endgameHide: true } : {}), ...(defenses.length ? { defense: defenses.join(",") } : {}), ...(a ? { asc: a } : {}) };
}

/** What each strictness level is for. */
const LEVEL_PURPOSE: string[][] = [["leveling"], ["leveling", "mapping"], ["leveling", "mapping"], ["mapping", "endgame"], ["endgame", "farming"], ["endgame", "bossing"], ["endgame", "farming"]];
const LEVEL_WORDS = [
  "shows almost everything: good for the first days of a league",
  "for the campaign: shows plenty, hides the junk",
  "for late campaign and early maps: a little stricter than Regular",
  "for maps: hides most normal and magic gear",
  "for late maps: only drops with real value show",
  "for juiced maps and bossing: only the very best shows",
  "for the very end: almost everything is hidden",
];

const FIRST_LOOKS = ["arcane", "frost", "verdant", "clear", "ashen", "bloodmoon"];

/**
 * What a new visitor sees first on /filters (the default order, with nothing picked): the
 * signature look at the strictnesses most players use, NeverSink's own Strict, an easy-to-read
 * and a big-label filter, then a campaign filter per class (the Duelist and Shadow join at 1.0).
 */
export function featuredIds(): string[] {
  return [
    "flt_p2femberstrict", "flt_p2femberregular", "flt_p2fstarfallstrict", "flt_p2fheraldstrict", "flt_p2ftidestrict", "flt_p2fresonancestrict",
    "flt_p2fembersemistrict", "flt_p2femberverystrict",
    neverSinkId("3-STRICT|NORMAL"), "flt_p2fclearstrict", "flt_p2flargelabels",
    ...CLASS_NAMES.map((c) => `flt_p2f${idPart(c)}campaign`),
  ];
}

export function starters(): Starter[] {
  const out: Starter[] = [];

  // 1. Every look at every common strictness.
  for (const t of TEMPLATES) {
    // The signature look at every strictness, the first looks at the five common ones, newer
    // looks at the three most players use (campaign, maps, late maps), app-style themes at Strict.
    const levels = t.id === "ember" ? [0, 1, 2, 3, 4, 5, 6] : t.family === "exclusive" || FIRST_LOOKS.includes(t.id) ? [1, 2, 3, 4, 5] : t.family === "apps" || t.family === "games" ? [3] : [1, 3, 4];
    for (const level of levels) {
      out.push({
        id: `flt_p2f${t.id}${idPart(STRICTNESS[level])}`,
        fields: {
          name: `${t.name} ${levelName(level)}`,
          description: `${t.tagline} ${levelName(level)} strictness, ${LEVEL_WORDS[level]}. Item tiers from NeverSink's filter at that strictness, kept up to date automatically.`,
          purpose: LEVEL_PURPOSE[level], classes: ["Any"], strictness: STRICTNESS[level], buildTags: lookTags(t.id),
        },
        recipe: recipeWith(level, { id: t.id }),
      });
    }
  }

  // 2. Every class: a campaign filter and a mapping filter.
  for (const c of CLASS_NAMES) {
    const weapons = CLASS_WEAPONS[c] ?? [];
    const look = CLASS_LOOK[c] ?? "ember";
    out.push({
      id: `flt_p2f${idPart(c)}campaign`,
      fields: {
        name: `${c} Campaign`,
        description: `Leveling a ${c}, in the ${lookName(look)} look at Regular strictness. Until area level ${ENDGAME_LEVEL}, normal and magic weapons a ${c} can't use (anything but ${weapons.join(", ")}) are hidden, so the ground stays readable.`,
        purpose: ["leveling"], classes: [c], strictness: "regular", buildTags: lookTags(look),
      },
      recipe: recipeWith(1, { id: look }, (r) => { applyClassRule(r, c); r.prefs = { cls: c }; }),
    });
    out.push({
      id: `flt_p2f${idPart(c)}maps`,
      fields: {
        name: `${c} Mapping`,
        description: `A ${c} in maps, in the ${lookName(look)} look at Strict strictness. From area level ${ENDGAME_LEVEL}, rare ${weapons.join(", ")} and rare ${defenseWords(c)} armor always show with a gold border, and normal and magic weapons a ${c} doesn't use are hidden.`,
        purpose: ["mapping", "endgame"], classes: [c], strictness: "strict", buildTags: lookTags(look),
      },
      recipe: recipeWith(3, { id: look }, (r) => { buildRules(r, c); }),
    });
  }

  // 3. Every ascendancy: an endgame filter and a mapping filter.
  let ascIndex = 0;
  for (const c of CLASS_NAMES) {
    const weapons = CLASS_WEAPONS[c] ?? [];
    for (const a of CLASSES[c]) {
      const look = ASC_LOOK[a] ?? CLASS_LOOK[c] ?? "ember";
      out.push({
        id: `flt_p2f${idPart(a)}endgame`,
        fields: {
          name: `${a} Endgame`,
          description: `For ${an(a)} (${c}) in the endgame, in the ${lookName(look)} look at Very Strict strictness. From area level ${ENDGAME_LEVEL}, rare ${weapons.join(", ")} and rare ${defenseWords(c)} armor always show with a gold border, and normal and magic weapons a ${c} doesn't use are hidden.${focusWords(a)}`,
          purpose: ["endgame", "farming"], classes: [c], ascendancies: [a], strictness: "very-strict", buildTags: lookTags(look),
        },
        recipe: recipeWith(4, { id: look }, (r) => { buildRules(r, c, a); }),
      });
      // The same build for maps, in an exclusive look.
      const xl = EXCLUSIVE[(ascIndex++) % EXCLUSIVE.length];
      out.push({
        id: `flt_p2f${idPart(a)}maps`,
        fields: {
          name: `${a} Mapping`,
          description: `For ${an(a)} (${c}) in maps, in the ${lookName(xl)} look at Strict strictness. From area level ${ENDGAME_LEVEL}, rare ${weapons.join(", ")} and rare ${defenseWords(c)} armor always show with a gold border.${focusWords(a)}`,
          purpose: ["mapping", "endgame"], classes: [c], ascendancies: [a], strictness: "strict", buildTags: lookTags(xl),
        },
        recipe: recipeWith(3, { id: xl }, (r) => { buildRules(r, c, a, false); }),
      });
    }
  }

  // 4. Ways of playing and looks for particular needs.
  const gear = [...new Set([...Object.values(CLASS_WEAPONS).flat(), ...ARMOUR])];
  out.push(
    {
      id: "flt_p2fssfjewellery",
      fields: {
        name: "Solo Self-Found",
        description: "For solo self-found play, in the Wildwood look at Semi-Strict strictness: every rare ring, amulet and belt shows with a gold border, so you can check them for upgrades.",
        purpose: ["ssf", "leveling", "mapping"], classes: ["Any"], strictness: "semi-strict", buildTags: lookTags("verdant"),
      },
      recipe: recipeWith(2, { id: "verdant" }, (r) => { r.rules = [rule("p2f-ssf-jewellery", "Show every rare ring, amulet and belt", "Show", ["Rarity == Rare", `Class == ${q(JEWELLERY)}`], { border: GOLD, size: 40 })]; }),
    },
    {
      id: "flt_p2fracing",
      fields: {
        name: "Campaign Racing",
        description: `For racing through the campaign, in the Ashen Minimal look at Semi-Strict strictness: until area level ${ENDGAME_LEVEL}, normal and magic weapons and armor are hidden, so only rares, uniques, currency and gems catch your eye.`,
        purpose: ["racing", "leveling"], classes: ["Any"], strictness: "semi-strict", buildTags: [...lookTags("ashen"), "racing"],
      },
      recipe: recipeWith(2, { id: "ashen" }, (r) => { r.rules = [rule("p2f-race-hide", "Racing: hide normal and magic weapons and armor", "Hide", [`AreaLevel < ${ENDGAME_LEVEL}`, "Rarity <= Magic", `Class == ${q(gear)}`])]; }),
    },
    {
      id: "flt_p2fcrafting",
      fields: {
        name: "Crafting Bases",
        description: "For crafters, in the Frostbound look at Semi-Strict strictness: every normal ring, amulet and belt shows with a white border at every area level, so you always have bases to craft on.",
        purpose: ["crafting", "mapping"], classes: ["Any"], strictness: "semi-strict", buildTags: lookTags("frost"),
      },
      recipe: recipeWith(2, { id: "frost" }, (r) => { r.rules = [rule("p2f-craft-bases", "Show every normal ring, amulet and belt", "Show", ["Rarity == Normal", `Class == ${q(JEWELLERY)}`], { border: WHITE, size: 38 })]; }),
    },
    {
      id: "flt_p2flargelabels",
      fields: {
        name: "Large Labels",
        description: "Big, easy-to-read labels for big or far-away screens: the Clear Sight look at Strict strictness, with every label at least size 36, keeping their order from small to large.",
        purpose: ["mapping", "endgame"], classes: ["Any"], strictness: "strict", buildTags: [...lookTags("clear"), "large labels"],
      },
      recipe: recipeWith(3, { id: "clear" }, (r) => { r.global = { sizeMin: 36 }; }),
    },
    {
      id: "flt_p2fdarkendgame",
      fields: {
        name: "Arcane Endgame, Bigger Labels",
        description: "The Arcane Night look at Very Strict strictness, with every label two sizes larger. For late maps, when only valuable drops should show.",
        purpose: ["endgame", "farming"], classes: ["Any"], strictness: "very-strict", buildTags: [...lookTags("arcane"), "large labels"],
      },
      recipe: recipeWith(4, { id: "arcane" }, (r) => { r.fontShift = 2; }),
    },
    {
      id: "flt_p2fbossing",
      fields: {
        name: "Bossing",
        description: "For boss fights: the Blood Moon look at Uber Strict strictness, with every shown label at the largest size and loud alerts, so the few drops worth picking up stand out in the chaos.",
        purpose: ["bossing", "endgame"], classes: ["Any"], strictness: "uber-strict", buildTags: [...lookTags("bloodmoon"), "loud"],
      },
      recipe: recipeWith(5, { id: "bloodmoon", sounds: "loud" }, (r) => { r.global = { maxSize: true }; }),
    },
    {
      id: "flt_p2fquietfarming",
      fields: {
        name: "Quiet Farming",
        description: "For long farming sessions: the Emberforge look at Very Strict strictness with quiet sounds. Only the very best drops make a sound, and softer than usual.",
        purpose: ["farming", "endgame"], classes: ["Any"], strictness: "very-strict", buildTags: [...lookTags("ember"), "quiet"],
      },
      recipe: recipeWith(4, { id: "ember", sounds: "quiet" }),
    },
    {
      id: "flt_p2fquietcampaign",
      fields: {
        name: "Quiet Campaign",
        description: "Leveling without the noise: the Frostbound look at Regular strictness with quiet sounds and minimal labels. Beams only for the best drops, soft backgrounds on everything else.",
        purpose: ["leveling"], classes: ["Any"], strictness: "regular", buildTags: [...lookTags("frost"), "quiet", "minimal"],
      },
      recipe: recipeWith(1, { id: "frost", sounds: "quiet", minimal: true }),
    },
    {
      id: "flt_p2floudmapping",
      fields: {
        name: "Loud Mapping",
        description: "Never miss a good drop: the Blood Moon look at Strict strictness with loud sounds on the top three ranks, at full volume.",
        purpose: ["mapping", "endgame"], classes: ["Any"], strictness: "strict", buildTags: [...lookTags("bloodmoon"), "loud"],
      },
      recipe: recipeWith(3, { id: "bloodmoon", sounds: "loud" }),
    },
    {
      id: "flt_p2fminimalmapping",
      fields: {
        name: "Minimal Mapping",
        description: "A calm screen in maps: the Arcane Night look at Strict strictness, made minimal. Beams only on the top two ranks, see-through backgrounds below.",
        purpose: ["mapping"], classes: ["Any"], strictness: "strict", buildTags: [...lookTags("arcane"), "minimal"],
      },
      recipe: recipeWith(3, { id: "arcane", minimal: true }),
    },
    {
      id: "flt_p2fcolourblindcampaign",
      fields: {
        name: "Color-Blind Campaign",
        description: "Leveling with a color-blind-safe palette: the Clear Sight look at Regular strictness. Every kind of drop has its own map icon shape, and sizes show how good it is.",
        purpose: ["leveling"], classes: ["Any"], strictness: "regular", buildTags: [...lookTags("clear"), "leveling"],
      },
      recipe: recipeWith(1, { id: "clear" }, (r) => { r.global = { sizeMin: 34 }; }),
    },
    {
      id: "flt_p2fcontrollertv",
      fields: {
        name: "Controller and TV",
        description: "For playing from the couch on a TV: the Clear Sight look at Semi-Strict strictness, made minimal, with every label at least size 38, so labels read from across the room and don't cover the fight.",
        purpose: ["leveling", "mapping"], classes: ["Any"], strictness: "semi-strict", buildTags: [...lookTags("clear"), "minimal", "large labels", "controller"],
      },
      recipe: recipeWith(2, { id: "clear", minimal: true }, (r) => { r.global = { sizeMin: 38 }; }),
    },
    {
      id: "flt_p2fstreamer",
      fields: {
        name: "Streamer Friendly",
        description: "Labels that read well on a compressed stream: the Emberforge look at Strict strictness, with labels at least size 34 and no see-through backgrounds.",
        purpose: ["mapping", "endgame"], classes: ["Any"], strictness: "strict", buildTags: [...lookTags("ember"), "streaming"],
      },
      recipe: recipeWith(3, { id: "ember" }, (r) => { r.global = { sizeMin: 34 }; }),
    },
  );
  // 5. A filter for each of our own sound packs, in the look it suits.
  const PACK_LOOK: Record<string, string> = { forge: "ember", glacier: "frost", starfall: "starfall", herald: "herald", tide: "tide", resonance: "resonance", crystal: "arcane", coin: "neon", drums: "bloodmoon", hush: "ashen" };
  for (const p of SOUND_LIBRARY) {
    const look = PACK_LOOK[p.id] ?? "ember";
    out.push({
      id: `flt_p2fsound${p.id}`,
      fields: {
        name: `${p.name} Sounds`,
        description: `Hear your drops in our own ${p.name} sound pack (${p.mood.toLowerCase()}): the ${lookName(look)} look at Strict strictness, with every alert played from where the item dropped. The sound files come with the desktop app or as a download; without them, and on consoles, the game's own alerts play.`,
        purpose: ["mapping", "endgame"], classes: ["Any"], strictness: "strict", buildTags: [...lookTags(look), "own sounds"],
      },
      recipe: recipeWith(3, { id: look, library: p.id }),
    });
  }
  // 6. Ways of hearing drops, built on the alert packs.
  out.push(
    {
      id: "flt_p2fcurrencyhunter",
      fields: { name: "Currency Hunter", description: "For currency farming: the Herald's Code look at Very Strict strictness with the Currency Hunter alerts. Currency rings out loud; everything else stays soft.", purpose: ["farming", "endgame"], classes: ["Any"], strictness: "very-strict", buildTags: [...lookTags("herald"), "currency"] },
      recipe: recipeWith(4, { id: "herald", pack: "currency" }),
    },
    {
      id: "flt_p2funiquehunter",
      fields: { name: "Unique Hunter", description: "For chasing uniques: the Starfall look at Strict strictness with the Unique Hunter alerts. Uniques get their own loud alert; everything else stays soft.", purpose: ["mapping", "endgame"], classes: ["Any"], strictness: "strict", buildTags: [...lookTags("starfall"), "uniques"] },
      recipe: recipeWith(3, { id: "starfall", pack: "uniques" }),
    },
    {
      id: "flt_p2fwaystonerunner",
      fields: { name: "Waystone Runner", description: "For keeping your maps going: the Rising Tide look at Strict strictness with the Waystone Runner alerts. Waystones and fragments get loud alerts of their own, and high-tier waystones grow a rank.", purpose: ["mapping", "endgame"], classes: ["Any"], strictness: "strict", buildTags: [...lookTags("tide"), "waystones"] },
      recipe: recipeWith(3, { id: "tide", pack: "mapper" }),
    },
    {
      id: "flt_p2fbossroom",
      fields: { name: "Boss Room", description: "For pinnacle bosses: the Herald's Code look at Uber Strict strictness with the Boss Room alerts. Only the top two ranks make a sound, both at full volume.", purpose: ["bossing", "endgame"], classes: ["Any"], strictness: "uber-strict", buildTags: [...lookTags("herald"), "loud"] },
      recipe: recipeWith(5, { id: "herald", pack: "bossroom" }),
    },
    {
      id: "flt_p2ffirstcharacter",
      fields: { name: "My First Character", description: "For your very first playthrough: the Rising Tide look at Soft strictness with the Campaign Guide alerts. Almost everything shows, valuable drops grow a rank in the campaign, and soft alerts teach you what matters.", purpose: ["leveling"], classes: ["Any"], strictness: STRICTNESS[0], buildTags: [...lookTags("tide"), "new players"] },
      recipe: recipeWith(0, { id: "tide", pack: "campaign" }),
    },
    {
      id: "flt_p2fnightowl",
      fields: { name: "Night Owl", description: "For late nights: the Resonance look at Strict strictness with our soft Hush sound pack and the Night Owl alerts at low volume.", purpose: ["mapping", "endgame"], classes: ["Any"], strictness: "strict", buildTags: [...lookTags("resonance"), "quiet", "own sounds"] },
      recipe: recipeWith(3, { id: "resonance", pack: "soft", library: "hush" }),
    },
    {
      id: "flt_p2fgamealerts",
      fields: { name: "Classic Alerts", description: "For players who want only the game's own alert sounds: the Emberforge look at Strict strictness with no sound files, alerts played at your character.", purpose: ["mapping", "endgame"], classes: ["Any"], strictness: "strict", buildTags: [...lookTags("ember"), "game alerts"] },
      recipe: recipeWith(3, { id: "ember", library: "none", positional: false }),
    },
  );
  // NeverSink is named on every filter that uses his item tiers.
  for (const s of out) {
    if (!/NeverSink/.test(s.fields.description)) s.fields.description += " Item tiers by NeverSink.";
  }
  return out;
}

/** Short non-cryptographic hash (FNV-1a), to notice that the starter list changed. */
function hashOf(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/** The starter list's hash, worked out once per isolate (syncListed runs on every cron). */
let startersHashMemo: string | null = null;
const startersHash = () => (startersHashMemo ??= hashOf(JSON.stringify(starters())));

/** Brings the listed filters in line with the latest NeverSink release. Returns how many rows changed. */
export async function syncListed(env: Env, deps: Deps, force = false): Promise<number> {
  const catalog = await latestCatalog(env);
  if (!catalog) return 0;
  // NeverSink's version: from the changelog when it's been read, else from a filter's header.
  let relVersion = (await env.DB.prepare("SELECT version FROM releases WHERE sha = ?").bind(catalog.sha).first<{ version: string | null }>().catch(() => null))?.version ?? null;
  if (!relVersion && catalog.entries[0]) {
    const head = await env.FILTERS.get(catalog.entries[0].r2_key, { range: { offset: 0, length: 4000 } });
    const v = head ? filterVersion(await head.text(), catalog.sha) : null;
    if (v && v !== catalog.sha.slice(0, 7)) relVersion = v;
  }
  const listed = await getMeta(env, "listed_sha");
  // The list of the site's own filters is part of the marker, so a code change re-syncs them.
  // The game version is in it too, so the tags switch to 1.0 at launch by themselves.
  const now = nowSec(deps);
  const GAME_VERSION = gameVersionAt(now * 1000);
  const done = `${catalog.sha}|${relVersion ?? ""}|${startersHash()}|${GAME_VERSION}`;
  if (!force && listed === done) return 0;
  const sha7 = catalog.sha.slice(0, 7);
  const version = relVersion || sha7;
  // The owners (also made by migration 0011; repeated so a wiped database still works).
  const stmts: D1PreparedStatement[] = [
    env.DB.prepare("INSERT OR IGNORE INTO users (account_uuid, account_name, auto_update, status, signin_expires_at, created_at) VALUES (?, 'NeverSink', 0, 'listed', 0, 0), (?, 'PoE2 Filters', 0, 'listed', 0, 0)")
      .bind(NEVERSINK_OWNER, SITE_OWNER),
  ];

  // NeverSink's own filters: upsert every catalog entry, retire the ones that are gone.
  const keep: string[] = [];
  for (const e of catalog.entries) {
    const r = neverSinkRow(e);
    keep.push(r.id);
    stmts.push(env.DB.prepare(
      `INSERT INTO filters (id, slug, kind, owner_uuid, name, description, purpose, classes, ascendancies, build_tags, strictness, game_version,
         base_key, base_version, version, content_hash, block_hashes, diff_json, source, text_key, status, created_at, updated_at)
       VALUES (?, ?, 'filter', ?, ?, ?, ?, ',Any,', ',,', ',neversink,', ?, ?, ?, ?, ?, ?, '[]', '[]', 'neversink', ?, 'live', ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, purpose = excluded.purpose, strictness = excluded.strictness,
         game_version = excluded.game_version, base_version = excluded.base_version, content_hash = excluded.content_hash, text_key = excluded.text_key, status = 'live',
         updated_at = CASE WHEN filters.version = excluded.version THEN filters.updated_at ELSE excluded.updated_at END, version = excluded.version`,
    ).bind(
      r.id, `neversink-${makeSlug({ classes: ["Any"], ascendancies: [], buildTags: [], purpose: r.purpose, strictness: r.strictness })}-${idPart(e.style)}`, NEVERSINK_OWNER,
      r.name, r.description, list_(r.purpose), r.strictness, GAME_VERSION, e.key, sha7, version, `blob:${e.blob}`, e.r2_key, now, now,
    ));
  }
  if (version !== sha7) stmts.push(env.DB.prepare("DELETE FROM filter_versions WHERE version = ? AND filter_id IN (SELECT id FROM filters WHERE source = 'neversink')").bind(sha7));
  for (const id of keep) {
    stmts.push(env.DB.prepare("INSERT OR IGNORE INTO filter_versions (filter_id, version, content_hash, changelog, base_version, created_at) VALUES (?, ?, '', ?, ?, ?)")
      .bind(id, version, "NeverSink's release, unchanged.", sha7, now));
  }
  stmts.push(env.DB.prepare(`UPDATE filters SET status = 'removed' WHERE source = 'neversink' AND status = 'live' AND id NOT IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(keep)));

  // The site's own filters: added as 'pending' and built by the usual rebase. When a recipe here
  // changes, the filter is rebuilt (base_version cleared); ones taken out of the list are retired.
  const list = starters();
  for (const s of list) {
    const f = s.fields;
    const recipe = JSON.stringify(s.recipe);
    stmts.push(env.DB.prepare(
      `INSERT INTO filters (id, slug, kind, owner_uuid, name, description, purpose, classes, ascendancies, build_tags, strictness, game_version,
         base_key, version, content_hash, block_hashes, diff_json, recipe_json, source, status, created_at, updated_at)
       VALUES (?, ?, 'filter', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '0.0.0', '', '[]', '[]', ?, 'poe2filters', 'pending', ?, ?)
       ON CONFLICT(id) DO UPDATE SET slug = excluded.slug, name = excluded.name, description = excluded.description, purpose = excluded.purpose,
         classes = excluded.classes, ascendancies = excluded.ascendancies, build_tags = excluded.build_tags, strictness = excluded.strictness,
         game_version = excluded.game_version, recipe_json = excluded.recipe_json,
         base_version = CASE WHEN filters.recipe_json IS excluded.recipe_json THEN filters.base_version ELSE NULL END,
         status = CASE WHEN filters.status = 'removed' THEN 'pending' ELSE filters.status END`,
    ).bind(
      s.id, `p2f-${slugPart(f.name)}`, SITE_OWNER, f.name, f.description, list_(f.purpose), list_(f.classes), list_(f.ascendancies ?? []),
      list_(f.buildTags ?? []), f.strictness, GAME_VERSION, recipe, now, now,
    ));
  }
  const ids = list.map((s) => s.id);
  stmts.push(env.DB.prepare(`UPDATE filters SET status = 'removed' WHERE source = 'poe2filters' AND status != 'removed' AND id NOT IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(ids)));
  const res = await env.DB.batch(stmts);
  const changed = res.reduce((n, r) => n + (r.meta?.changes ?? 0), 0);
  // New starters are built right away (queued: applying a recipe is real work).
  const pending = await env.DB.prepare("SELECT id FROM filters WHERE source = 'poe2filters' AND status != 'removed' AND (status = 'pending' OR base_version IS NULL)").all<{ id: string }>();
  for (let i = 0; i < pending.results.length; i += 100) {
    await env.SYNC_QUEUE.sendBatch(pending.results.slice(i, i + 100).map((r) => ({ body: { kind: "rebase" as const, filter_id: r.id } })));
  }
  await setMeta(env, "listed_sha", done);
  log("listed_synced", { sha: sha7, neversink: catalog.entries.length, pending: pending.results.length });
  return changed;
}
