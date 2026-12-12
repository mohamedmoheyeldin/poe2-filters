/**
 * poe2filters.com's own looks ("templates"). Every filter made on the site (editor filters, the
 * filters the site lists itself, community filters) is drawn with one of these unless the player
 * picks "the base's original look".
 *
 * What comes from where, honestly:
 *   - Which items exist, the rules that find them and the tier each item is in: the base filter
 *     (MIT license), re-read on every new version of the rules. Tiering data stays the base's.
 *   - How everything looks and sounds: ours. Every color, label size, beam, minimap icon and alert
 *     sound is replaced from the tables below, the rule tags are rewritten into our own vocabulary,
 *     and the file gets our own header, section layout, contents and credits (see finishFile).
 *
 * How a rule is restyled: each rule gets a *group* (currency, uniques, maps...) and a *rank*
 * (S best .. E least, F hidden) from the rule tags, and the template decides the look for that
 * pair. Properties are only replaced where the rule already sets them (so rules that add a border
 * on top of an earlier match, with Continue, keep working); beams, icons and sounds are added to
 * S and A ranks and trimmed from the lowest ranks by the template's own rules.
 *
 * Pure: no DOM, shared by the Worker, the editor and the website.
 */
import { MORE_LOOK_ROWS } from "./looks-more";
import { findLine, HOUSE_HEADER, keyword, type Block, type Node } from "./parse";
import { applyStyle, type RGBA, type Sound, type Style } from "./style";
import { libraryById, libraryFile, slotFor, SOUND_SLOTS, type SoundSlot } from "./sound-library";
import { ENDGAME_LEVEL } from "../shared/lists";

/** A look id older recipes and links may still carry (a filter that is no longer offered): read as the default look. */
export const RETIRED_LOOK = "neversink";
export const DEFAULT_TEMPLATE = "ember";

export type Group =
  | "currency" | "gold" | "unique" | "map" | "fragment" | "gem" | "socket" | "gear" | "jewel" | "craft" | "flask" | "quest" | "unknown" | "misc";
export type Rank = "S" | "A" | "B" | "C" | "D" | "E" | "F";
export const RANK_ORDER: Rank[] = ["S", "A", "B", "C", "D", "E", "F"];

/** Our own minimap icon shape per group: the shape says what dropped, the color how good it is. */
export const GROUP_SHAPE: Record<Group, string> = {
  currency: "Kite", gold: "Raindrop", unique: "UpsideDownHouse", map: "Triangle", fragment: "Moon", gem: "Pentagon",
  socket: "Pentagon", gear: "Hexagon", jewel: "Hexagon", craft: "Square", flask: "Raindrop", quest: "Star", unknown: "Star", misc: "Hexagon",
};

export const GROUP_NAMES: Record<Group, string> = {
  currency: "Currency", gold: "Gold", unique: "Uniques", map: "Waystones and maps", fragment: "Fragments, splinters and tablets", gem: "Gems",
  socket: "Runes and soul cores", gear: "Weapons and armor", jewel: "Jewels and jewelry", craft: "Crafting bases", flask: "Flasks and charms",
  quest: "Quest items", unknown: "Unknown items", misc: "Other",
};

interface GroupLook {
  /** Main color of the group. */
  hue: RGBA;
  /** Beam and icon color (the game's color names). */
  beam: string;
}

/** Sounds: the alert (1-16) and volume per rank, and which groups sound at rank B. */
export interface Sounds {
  S: [string, number];
  A: [string, number] | null;
  B: [string, number] | null;
  /** Group-specific A-rank (and B-rank) alerts, so currency and uniques can be told apart by ear. */
  byGroup?: Partial<Record<Group, string>>;
  /** Volume per kind of drop (0-300), in place of the rank's, so a pack can favor one kind. */
  vol?: Partial<Record<Group, number>>;
  /** Rank B sounds for every kind of drop, not only currency, uniques, maps and fragments. */
  wideB?: boolean;
}

/** The game's built-in alert sounds, for pickers. */
export const ALERT_SOUNDS = Array.from({ length: 16 }, (_, i) => ({ id: String(i + 1), name: `Game alert ${i + 1}` }));

/**
 * Sound packs: which of the game's built-in alerts each rank (and kind of drop) plays, at what
 * volume. They work with any look; "none" of them is the look's own sounds.
 */
export const SOUND_PACKS: { id: string; name: string; text: string; sounds: Sounds }[] = [
  { id: "onetone", name: "One Voice", text: "One alert for everything, louder for better drops. The easiest to learn.",
    sounds: { S: ["6", 300], A: ["6", 210], B: ["6", 130] } },
  { id: "twotone", name: "High and Low", text: "A big alert for the very best drops and one softer alert for the rest.",
    sounds: { S: ["16", 300], A: ["2", 220], B: ["2", 130] } },
  { id: "bykind", name: "Know It by Ear", text: "Currency, uniques, maps, fragments, gems and more each have their own alert, so you know what dropped before you look.",
    sounds: { S: ["16", 300], A: ["9", 240], B: ["11", 150], byGroup: { currency: "9", unique: "13", map: "7", fragment: "14", gem: "3", socket: "5", jewel: "8", craft: "10", flask: "12", quest: "4", unknown: "1", gear: "15", gold: "11" } } },
  { id: "soft", name: "Night Owl", text: "Gentle alerts at low volume, for long sessions or late nights.",
    sounds: { S: ["5", 170], A: ["3", 120], B: ["10", 80] } },
  { id: "stream", name: "On Air", text: "Clear but not too loud, so alerts never drown out your voice on stream. Nothing below rank A.",
    sounds: { S: ["16", 220], A: ["9", 170], B: null } },
  { id: "bigonly", name: "Jackpot Only", text: "Only the very best drops make a sound, at full volume.",
    sounds: { S: ["16", 300], A: null, B: null } },
  { id: "everything", name: "Hear It All", text: "Full-volume alerts down to rank B for every kind of drop.",
    sounds: { S: ["16", 300], A: ["12", 300], B: ["9", 260], wideB: true } },
  { id: "currency", name: "Currency Hunter", text: "Currency rings out loud and clear; everything else stays soft in the background.",
    sounds: { S: ["16", 300], A: ["2", 160], B: ["10", 90], byGroup: { currency: "9" }, vol: { currency: 300, gold: 220 } } },
  { id: "uniques", name: "Unique Hunter", text: "Uniques get their own loud alert; everything else stays soft.",
    sounds: { S: ["16", 300], A: ["2", 160], B: ["10", 90], byGroup: { unique: "13" }, vol: { unique: 300 } } },
  { id: "mapper", name: "Waystone Runner", text: "Waystones, fragments and tablets get loud alerts of their own, so your map sustain is never missed.",
    sounds: { S: ["16", 300], A: ["2", 180], B: ["10", 100], byGroup: { map: "7", fragment: "14" }, vol: { map: 300, fragment: 280 } } },
  { id: "bossroom", name: "Boss Room", text: "Only the top two ranks make a sound, both at full volume, so nothing is lost in a boss fight.",
    sounds: { S: ["16", 300], A: ["12", 300], B: null } },
  { id: "campaign", name: "Campaign Guide", text: "For leveling: soft alerts for every useful drop, gear and gems included, so new players learn what matters.",
    sounds: { S: ["16", 300], A: ["9", 230], B: ["11", 130], wideB: true, byGroup: { gem: "3", flask: "12", gear: "15", socket: "5" } } },
];
export const soundPackById = (id: string | undefined) => (id ? SOUND_PACKS.find((p) => p.id === id) : undefined);
/** Keys allowed in LookOptions.alerts: a rank or a kind of drop. */
export const ALERT_KEYS = ["S", "A", "B", "currency", "gold", "unique", "map", "fragment", "gem", "socket", "gear", "jewel", "craft", "flask", "quest", "unknown", "misc"] as const;

/**
 * How a look is built, beyond its colors, so looks differ in shape and not only in hue:
 *   frame  full: frames down to D · bold: bright frames on every rank · none: only S is framed · top: S and A framed
 *   fill   tinted: color-washed labels · solid: A labels are solid color too · glass: see-through labels · ink: plain labels, color in text and frame
 *   text   hue: text in the drop's color · plain: neutral text, the color lives in the label and frame
 *   beams  normal: S and A, short beams on B · top: S only · wide: S, A and B, short beams on C
 *   icons  kind: the shape says what dropped · rank: the shape says how good it is · dot: one circle for all (star for unknown)
 */
export interface Form {
  frame: "full" | "bold" | "none" | "top";
  fill: "tinted" | "solid" | "glass" | "ink";
  text: "hue" | "plain";
  beams: "normal" | "top" | "wide";
  icons: "kind" | "rank" | "dot";
  /** Flare: rank A and B beams are Temp, a burst of light as the item lands that then goes away; only S keeps a standing beam. */
  flare?: boolean;
  /** Ghost labels: ranks C to E nearly see-through, frameless, with dimmed text and no drop sound, so better drops stand out. */
  ghost?: boolean;
  /** A minimap mark only rank S drops ever get. */
  mark?: Mark;
  /** Color says how good a drop is (by rank, the same on label, beam and map icon); the icon's shape and the sound say what kind. */
  value?: boolean;
  /** Labels grow with the moment: one rank up in the campaign, for bigger stacks and for high waystones (extra rules). */
  grow?: boolean;
}
export const DEFAULT_FORM: Form = { frame: "full", fill: "tinted", text: "hue", beams: "normal", icons: "kind" };
/** A game color name and shape kept for one thing only (a look's mark for its best drops). */
export interface Mark { shape: string; color: string }
/** Plain words for a form, for pickers ("Bold frames · glassy labels"). */
export function formWords(f: Form): string[] {
  return [
    { full: "", bold: "Bold frames", none: "Frameless", top: "Frames on top drops" }[f.frame],
    { tinted: "", solid: "Solid color labels", glass: "Glassy labels", ink: "Plain dark labels" }[f.fill],
    f.text === "plain" ? "Neutral text" : "",
    { normal: "", top: "Beams on the best only", wide: "Lots of beams" }[f.beams],
    { kind: "", rank: "Map icons by value", dot: "Simple dot icons" }[f.icons],
    f.flare ? "Flaring beams" : "",
    f.ghost ? "Ghost labels for lesser drops" : "",
    f.mark ? "Own map mark for the best drops" : "",
    f.value ? "Color shows value" : "",
    f.grow ? "Labels grow with stacks and waystones" : "",
  ].filter(Boolean);
}
const RANK_SHAPE: Partial<Record<Rank, string>> = { S: "Star", A: "Diamond", B: "Pentagon", C: "Circle" };

export interface TemplateLook {
  id: string;
  name: string;
  /** One line for pickers. */
  tagline: string;
  /** Who it's for. */
  description: string;
  /** Label background base (dark). */
  ink: RGBA;
  /** Light text color. */
  paper: RGBA;
  /** Text on the brightest labels. */
  dark: RGBA;
  groups: Record<Group, GroupLook>;
  sounds: Sounds;
  /** Label size per rank, S..E (hidden rules stay small). */
  sizes: [number, number, number, number, number, number];
  /** Solid color fill on S labels (true) or a dark label with a thick colored frame (false). */
  solidTop: boolean;
  /** How strongly the group color tints backgrounds (0..1). */
  tint: number;
  /** Shown as small swatches in pickers. */
  swatch: string[];
  /** Kind of look, for filtering lists. */
  tags: string[];
  /** Where pickers list it (see FAMILIES). */
  family: Family;
  /** Credit for a palette the look's colors come from, written in the file's CREDITS. */
  credit?: string;
  /** How labels are built (DEFAULT_FORM when not set). */
  form?: Form;
  /** Our sound library pack (sound-library.ts) its alerts play when the player has it. Default: by family. */
  library?: string;
}

/** How pickers group the looks, in this order. */
export const FAMILIES = [
  { id: "signature", name: "Signature looks", text: "The poe2filters.com house looks." },
  { id: "exclusive", name: "Exclusive looks", text: "Looks you'll only find here, each built around something the game can do that other filters leave unused: flaring beams, ghost labels, color that shows value, labels that grow, our own sounds." },
  { id: "pro", name: "Pro: clean and simple", text: "Plain dark labels, neutral text and one accent color per kind of drop, in small, medium and large text. No decoration: beams, map icons and sounds only on the drops that matter." },
  { id: "accessible", name: "Easy to see", text: "Color-blind-safe palettes (red-green and blue-yellow), no-color Monochrome, high contrast and big text. Every kind of drop also has its own map icon shape." },
  { id: "quiet", name: "Calm and quiet", text: "Minimal labels, fewer beams and soft sounds, so only great drops interrupt you. Any look can also be made minimal or quiet in its options." },
  { id: "dark", name: "Dark and moody", text: "Deep, rich labels that glow against the ground." },
  { id: "bright", name: "Bright and regal", text: "Light, warm and golden labels that feel like treasure." },
  { id: "vivid", name: "Vivid and neon", text: "Saturated color for players who want drops to pop." },
  { id: "natural", name: "Earth and nature", text: "Woods, sand and harvest colors." },
  { id: "loud", name: "Loud and bold", text: "Big labels, beams and full-volume alerts." },
  { id: "apps", name: "Famous color themes", text: "Palettes from well-loved desktop and code-editor themes, most in light and dark. Each theme is credited on the Credits page." },
  { id: "games", name: "Game genre moods", text: "Color moods from game genres: arcade, handheld, terminal, gothic, sci-fi, pirate, steampunk, synthwave and more. Original palettes." },
  { id: "elements", name: "Elements and weather", text: "Fire, ice, storm, wind and water: looks drawn from the weather and the ground." },
  { id: "gems", name: "Gems and metals", text: "Cut stones and worked metal: ruby, jade, bronze, brass and more." },
  { id: "skies", name: "Seasons and skies", text: "Times of day, seasons and the night sky." },
  { id: "wilds", name: "Wild places", text: "Forests, reefs, deserts, caves and coasts." },
  { id: "myth", name: "Myth and legend", text: "Dragons, sirens, titans and other old stories, as color." },
  { id: "craft", name: "Art and craft", text: "Ink, glass, clay, thread and print: looks borrowed from the workshop." },
  { id: "realms", name: "Ancient realms", text: "Temples, keeps, markets and ships of the old world." },
] as const;
export type Family = (typeof FAMILIES)[number]["id"];

const g = (r: number, gg: number, b: number, beam: string): GroupLook => ({ hue: [r, gg, b, 255], beam });

// ---------------------------------------------------------------------------------------------
// More looks, from a short palette: any group not named gets a sensible color, and beam and
// icon colors are picked from the game's color names nearest to each group's color.

type RGB = [number, number, number];
interface Palette {
  id: string; name: string; family: Family; tagline: string; description: string;
  ink: RGB; paper: RGB; dark?: RGB;
  hues: Partial<Record<Group, RGB>> & { currency: RGB; unique: RGB; map: RGB };
  sounds: Sounds; sizes?: TemplateLook["sizes"]; solidTop?: boolean; tint?: number; tags: string[];
  /** Override a group's beam color name. */
  beams?: Partial<Record<Group, string>>;
  credit?: string;
  form?: Form;
  library?: string;
}

const DEFAULT_HUES: Record<Group, RGB> = {
  currency: [255, 160, 60], gold: [246, 214, 110], unique: [236, 110, 60], map: [240, 236, 226], fragment: [222, 120, 190],
  gem: [96, 214, 200], socket: [204, 176, 134], gear: [124, 172, 255], jewel: [190, 140, 255], craft: [206, 200, 190],
  flask: [140, 220, 130], quest: [140, 236, 160], unknown: [255, 50, 215], misc: [190, 186, 176],
};

/** The game's beam/icon color name nearest to a color. */
export function beamName([r, gg, b]: RGB): string {
  const max = Math.max(r, gg, b) / 255, min = Math.min(r, gg, b) / 255;
  const l = (max + min) / 2;
  if (max - min < 0.16) return l > 0.72 ? "White" : "Grey";
  const d = max - min;
  const R = r / 255, G = gg / 255, B = b / 255;
  let hue = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  hue = (hue * 60 + 360) % 360;
  if (hue < 14 || hue >= 340) return "Red";
  if (hue < 42) return l < 0.36 ? "Brown" : "Orange";
  if (hue < 70) return "Yellow";
  if (hue < 160) return "Green";
  if (hue < 200) return "Cyan";
  if (hue < 255) return "Blue";
  if (hue < 290) return "Purple";
  return "Pink";
}

const hex = (c: RGB) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");

function fromPalette(p: Palette): TemplateLook {
  const groups = {} as Record<Group, GroupLook>;
  for (const k of Object.keys(DEFAULT_HUES) as Group[]) {
    const c = p.hues[k] ?? DEFAULT_HUES[k];
    groups[k] = { hue: [...c, 255], beam: p.beams?.[k] ?? beamName(c) };
  }
  return {
    id: p.id, name: p.name, family: p.family, tagline: p.tagline, description: p.description,
    ink: [...p.ink, 255], paper: [...p.paper, 255], dark: [...(p.dark ?? p.ink), 255],
    groups, sounds: p.sounds, sizes: p.sizes ?? [45, 42, 39, 36, 33, 30], solidTop: p.solidTop ?? true, tint: p.tint ?? 0.3,
    swatch: [p.ink, p.hues.currency, p.hues.map, p.hues.unique].map(hex), tags: p.tags,
    ...(p.credit ? { credit: p.credit } : {}),
    ...(p.form ? { form: p.form } : {}),
    ...(p.library ? { library: p.library } : {}),
  };
}

const MORE_LOOKS: TemplateLook[] = ([
  // Dark and moody
  {
    id: "obsidian", name: "Obsidian Edge", family: "dark",
    tagline: "Jet-black glass with razor-white frames and electric cyan.",
    description: "Sharp and modern: black labels with crisp white frames, electric cyan for currency and hot coral for uniques. Nothing soft, nothing muddy.",
    ink: [6, 6, 8], paper: [250, 250, 255], dark: [0, 0, 0],
    hues: { currency: [60, 230, 255], unique: [255, 110, 90], map: [250, 250, 255], gem: [120, 255, 200], fragment: [255, 120, 220], gear: [140, 170, 255], gold: [255, 230, 120] },
    sounds: { S: ["6", 300], A: ["2", 240], B: ["15", 130], byGroup: { unique: "13", map: "12", fragment: "10" } },
    solidTop: false, tint: 0.1, tags: ["dark", "cool", "sharp"],
  },
  {
    id: "abyss", name: "Abyssal Tide", family: "dark",
    tagline: "Deep-sea navy with glowing aqua and coral, like light under water.",
    description: "Labels the color of deep water, lit by bioluminescent aqua for currency and warm coral for uniques. Rich but restful.",
    ink: [4, 18, 30], paper: [220, 250, 255],
    hues: { currency: [60, 240, 220], unique: [255, 128, 100], map: [170, 220, 255], gem: [120, 255, 170], fragment: [220, 130, 255], gear: [90, 160, 255], jewel: [170, 140, 255], gold: [250, 220, 130] },
    sounds: { S: ["5", 290], A: ["3", 220], B: ["10", 120], byGroup: { unique: "8", map: "12", fragment: "14" } },
    tint: 0.36, tags: ["dark", "cool"],
  },
  {
    id: "grave", name: "Gravelight", family: "dark",
    tagline: "Ghostly pale green on black, lit like a crypt.",
    description: "A necromancer's look: black labels, pale spectral green for currency and bone white for maps, with sickly gold uniques. Eerie and very readable.",
    ink: [8, 14, 10], paper: [226, 255, 230],
    hues: { currency: [150, 255, 170], unique: [230, 210, 90], map: [236, 240, 224], gem: [120, 230, 230], fragment: [200, 160, 255], gear: [150, 190, 220], jewel: [180, 255, 220], gold: [220, 230, 140], flask: [170, 220, 150] },
    sounds: { S: ["14", 300], A: ["4", 220], B: ["8", 120], byGroup: { unique: "11", map: "7", fragment: "3" } },
    tint: 0.22, tags: ["dark", "eerie"],
  },
  {
    id: "royal", name: "Royal Court", family: "dark",
    tagline: "Imperial purple and polished gold.",
    description: "Regal and rich: plum labels framed in gold, gold for currency, crimson for uniques. Feels like opening a treasury.",
    ink: [26, 8, 34], paper: [255, 240, 214], dark: [30, 10, 20],
    hues: { currency: [255, 200, 70], unique: [255, 90, 110], map: [240, 220, 255], gem: [110, 220, 210], fragment: [255, 150, 220], gear: [150, 160, 255], jewel: [210, 140, 255], gold: [255, 220, 100] },
    sounds: { S: ["16", 300], A: ["12", 230], B: ["9", 130], byGroup: { unique: "13", map: "5", fragment: "14" } },
    tint: 0.4, tags: ["dark", "warm", "regal"],
  },
  // Bright and regal
  {
    id: "solar", name: "Solar Crown", family: "bright",
    tagline: "Sunlit gold and ivory: every good drop shines.",
    description: "Bright and warm: solid gold and ivory top labels with dark text, honey-gold frames below. The brightest look here, for dark maps.",
    ink: [40, 28, 6], paper: [255, 246, 220], dark: [30, 18, 0],
    hues: { currency: [255, 206, 60], unique: [255, 140, 50], map: [255, 246, 220], gem: [130, 230, 200], fragment: [255, 160, 200], gear: [150, 190, 255], gold: [255, 230, 120] },
    sounds: { S: ["16", 300], A: ["9", 250], B: ["11", 140], byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 43, 40, 37, 34, 31], tint: 0.34, tags: ["bright", "warm"],
  },
  {
    id: "parchment", name: "Parchment", family: "bright",
    tagline: "Light labels with ink-dark text, like an old map.",
    description: "The only light look in this family: cream parchment labels with dark ink text, and solid color for the best drops. Stands out on dark, gloomy ground.",
    ink: [238, 226, 198], paper: [36, 24, 10], dark: [255, 250, 240],
    hues: { currency: [190, 96, 10], unique: [170, 40, 30], map: [50, 60, 110], gold: [160, 120, 10], gem: [20, 120, 110], fragment: [150, 40, 120], socket: [120, 90, 50], gear: [30, 80, 170], jewel: [110, 50, 170], craft: [96, 88, 78], flask: [40, 120, 40], quest: [30, 130, 60], unknown: [210, 0, 150], misc: [110, 100, 90] },
    beams: { map: "White", gold: "Yellow", craft: "Grey", misc: "Grey" },
    sounds: { S: ["16", 280], A: ["9", 220], B: ["11", 130], byGroup: { unique: "13", map: "7", fragment: "14" } },
    tint: 0.18, tags: ["light", "warm"],
  },
  {
    id: "petal", name: "Petalfall", family: "bright",
    tagline: "Soft blossom pink, cream and plum.",
    description: "Gentle and pretty: dusky plum labels with blossom pink, cream and soft gold. Calm colors that still make the best drops pop.",
    ink: [36, 14, 28], paper: [255, 236, 244],
    hues: { currency: [255, 150, 200], unique: [255, 170, 110], map: [255, 236, 244], gem: [150, 230, 220], fragment: [220, 160, 255], gear: [170, 180, 255], jewel: [230, 150, 255], gold: [255, 220, 150], flask: [180, 230, 170] },
    sounds: { S: ["15", 260], A: ["3", 200], B: ["10", 110], byGroup: { unique: "1", map: "5", fragment: "14" } },
    tint: 0.36, tags: ["soft", "warm"],
  },
  // Vivid and neon
  {
    id: "neon", name: "Neon Rift", family: "vivid",
    tagline: "Synthwave magenta and cyan on near-black.",
    description: "Loud color, clean shapes: hot magenta currency, cyan maps, sunset orange uniques on near-black. Every tier is a different neon.",
    ink: [12, 4, 22], paper: [255, 240, 255], dark: [16, 0, 24],
    hues: { currency: [255, 60, 200], unique: [255, 150, 40], map: [60, 230, 255], gem: [120, 255, 120], fragment: [180, 100, 255], gear: [80, 140, 255], jewel: [255, 110, 255], gold: [255, 236, 80] },
    sounds: { S: ["15", 300], A: ["12", 260], B: ["10", 150], byGroup: { unique: "8", map: "5", fragment: "3" } },
    tint: 0.42, tags: ["vivid", "dark"],
  },
  {
    id: "toxic", name: "Toxic Bloom", family: "vivid",
    tagline: "Acid green and venom purple.",
    description: "Poisonous and punchy: acid green for currency, venom purple for uniques, on dark swamp labels. Impossible to miss.",
    ink: [10, 16, 4], paper: [240, 255, 220], dark: [10, 20, 0],
    hues: { currency: [170, 255, 40], unique: [200, 100, 255], map: [230, 255, 200], gem: [60, 240, 200], fragment: [255, 90, 200], gear: [110, 170, 255], jewel: [230, 140, 255], gold: [250, 240, 80] },
    sounds: { S: ["14", 300], A: ["4", 250], B: ["8", 140], byGroup: { unique: "11", map: "2", fragment: "5" } },
    tint: 0.38, tags: ["vivid", "dark"],
  },
  {
    id: "storm", name: "Stormcall", family: "vivid",
    tagline: "Lightning yellow on thundercloud slate.",
    description: "Electric: slate-gray storm labels, lightning yellow for currency and electric blue for maps, with flashes of orange for uniques.",
    ink: [18, 22, 30], paper: [240, 244, 255], dark: [14, 16, 24],
    hues: { currency: [255, 236, 60], unique: [255, 140, 50], map: [120, 190, 255], gem: [100, 240, 240], fragment: [200, 140, 255], gear: [140, 170, 255], gold: [255, 220, 110] },
    sounds: { S: ["6", 300], A: ["12", 250], B: ["15", 140], byGroup: { unique: "13", map: "2", fragment: "10" } },
    tint: 0.3, tags: ["vivid", "cool"],
  },
  // Earth and nature
  {
    id: "dune", name: "Desert Saffron", family: "natural",
    tagline: "Sand, saffron and terracotta under a hot sun.",
    description: "Warm and dusty: sand-brown labels, saffron currency, terracotta uniques and sky-blue maps, like a caravan's market.",
    ink: [34, 22, 12], paper: [255, 240, 214], dark: [36, 20, 6],
    hues: { currency: [255, 180, 40], unique: [226, 100, 60], map: [140, 210, 240], gem: [90, 200, 180], fragment: [230, 130, 170], gear: [120, 170, 230], gold: [255, 214, 100], socket: [210, 160, 110] },
    sounds: { S: ["13", 300], A: ["9", 230], B: ["11", 130], byGroup: { unique: "1", map: "7", fragment: "14" } },
    tint: 0.34, solidTop: false, tags: ["warm", "natural"],
  },
  {
    id: "harvest", name: "Harvest Moon", family: "natural",
    tagline: "Amber, rust and olive: an autumn evening.",
    description: "Cozy autumn colors: dark bark labels, amber currency, rust-red uniques and olive maps. Warm without being loud.",
    ink: [24, 16, 8], paper: [255, 236, 206],
    hues: { currency: [255, 170, 60], unique: [214, 80, 40], map: [200, 210, 120], gem: [110, 200, 170], fragment: [210, 120, 150], gear: [130, 160, 210], gold: [240, 200, 90], flask: [170, 200, 100] },
    sounds: { S: ["13", 280], A: ["4", 210], B: ["8", 120], byGroup: { unique: "11", map: "2", fragment: "5" } },
    tint: 0.34, tags: ["warm", "natural", "calm"],
  },
  // Easy to see
  {
    id: "tritan", name: "Clear Sight Blue-Yellow", family: "accessible",
    tagline: "Safe for blue-yellow color blindness (tritanopia).",
    description: "High contrast without relying on blue against yellow or green: red, pink, teal and white carry the meaning, and every group has its own map icon shape.",
    ink: [0, 0, 0], paper: [255, 255, 255], dark: [0, 0, 0],
    hues: { currency: [255, 70, 70], gold: [255, 150, 150], unique: [255, 120, 200], map: [255, 255, 255], fragment: [200, 80, 160], gem: [0, 190, 190], socket: [0, 160, 170], gear: [0, 200, 200], jewel: [230, 110, 190], craft: [200, 200, 200], flask: [0, 170, 170], quest: [255, 255, 255], unknown: [255, 40, 40], misc: [190, 190, 190] },
    sounds: { S: ["16", 300], A: ["9", 260], B: ["11", 160], byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 44, 42, 39, 36, 34], tint: 0, tags: ["accessible", "high-contrast", "color-blind"],
  },
  {
    id: "mono", name: "Monochrome", family: "accessible",
    tagline: "No color at all: brightness, size and icon shape do the work.",
    description: "For full color blindness or anyone who wants a clean screen: only black, grays and white. Better drops are brighter and bigger, and every group has its own map icon shape.",
    ink: [0, 0, 0], paper: [255, 255, 255], dark: [0, 0, 0],
    hues: { currency: [255, 255, 255], gold: [214, 214, 214], unique: [236, 236, 236], map: [246, 246, 246], fragment: [224, 224, 224], gem: [220, 220, 220], socket: [200, 200, 200], gear: [210, 210, 210], jewel: [220, 220, 220], craft: [190, 190, 190], flask: [200, 200, 200], quest: [255, 255, 255], unknown: [255, 255, 255], misc: [180, 180, 180] },
    sounds: { S: ["16", 300], A: ["9", 250], B: ["11", 150], byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 43, 40, 37, 34, 31], tint: 0.1, tags: ["accessible", "high-contrast", "color-blind", "monochrome"],
  },
  {
    id: "bigprint", name: "Big Print", family: "accessible",
    tagline: "Every label large and bold, for low vision, TVs and 4K screens.",
    description: "Readability first: the smallest shown label is size 38, text is bright on solid black, and colors are strong and simple.",
    ink: [0, 0, 0], paper: [255, 255, 255], dark: [0, 0, 0],
    hues: { currency: [255, 210, 60], unique: [255, 140, 40], map: [255, 255, 255], gem: [80, 230, 230], fragment: [255, 120, 220], gear: [120, 180, 255], jewel: [200, 150, 255], gold: [255, 230, 120] },
    sounds: { S: ["16", 300], A: ["9", 260], B: ["11", 160], byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 45, 44, 42, 40, 38], tint: 0.15, tags: ["accessible", "high-contrast", "large labels"],
  },
  // Calm and quiet
  {
    id: "moonlit", name: "Moonlit Hush", family: "quiet",
    tagline: "Soft moon-blue labels and gentle chimes. Only the best drops make a sound.",
    description: "For long, relaxed sessions: soft night-blue labels, silver and pale gold accents, quiet chimes on the top ranks only and no temporary beams on lesser drops.",
    ink: [12, 16, 28], paper: [226, 232, 248],
    hues: { currency: [220, 220, 255], unique: [255, 196, 140], map: [200, 220, 255], gem: [160, 230, 230], fragment: [220, 180, 240], gear: [160, 180, 230], gold: [240, 220, 160] },
    sounds: { S: ["5", 200], A: ["3", 130], B: null },
    sizes: [44, 40, 37, 34, 31, 28], solidTop: false, tint: 0.18, tags: ["quiet", "minimal", "calm"],
  },
  // Loud and bold
  {
    id: "warhorn", name: "Warhorn", family: "loud",
    tagline: "Maximum alert: huge solid labels and full-volume horns on every good drop.",
    description: "For players who never want to miss anything: big solid-color labels on the top two ranks, beams on everything worth a look and full-volume alerts down to rank B.",
    ink: [20, 8, 0], paper: [255, 244, 230], dark: [20, 6, 0],
    hues: { currency: [255, 120, 0], unique: [255, 40, 40], map: [255, 244, 230], gem: [0, 230, 200], fragment: [255, 60, 200], gear: [60, 140, 255], jewel: [190, 90, 255], gold: [255, 220, 0] },
    sounds: { S: ["16", 300], A: ["12", 300], B: ["9", 260], byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 45, 43, 40, 36, 32], tint: 0.5, tags: ["loud", "dark", "max-volume"],
  },
  {
    id: "broadcast", name: "Broadcast", family: "loud",
    tagline: "Made for streams and videos: bold, solid labels that survive compression.",
    description: "Labels that stay readable on a compressed stream: strong solid colors, no see-through backgrounds, larger text and clear alerts your viewers will hear.",
    ink: [14, 14, 18], paper: [255, 255, 255], dark: [10, 10, 14],
    hues: { currency: [255, 170, 0], unique: [255, 80, 60], map: [255, 255, 255], gem: [0, 220, 220], fragment: [255, 90, 210], gear: [70, 150, 255], jewel: [180, 110, 255], gold: [255, 220, 40] },
    sounds: { S: ["16", 300], A: ["9", 280], B: ["11", 180], byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 44, 42, 40, 37, 34], tint: 0.4, tags: ["loud", "streaming", "high-contrast"],
  },
  {
    id: "whisper", name: "Whisper", family: "quiet",
    tagline: "Almost silent and nearly colorless: soft gray labels, one soft chime for the very best.",
    description: "The calmest look here: see-through gray labels with only a hint of color, no beams below the top ranks, and a single soft chime for S-rank drops (plus new kinds of items).",
    ink: [14, 14, 16], paper: [214, 214, 220],
    hues: { currency: [236, 214, 170], unique: [236, 180, 140], map: [220, 222, 230], gem: [180, 214, 214], fragment: [214, 186, 214], gear: [186, 196, 220], jewel: [200, 190, 226], gold: [222, 210, 170], flask: [190, 214, 190], quest: [196, 226, 196], unknown: [255, 120, 210], craft: [190, 190, 192], misc: [170, 170, 176], socket: [206, 196, 180] },
    sounds: { S: ["5", 150], A: null, B: null },
    sizes: [42, 38, 35, 32, 30, 27], solidTop: false, tint: 0.06, tags: ["quiet", "minimal", "calm"],
  },
  {
    id: "clearcalm", name: "Clear Calm", family: "quiet",
    tagline: "Color-blind-safe and quiet: Clear Sight's palette, made minimal.",
    description: "For color-blind players who also want a calm screen: Clear Sight's color-blind-safe colors, every kind of drop with its own map icon shape, see-through labels below the top ranks and soft alerts.",
    ink: [0, 0, 0], paper: [240, 240, 240], dark: [0, 0, 0],
    hues: { currency: [240, 228, 66], gold: [240, 228, 66], unique: [230, 159, 0], map: [255, 255, 255], fragment: [204, 121, 167], gem: [86, 180, 233], socket: [86, 180, 233], gear: [0, 114, 178], jewel: [204, 121, 167], craft: [200, 200, 200], flask: [0, 158, 115], quest: [0, 158, 115], unknown: [213, 94, 0], misc: [190, 190, 190] },
    sounds: { S: ["16", 200], A: ["9", 140], B: null, byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 42, 39, 36, 33, 31], tint: 0, tags: ["quiet", "minimal", "accessible", "color-blind"],
  },
  // Famous color themes: light and dark pairs, inspired by apps and code themes players know.
  {
    id: "studiodark", name: "Studio Glass Dark", family: "apps",
    tagline: "Clean desktop grays with bright system-style accents.",
    description: "Crisp, rounded-desktop feel: neutral grays with vivid blue, orange and green accents, like a modern desktop OS.",
    ink: [30, 30, 30], paper: [245, 245, 247],
    hues: { currency: [255, 159, 10], unique: [255, 69, 58], map: [229, 229, 234], gem: [100, 210, 255], fragment: [255, 55, 95], gear: [10, 132, 255], jewel: [191, 90, 242], flask: [50, 215, 75], quest: [48, 209, 88], gold: [255, 214, 10], unknown: [255, 45, 146], craft: [174, 174, 178], misc: [152, 152, 157], socket: [172, 142, 104] },
    sounds: { S: ["16", 300], A: ["9", 240], B: ["11", 140], byGroup: { unique: "13", map: "7", fragment: "14" } },
    tint: 0.3, tags: ["app", "dark"],
  },
  {
    id: "studiolight", name: "Studio Glass Light", family: "apps",
    tagline: "Clean desktop grays with bright system-style accents.",
    description: "Crisp, rounded-desktop feel: neutral grays with vivid blue, orange and green accents, like a modern desktop OS.",
    ink: [245, 245, 247], paper: [29, 29, 31],
    hues: { currency: [201, 52, 0], unique: [215, 0, 21], map: [58, 58, 60], gem: [0, 113, 164], fragment: [211, 15, 69], gear: [0, 64, 221], jewel: [137, 68, 171], flask: [36, 138, 61], quest: [27, 122, 53], gold: [160, 90, 0], unknown: [194, 0, 111], craft: [110, 110, 115], misc: [110, 110, 115], socket: [127, 101, 69] },
    sounds: { S: ["6", 290], A: ["2", 230], B: ["15", 130], byGroup: { unique: "13", map: "12", fragment: "10" } },
    tint: 0.2, tags: ["app", "light"],
  },
  {
    id: "panedark", name: "Pane Dark", family: "apps",
    tagline: "Flat, airy panels with a cool blue accent.",
    description: "Flat panels and soft shadows with one cool blue accent, like a modern windowed desktop.",
    ink: [32, 32, 32], paper: [255, 255, 255],
    hues: { currency: [76, 194, 255], unique: [255, 154, 60], map: [232, 232, 232], gem: [108, 203, 95], fragment: [227, 0, 140], gear: [96, 205, 255], jewel: [180, 160, 255], flask: [108, 203, 95], quest: [159, 216, 159], gold: [252, 225, 0], unknown: [255, 79, 154], craft: [197, 197, 197], misc: [160, 160, 160], socket: [200, 163, 122] },
    sounds: { S: ["6", 290], A: ["2", 230], B: ["15", 130], byGroup: { unique: "13", map: "12", fragment: "10" } },
    tint: 0.3, tags: ["app", "dark"],
  },
  {
    id: "panelight", name: "Pane Light", family: "apps",
    tagline: "Flat, airy panels with a cool blue accent.",
    description: "Flat panels and soft shadows with one cool blue accent, like a modern windowed desktop.",
    ink: [243, 243, 243], paper: [26, 26, 26],
    hues: { currency: [0, 95, 184], unique: [194, 84, 0], map: [64, 64, 64], gem: [15, 123, 15], fragment: [180, 0, 158], gear: [0, 103, 192], jewel: [107, 57, 197], flask: [16, 124, 16], quest: [11, 106, 11], gold: [138, 101, 0], unknown: [195, 0, 82], craft: [92, 92, 92], misc: [97, 97, 97], socket: [122, 90, 58] },
    sounds: { S: ["15", 280], A: ["12", 220], B: ["10", 120], byGroup: { unique: "8", map: "5", fragment: "3" } },
    tint: 0.2, tags: ["app", "light"],
  },
  {
    id: "forgeddark", name: "Forged Dark", family: "apps",
    tagline: "The poe2filters.com website's own bronze and gold.",
    description: "The look of the poe2filters.com website: dark bronze panels and gilded gold, carried into the game.",
    ink: [22, 18, 13], paper: [250, 243, 228],
    hues: { currency: [218, 183, 115], unique: [224, 123, 69], map: [243, 228, 196], gem: [127, 200, 184], fragment: [213, 138, 168], gear: [143, 176, 224], jewel: [180, 154, 216], flask: [156, 200, 136], quest: [168, 219, 160], gold: [232, 207, 154], unknown: [255, 90, 200], craft: [196, 184, 166], misc: [168, 154, 134], socket: [181, 139, 70] },
    sounds: { S: ["15", 280], A: ["12", 220], B: ["10", 120], byGroup: { unique: "8", map: "5", fragment: "3" } },
    tint: 0.3, tags: ["app", "dark"],
  },
  {
    id: "forgedlight", name: "Forged Light", family: "apps",
    tagline: "The poe2filters.com website's own bronze and gold.",
    description: "The look of the poe2filters.com website: dark bronze panels and gilded gold, carried into the game.",
    ink: [250, 243, 228], paper: [40, 29, 16],
    hues: { currency: [122, 89, 43], unique: [163, 63, 18], map: [64, 47, 25], gem: [31, 107, 92], fragment: [140, 47, 90], gear: [42, 79, 138], jewel: [90, 61, 138], flask: [63, 107, 42], quest: [47, 95, 40], gold: [122, 90, 16], unknown: [176, 0, 122], craft: [107, 90, 68], misc: [107, 94, 78], socket: [92, 67, 34] },
    sounds: { S: ["5", 260], A: ["3", 200], B: ["10", 110], byGroup: { unique: "1", map: "12", fragment: "14" } },
    tint: 0.2, tags: ["app", "light"],
  },
  {
    id: "claydark", name: "Clay Dark", family: "apps",
    tagline: "Warm terracotta on soft cream or charcoal.",
    description: "Calm and warm: terracotta and clay accents on soft cream (light) or warm charcoal (dark), easy on the eyes.",
    ink: [38, 38, 36], paper: [245, 244, 238],
    hues: { currency: [224, 138, 100], unique: [255, 159, 107], map: [232, 230, 220], gem: [143, 197, 181], fragment: [213, 143, 176], gear: [154, 180, 216], jewel: [184, 163, 214], flask: [167, 197, 143], quest: [181, 212, 160], gold: [226, 194, 122], unknown: [255, 111, 181], craft: [184, 179, 167], misc: [156, 151, 140], socket: [201, 162, 126] },
    sounds: { S: ["5", 260], A: ["3", 200], B: ["10", 110], byGroup: { unique: "1", map: "12", fragment: "14" } },
    tint: 0.3, tags: ["app", "dark"],
  },
  {
    id: "claylight", name: "Clay Light", family: "apps",
    tagline: "Warm terracotta on soft cream or charcoal.",
    description: "Calm and warm: terracotta and clay accents on soft cream (light) or warm charcoal (dark), easy on the eyes.",
    ink: [245, 244, 238], paper: [31, 30, 29],
    hues: { currency: [193, 95, 60], unique: [166, 66, 31], map: [61, 61, 58], gem: [47, 107, 94], fragment: [143, 58, 98], gear: [58, 90, 140], jewel: [106, 74, 156], flask: [74, 107, 50], quest: [61, 101, 48], gold: [138, 100, 32], unknown: [184, 34, 110], craft: [107, 104, 96], misc: [110, 107, 99], socket: [122, 82, 54] },
    sounds: { S: ["13", 300], A: ["4", 230], B: ["8", 130], byGroup: { unique: "11", map: "2", fragment: "5" } },
    tint: 0.2, tags: ["app", "light"],
  },
  {
    id: "repodark", name: "Repo Dark", family: "apps",
    tagline: "Code-host blues and greens on deep navy or white.",
    description: "Inspired by code-hosting dark and light themes: deep navy or crisp white, blue links, green success, orange warnings.",
    ink: [13, 17, 23], paper: [230, 237, 243],
    hues: { currency: [240, 136, 62], unique: [255, 123, 114], map: [201, 209, 217], gem: [86, 212, 221], fragment: [247, 120, 186], gear: [88, 166, 255], jewel: [188, 140, 255], flask: [63, 185, 80], quest: [126, 231, 135], gold: [210, 153, 34], unknown: [255, 79, 216], craft: [139, 148, 158], misc: [139, 148, 158], socket: [209, 162, 106] },
    sounds: { S: ["13", 300], A: ["4", 230], B: ["8", 130], byGroup: { unique: "11", map: "2", fragment: "5" } },
    tint: 0.3, tags: ["app", "dark"],
  },
  {
    id: "repolight", name: "Repo Light", family: "apps",
    tagline: "Code-host blues and greens on deep navy or white.",
    description: "Inspired by code-hosting dark and light themes: deep navy or crisp white, blue links, green success, orange warnings.",
    ink: [255, 255, 255], paper: [31, 35, 40],
    hues: { currency: [188, 76, 0], unique: [207, 34, 46], map: [66, 74, 83], gem: [27, 124, 131], fragment: [191, 57, 137], gear: [9, 105, 218], jewel: [130, 80, 223], flask: [26, 127, 55], quest: [17, 99, 41], gold: [154, 103, 0], unknown: [191, 0, 138], craft: [89, 99, 110], misc: [110, 119, 129], socket: [125, 78, 0] },
    sounds: { S: ["16", 300], A: ["9", 240], B: ["11", 140], byGroup: { unique: "13", map: "7", fragment: "14" } },
    tint: 0.2, tags: ["app", "light"],
  },
  {
    id: "vampiredark", credit: "Colors from the Dracula theme (draculatheme.com, MIT license).", name: "Vampire Dark", family: "apps",
    tagline: "Purple, pink and cyan on midnight.",
    description: "Midnight purple-gray with pink, purple, cyan and green, or its warm light counterpart.",
    ink: [40, 42, 54], paper: [248, 248, 242],
    hues: { currency: [255, 184, 108], unique: [255, 85, 85], map: [248, 248, 242], gem: [139, 233, 253], fragment: [255, 121, 198], gear: [139, 233, 253], jewel: [189, 147, 249], flask: [80, 250, 123], quest: [80, 250, 123], gold: [241, 250, 140], unknown: [255, 121, 198], craft: [156, 160, 184], misc: [98, 114, 164], socket: [214, 164, 108] },
    sounds: { S: ["16", 300], A: ["9", 240], B: ["11", 140], byGroup: { unique: "13", map: "7", fragment: "14" } },
    tint: 0.3, tags: ["app", "dark"],
  },
  {
    id: "vampirelight", credit: "Colors from the Dracula theme (draculatheme.com, MIT license).", name: "Vampire Light", family: "apps",
    tagline: "Purple, pink and cyan on midnight.",
    description: "Midnight purple-gray with pink, purple, cyan and green, or its warm light counterpart.",
    ink: [255, 251, 235], paper: [31, 31, 31],
    hues: { currency: [163, 77, 20], unique: [203, 58, 42], map: [42, 42, 42], gem: [3, 106, 150], fragment: [163, 20, 77], gear: [3, 106, 150], jewel: [100, 74, 201], flask: [20, 113, 10], quest: [20, 113, 10], gold: [132, 110, 21], unknown: [163, 20, 77], craft: [99, 93, 151], misc: [99, 93, 151], socket: [122, 74, 20] },
    sounds: { S: ["6", 290], A: ["2", 230], B: ["15", 130], byGroup: { unique: "13", map: "12", fragment: "10" } },
    tint: 0.2, tags: ["app", "light"],
  },
  {
    id: "metrodark", credit: "Colors from the Tokyo Night theme by enkia (MIT license).", name: "Neon Metro Dark", family: "apps",
    tagline: "City-night blues and violets.",
    description: "Night-city navy with soft blue, violet and amber, or its pale day version.",
    ink: [26, 27, 38], paper: [192, 202, 245],
    hues: { currency: [255, 158, 100], unique: [247, 118, 142], map: [192, 202, 245], gem: [125, 207, 255], fragment: [187, 154, 247], gear: [122, 162, 247], jewel: [187, 154, 247], flask: [158, 206, 106], quest: [115, 218, 202], gold: [224, 175, 104], unknown: [255, 0, 124], craft: [169, 177, 214], misc: [86, 95, 137], socket: [208, 160, 112] },
    sounds: { S: ["6", 290], A: ["2", 230], B: ["15", 130], byGroup: { unique: "13", map: "12", fragment: "10" } },
    tint: 0.3, tags: ["app", "dark"],
  },
  {
    id: "metrolight", credit: "Colors from the Tokyo Night theme by enkia (MIT license).", name: "Neon Metro Light", family: "apps",
    tagline: "City-night blues and violets.",
    description: "Night-city navy with soft blue, violet and amber, or its pale day version.",
    ink: [225, 226, 231], paper: [55, 96, 191],
    hues: { currency: [177, 92, 0], unique: [245, 42, 101], map: [55, 96, 191], gem: [0, 113, 151], fragment: [152, 84, 241], gear: [46, 125, 233], jewel: [152, 84, 241], flask: [88, 117, 57], quest: [56, 112, 104], gold: [140, 108, 62], unknown: [210, 0, 101], craft: [97, 114, 176], misc: [97, 114, 176], socket: [143, 94, 21] },
    sounds: { S: ["15", 280], A: ["12", 220], B: ["10", 120], byGroup: { unique: "8", map: "5", fragment: "3" } },
    tint: 0.2, tags: ["app", "light"],
  },
  {
    id: "wingmandark", name: "Wingman Dark", family: "apps",
    tagline: "AI-assistant violet and blue gradients.",
    description: "Inspired by AI coding-assistant themes: deep violet panels with electric purple, blue and pink accents.",
    ink: [22, 18, 31], paper: [240, 234, 255],
    hues: { currency: [194, 151, 255], unique: [255, 138, 101], map: [230, 224, 245], gem: [92, 200, 255], fragment: [240, 110, 197], gear: [110, 155, 255], jewel: [163, 113, 247], flask: [94, 212, 160], quest: [126, 224, 176], gold: [245, 199, 106], unknown: [255, 79, 216], craft: [176, 168, 196], misc: [139, 130, 160], socket: [201, 162, 126] },
    sounds: { S: ["15", 280], A: ["12", 220], B: ["10", 120], byGroup: { unique: "8", map: "5", fragment: "3" } },
    tint: 0.3, tags: ["app", "dark"],
  },
  {
    id: "wingmanlight", name: "Wingman Light", family: "apps",
    tagline: "AI-assistant violet and blue gradients.",
    description: "Inspired by AI coding-assistant themes: deep violet panels with electric purple, blue and pink accents.",
    ink: [246, 243, 255], paper: [28, 21, 48],
    hues: { currency: [110, 64, 201], unique: [194, 65, 12], map: [45, 37, 64], gem: [9, 105, 218], fragment: [191, 57, 137], gear: [47, 95, 208], jewel: [130, 80, 223], flask: [26, 127, 90], quest: [26, 112, 80], gold: [138, 97, 0], unknown: [176, 0, 138], craft: [94, 86, 112], misc: [94, 86, 112], socket: [122, 82, 54] },
    sounds: { S: ["5", 260], A: ["3", 200], B: ["10", 110], byGroup: { unique: "1", map: "12", fragment: "14" } },
    tint: 0.2, tags: ["app", "light"],
  },
  {
    id: "dialoguedark", name: "Dialogue Dark", family: "apps",
    tagline: "Quiet monochrome with one green accent.",
    description: "Inspired by chat-assistant apps: calm monochrome grays with a single teal-green accent for the best drops.",
    ink: [33, 33, 33], paper: [236, 236, 236],
    hues: { currency: [25, 195, 125], unique: [240, 163, 94], map: [236, 236, 236], gem: [127, 211, 192], fragment: [208, 160, 200], gear: [160, 184, 216], jewel: [192, 176, 224], flask: [143, 209, 143], quest: [168, 224, 168], gold: [232, 208, 128], unknown: [255, 90, 180], craft: [180, 180, 180], misc: [142, 142, 142], socket: [192, 160, 128] },
    sounds: { S: ["5", 260], A: ["3", 200], B: ["10", 110], byGroup: { unique: "1", map: "12", fragment: "14" } },
    tint: 0.3, tags: ["app", "dark"],
  },
  {
    id: "dialoguelight", name: "Dialogue Light", family: "apps",
    tagline: "Quiet monochrome with one green accent.",
    description: "Inspired by chat-assistant apps: calm monochrome grays with a single teal-green accent for the best drops.",
    ink: [255, 255, 255], paper: [13, 13, 13],
    hues: { currency: [10, 122, 85], unique: [180, 83, 9], map: [47, 47, 47], gem: [15, 118, 110], fragment: [157, 47, 122], gear: [43, 90, 160], jewel: [91, 63, 160], flask: [47, 122, 47], quest: [37, 107, 37], gold: [122, 95, 0], unknown: [184, 0, 107], craft: [93, 93, 93], misc: [107, 107, 107], socket: [110, 80, 48] },
    sounds: { S: ["13", 300], A: ["4", 230], B: ["8", 130], byGroup: { unique: "11", map: "2", fragment: "5" } },
    tint: 0.2, tags: ["app", "light"],
  },
  {
    id: "blueprintdark", name: "Blueprint Dark", family: "apps",
    tagline: "Design-system blues: dimmed slate or bright paper.",
    description: "Inspired by open design systems: dimmed slate or bright paper, with precise blue, green, amber and red signals.",
    ink: [34, 39, 46], paper: [173, 186, 199],
    hues: { currency: [224, 130, 61], unique: [244, 112, 103], map: [205, 217, 229], gem: [57, 197, 207], fragment: [226, 117, 173], gear: [83, 155, 245], jewel: [176, 131, 240], flask: [87, 171, 90], quest: [107, 196, 109], gold: [198, 144, 38], unknown: [252, 141, 199], craft: [144, 157, 171], misc: [118, 131, 144], socket: [194, 154, 92] },
    sounds: { S: ["13", 300], A: ["4", 230], B: ["8", 130], byGroup: { unique: "11", map: "2", fragment: "5" } },
    tint: 0.3, tags: ["app", "dark"],
  },
  {
    id: "blueprintlight", name: "Blueprint Light", family: "apps",
    tagline: "Design-system blues: dimmed slate or bright paper.",
    description: "Inspired by open design systems: dimmed slate or bright paper, with precise blue, green, amber and red signals.",
    ink: [246, 248, 250], paper: [36, 41, 47],
    hues: { currency: [188, 76, 0], unique: [164, 14, 38], map: [50, 56, 63], gem: [27, 124, 131], fragment: [153, 40, 110], gear: [5, 80, 174], jewel: [102, 57, 186], flask: [17, 99, 41], quest: [4, 79, 30], gold: [125, 78, 0], unknown: [191, 57, 137], craft: [87, 96, 106], misc: [110, 119, 129], socket: [111, 74, 29] },
    sounds: { S: ["16", 300], A: ["9", 240], B: ["11", 140], byGroup: { unique: "13", map: "7", fragment: "14" } },
    tint: 0.2, tags: ["app", "light"],
  },
  {
    id: "canvasdark", name: "Blank Canvas Dark", family: "apps",
    tagline: "Modern UI-kit grays with a bold violet brand.",
    description: "Inspired by modern UI kits: cool grays, a bold violet brand color, and clear success, warning and error colors.",
    ink: [16, 24, 40], paper: [249, 250, 251],
    hues: { currency: [158, 119, 237], unique: [249, 112, 102], map: [234, 236, 240], gem: [54, 191, 250], fragment: [238, 70, 188], gear: [46, 144, 250], jewel: [182, 146, 246], flask: [50, 213, 131], quest: [71, 205, 137], gold: [253, 176, 34], unknown: [255, 79, 216], craft: [152, 162, 179], misc: [102, 112, 133], socket: [208, 160, 112] },
    sounds: { S: ["16", 300], A: ["9", 240], B: ["11", 140], byGroup: { unique: "13", map: "7", fragment: "14" } },
    tint: 0.3, tags: ["app", "dark"],
  },
  {
    id: "canvaslight", name: "Blank Canvas Light", family: "apps",
    tagline: "Modern UI-kit grays with a bold violet brand.",
    description: "Inspired by modern UI kits: cool grays, a bold violet brand color, and clear success, warning and error colors.",
    ink: [249, 250, 251], paper: [16, 24, 40],
    hues: { currency: [105, 65, 198], unique: [180, 35, 24], map: [52, 64, 84], gem: [2, 106, 162], fragment: [193, 21, 116], gear: [23, 92, 211], jewel: [83, 56, 158], flask: [2, 122, 72], quest: [5, 96, 58], gold: [147, 55, 13], unknown: [193, 21, 116], craft: [71, 84, 103], misc: [71, 84, 103], socket: [122, 74, 20] },
    sounds: { S: ["6", 290], A: ["2", 230], B: ["15", 130], byGroup: { unique: "13", map: "12", fragment: "10" } },
    tint: 0.2, tags: ["app", "light"],
  },
  {
    id: "sunfadedark", credit: "Colors from the Solarized palette by Ethan Schoonover (MIT license).", name: "Sunfade Dark", family: "apps",
    tagline: "Teal-blue or warm cream with precise accents.",
    description: "Deep teal-blue or warm cream with its eight precise accents.",
    ink: [0, 43, 54], paper: [253, 246, 227],
    hues: { currency: [181, 137, 0], unique: [203, 75, 22], map: [238, 232, 213], gem: [42, 161, 152], fragment: [211, 54, 130], gear: [38, 139, 210], jewel: [108, 113, 196], flask: [133, 153, 0], quest: [133, 153, 0], gold: [181, 137, 0], unknown: [211, 54, 130], craft: [147, 161, 161], misc: [131, 148, 150], socket: [181, 137, 0] },
    sounds: { S: ["6", 290], A: ["2", 230], B: ["15", 130], byGroup: { unique: "13", map: "12", fragment: "10" } },
    tint: 0.3, tags: ["app", "dark"],
  },
  {
    id: "sunfadelight", credit: "Colors from the Solarized palette by Ethan Schoonover (MIT license).", name: "Sunfade Light", family: "apps",
    tagline: "Teal-blue or warm cream with precise accents.",
    description: "Deep teal-blue or warm cream with its eight precise accents.",
    ink: [253, 246, 227], paper: [0, 43, 54],
    hues: { currency: [138, 101, 0], unique: [177, 58, 12], map: [7, 54, 66], gem: [29, 122, 114], fragment: [176, 42, 108], gear: [31, 111, 168], jewel: [85, 90, 168], flask: [95, 110, 0], quest: [95, 110, 0], gold: [138, 101, 0], unknown: [176, 42, 108], craft: [88, 110, 117], misc: [88, 110, 117], socket: [122, 90, 0] },
    sounds: { S: ["15", 280], A: ["12", 220], B: ["10", 120], byGroup: { unique: "8", map: "5", fragment: "3" } },
    tint: 0.2, tags: ["app", "light"],
  },
  {
    id: "polardark", credit: "Colors from the Nord palette by Arctic Ice Studio (MIT license).", name: "Polar Dark", family: "apps",
    tagline: "Arctic frost blues and soft aurora colors.",
    description: "Arctic slate or snow white with frost blues and gentle aurora accents.",
    ink: [46, 52, 64], paper: [236, 239, 244],
    hues: { currency: [235, 203, 139], unique: [208, 135, 112], map: [229, 233, 240], gem: [143, 188, 187], fragment: [180, 142, 173], gear: [129, 161, 193], jewel: [180, 142, 173], flask: [163, 190, 140], quest: [163, 190, 140], gold: [235, 203, 139], unknown: [255, 111, 181], craft: [216, 222, 233], misc: [76, 86, 106], socket: [192, 160, 128] },
    sounds: { S: ["15", 280], A: ["12", 220], B: ["10", 120], byGroup: { unique: "8", map: "5", fragment: "3" } },
    tint: 0.3, tags: ["app", "dark"],
  },
  {
    id: "polarlight", credit: "Colors from the Nord palette by Arctic Ice Studio (MIT license).", name: "Polar Light", family: "apps",
    tagline: "Arctic frost blues and soft aurora colors.",
    description: "Arctic slate or snow white with frost blues and gentle aurora accents.",
    ink: [236, 239, 244], paper: [46, 52, 64],
    hues: { currency: [138, 106, 26], unique: [161, 80, 46], map: [59, 66, 82], gem: [62, 122, 120], fragment: [122, 79, 114], gear: [63, 95, 136], jewel: [122, 79, 114], flask: [78, 107, 58], quest: [78, 107, 58], gold: [138, 106, 26], unknown: [168, 48, 110], craft: [76, 86, 106], misc: [76, 86, 106], socket: [110, 80, 48] },
    sounds: { S: ["5", 260], A: ["3", 200], B: ["10", 110], byGroup: { unique: "1", map: "12", fragment: "14" } },
    tint: 0.2, tags: ["app", "light"],
  },
  {
    id: "campfiredark", credit: "Colors from the Gruvbox palette by Pavel Pertsev (MIT license).", name: "Campfire Dark", family: "apps",
    tagline: "Retro warm browns, oranges and greens.",
    description: "Retro warm browns with orange, yellow, aqua and green, dark or light.",
    ink: [40, 40, 40], paper: [235, 219, 178],
    hues: { currency: [250, 189, 47], unique: [254, 128, 25], map: [235, 219, 178], gem: [142, 192, 124], fragment: [211, 134, 155], gear: [131, 165, 152], jewel: [211, 134, 155], flask: [184, 187, 38], quest: [184, 187, 38], gold: [250, 189, 47], unknown: [251, 73, 52], craft: [168, 153, 132], misc: [146, 131, 116], socket: [215, 153, 33] },
    sounds: { S: ["5", 260], A: ["3", 200], B: ["10", 110], byGroup: { unique: "1", map: "12", fragment: "14" } },
    tint: 0.3, tags: ["app", "dark"],
  },
  {
    id: "campfirelight", credit: "Colors from the Gruvbox palette by Pavel Pertsev (MIT license).", name: "Campfire Light", family: "apps",
    tagline: "Retro warm browns, oranges and greens.",
    description: "Retro warm browns with orange, yellow, aqua and green, dark or light.",
    ink: [251, 241, 199], paper: [60, 56, 54],
    hues: { currency: [181, 118, 20], unique: [175, 58, 3], map: [60, 56, 54], gem: [66, 123, 88], fragment: [143, 63, 113], gear: [7, 102, 120], jewel: [143, 63, 113], flask: [121, 116, 14], quest: [121, 116, 14], gold: [181, 118, 20], unknown: [157, 0, 6], craft: [124, 111, 100], misc: [124, 111, 100], socket: [138, 90, 0] },
    sounds: { S: ["13", 300], A: ["4", 230], B: ["8", 130], byGroup: { unique: "11", map: "2", fragment: "5" } },
    tint: 0.2, tags: ["app", "light"],
  },
] satisfies Palette[]).map(fromPalette);

// ---------------------------------------------------------------------------------------------
// More famous editor themes, and color moods from game genres (our own names and palettes; no
// game's names or art). Each has its own form (see Form), sizes and sounds, not only colors.

const SZ = {
  even: [45, 42, 39, 36, 33, 30], steep: [45, 40, 35, 31, 28, 26], big: [45, 45, 44, 42, 40, 38],
  compact: [41, 38, 36, 34, 32, 30], tall: [45, 44, 42, 40, 37, 34], gentle: [44, 41, 38, 35, 32, 29],
} satisfies Record<string, TemplateLook["sizes"]>;
const F = (spec: string): Form => {
  const [frame, fill, text, beams, icons] = spec.split(" ");
  return { frame, fill, text, beams, icons } as Form;
};

const THEME_LOOKS: TemplateLook[] = ([
  {
    id: "cocoadark", credit: "Colors from the Catppuccin palette (MIT license).", name: "Cocoa Dark", family: "apps",
    tagline: "Soft pastel peach, mauve and teal on deep cocoa.",
    description: "Soothing pastels on a warm dark base, with glassy, frameless labels.",
    ink: [30, 30, 46], paper: [205, 214, 244],
    hues: { currency: [250, 179, 135], unique: [243, 139, 168], map: [205, 214, 244], gem: [148, 226, 213], fragment: [245, 194, 231], gear: [137, 180, 250], jewel: [203, 166, 247], flask: [166, 227, 161], quest: [166, 227, 161], gold: [249, 226, 175], unknown: [255, 90, 200], craft: [186, 194, 222], misc: [147, 153, 178], socket: [242, 205, 205] },
    sounds: { S: ["3", 250], A: ["10", 190], B: ["12", 110], byGroup: { unique: "7", map: "1", fragment: "8" } },
    sizes: SZ.gentle, tint: 0.34, form: F("none glass hue normal dot"), tags: ["app", "dark", "soft"],
  },
  {
    id: "cocoalight", credit: "Colors from the Catppuccin palette (MIT license).", name: "Cocoa Light", family: "apps",
    tagline: "Pastel peach, mauve and teal on milky latte.",
    description: "The same soft pastels, deepened for a bright, milky background.",
    ink: [239, 241, 245], paper: [76, 79, 105],
    hues: { currency: [254, 100, 11], unique: [210, 15, 57], map: [76, 79, 105], gem: [23, 146, 153], fragment: [234, 118, 203], gear: [30, 102, 245], jewel: [136, 57, 239], flask: [64, 160, 43], quest: [64, 160, 43], gold: [223, 142, 29], unknown: [210, 15, 140], craft: [92, 95, 119], misc: [108, 111, 133], socket: [221, 120, 120] },
    sounds: { S: ["8", 240], A: ["12", 180], B: ["3", 100], byGroup: { unique: "1", map: "10", fragment: "7" } },
    sizes: SZ.gentle, tint: 0.2, form: F("none tinted hue normal dot"), tags: ["app", "light", "soft"],
  },
  {
    id: "atomicdark", credit: "Colors from the Atom One Dark theme (MIT license).", name: "Atomic Dark", family: "apps",
    tagline: "The classic code editor's muted red, gold, green and blue on slate.",
    description: "Calm, muted syntax colors on slate, with plain labels and colored frames like code highlighting.",
    ink: [40, 44, 52], paper: [171, 178, 191],
    hues: { currency: [229, 192, 123], unique: [224, 108, 117], map: [220, 223, 228], gem: [86, 182, 194], fragment: [198, 120, 221], gear: [97, 175, 239], jewel: [198, 120, 221], flask: [152, 195, 121], quest: [152, 195, 121], gold: [229, 192, 123], unknown: [255, 80, 200], craft: [171, 178, 191], misc: [92, 99, 112], socket: [209, 154, 102] },
    sounds: { S: ["9", 270], A: ["4", 200], B: ["11", 120], byGroup: { unique: "13", map: "6", fragment: "2" } },
    sizes: SZ.compact, tint: 0.3, form: F("bold ink hue normal kind"), tags: ["app", "dark"],
  },
  {
    id: "atomiclight", credit: "Colors from the Atom One Light theme (MIT license).", name: "Atomic Light", family: "apps",
    tagline: "The classic code editor's red, gold, green and blue on near-white.",
    description: "Crisp syntax colors on near-white, with plain labels and colored frames.",
    ink: [250, 250, 250], paper: [56, 58, 66],
    hues: { currency: [152, 104, 1], unique: [228, 86, 73], map: [56, 58, 66], gem: [1, 132, 188], fragment: [166, 38, 164], gear: [64, 120, 242], jewel: [166, 38, 164], flask: [80, 161, 79], quest: [80, 161, 79], gold: [193, 132, 1], unknown: [202, 18, 150], craft: [105, 108, 119], misc: [105, 108, 119], socket: [152, 104, 1] },
    sounds: { S: ["4", 260], A: ["9", 190], B: ["6", 110], byGroup: { unique: "2", map: "13", fragment: "11" } },
    sizes: SZ.compact, tint: 0.2, form: F("bold ink hue normal kind"), tags: ["app", "light"],
  },
  {
    id: "rosewooddark", credit: "Colors from the Rosé Pine palette (MIT license).", name: "Rosewood Dark", family: "apps",
    tagline: "Gold, rose and soft iris on a dusky night.",
    description: "Low-contrast, romantic colors with gold for currency, love-red for uniques and foam blue for maps. Frames only on the top drops.",
    ink: [25, 23, 36], paper: [224, 222, 244],
    hues: { currency: [246, 193, 119], unique: [235, 111, 146], map: [156, 207, 216], gem: [156, 207, 216], fragment: [235, 188, 186], gear: [49, 116, 143], jewel: [196, 167, 231], flask: [156, 207, 216], quest: [196, 167, 231], gold: [246, 193, 119], unknown: [255, 80, 180], craft: [144, 140, 170], misc: [110, 106, 134], socket: [235, 188, 186] },
    sounds: { S: ["5", 240], A: ["8", 170], B: null, byGroup: { unique: "14", map: "3", fragment: "10" } },
    sizes: SZ.gentle, tint: 0.36, form: F("top tinted plain top kind"), tags: ["app", "dark", "soft", "calm"],
  },
  {
    id: "rosewoodlight", credit: "Colors from the Rosé Pine palette (MIT license).", name: "Rosewood Dawn", family: "apps",
    tagline: "Gold, rose and pine on warm dawn paper.",
    description: "Warm paper labels with deep gold, rose and pine. Frames only on the top drops.",
    ink: [250, 244, 237], paper: [87, 82, 121],
    hues: { currency: [234, 157, 52], unique: [180, 99, 122], map: [87, 82, 121], gem: [86, 148, 159], fragment: [215, 130, 126], gear: [40, 105, 131], jewel: [144, 122, 169], flask: [86, 148, 159], quest: [144, 122, 169], gold: [234, 157, 52], unknown: [200, 30, 130], craft: [121, 117, 147], misc: [121, 117, 147], socket: [215, 130, 126] },
    sounds: { S: ["10", 230], A: ["5", 160], B: null, byGroup: { unique: "3", map: "14", fragment: "8" } },
    sizes: SZ.gentle, tint: 0.2, form: F("top tinted plain top kind"), tags: ["app", "light", "soft", "calm"],
  },
  {
    id: "evergreendark", credit: "Colors from the Everforest palette (MIT license).", name: "Evergreen Dark", family: "apps",
    tagline: "Forest greens, moss and warm earth on dark pine.",
    description: "A comfortable green-tinted theme with warm earth accents. Solid color labels and map icons by value.",
    ink: [45, 53, 59], paper: [211, 198, 170],
    hues: { currency: [219, 188, 127], unique: [230, 126, 128], map: [211, 198, 170], gem: [131, 192, 146], fragment: [214, 153, 182], gear: [127, 187, 179], jewel: [214, 153, 182], flask: [167, 192, 128], quest: [167, 192, 128], gold: [219, 188, 127], unknown: [255, 90, 190], craft: [157, 169, 160], misc: [133, 146, 137], socket: [230, 152, 117] },
    sounds: { S: ["13", 260], A: ["14", 200], B: ["5", 110], byGroup: { unique: "6", map: "9", fragment: "4" } },
    sizes: SZ.even, tint: 0.3, form: F("full solid hue normal rank"), tags: ["app", "dark", "natural"],
  },
  {
    id: "evergreenlight", credit: "Colors from the Everforest palette (MIT license).", name: "Evergreen Light", family: "apps",
    tagline: "Forest greens and warm earth on parchment.",
    description: "Green and earth tones on soft parchment. Solid color labels and map icons by value.",
    ink: [253, 246, 227], paper: [92, 106, 114],
    hues: { currency: [223, 160, 0], unique: [248, 85, 82], map: [92, 106, 114], gem: [53, 167, 124], fragment: [223, 105, 186], gear: [58, 148, 197], jewel: [223, 105, 186], flask: [141, 161, 1], quest: [141, 161, 1], gold: [223, 160, 0], unknown: [210, 30, 150], craft: [130, 145, 129], misc: [130, 145, 129], socket: [245, 125, 38] },
    sounds: { S: ["14", 250], A: ["13", 190], B: ["5", 100], byGroup: { unique: "9", map: "6", fragment: "2" } },
    sizes: SZ.even, tint: 0.2, form: F("full solid hue normal rank"), tags: ["app", "light", "natural"],
  },
  {
    id: "greatwave", credit: "Colors from the Kanagawa palette (MIT license).", name: "Great Wave", family: "apps",
    tagline: "Ink-wash blues, carp yellow and autumn red, like an old woodblock print.",
    description: "After Hokusai's woodblock prints: faded ink and paper, wave blues, carp yellow and samurai red. Frameless, with plain text.",
    ink: [31, 31, 40], paper: [220, 215, 186],
    hues: { currency: [230, 195, 132], unique: [232, 36, 36], map: [220, 215, 186], gem: [122, 168, 159], fragment: [210, 126, 153], gear: [126, 156, 216], jewel: [149, 127, 184], flask: [152, 187, 108], quest: [152, 187, 108], gold: [230, 195, 132], unknown: [255, 60, 170], craft: [200, 192, 147], misc: [114, 113, 105], socket: [255, 160, 102] },
    sounds: { S: ["7", 270], A: ["1", 200], B: ["12", 110], byGroup: { unique: "16", map: "15", fragment: "9" } },
    sizes: SZ.tall, tint: 0.28, form: F("none tinted plain normal kind"), tags: ["app", "dark"],
  },
  {
    id: "midnightowl", credit: "Colors from the Night Owl theme by Sarah Drasner (MIT license).", name: "Midnight Owl", family: "apps",
    tagline: "Deep navy with lavender, teal and warm gold, made for night owls.",
    description: "A deep navy theme tuned for late nights, with teal, lavender and warm gold. Lots of beams so nothing slips by in the dark.",
    ink: [1, 22, 39], paper: [214, 222, 235],
    hues: { currency: [236, 196, 141], unique: [247, 140, 108], map: [214, 222, 235], gem: [127, 219, 202], fragment: [199, 146, 234], gear: [130, 170, 255], jewel: [199, 146, 234], flask: [173, 219, 103], quest: [173, 219, 103], gold: [236, 196, 141], unknown: [255, 83, 200], craft: [167, 180, 200], misc: [99, 119, 119], socket: [239, 83, 80] },
    sounds: { S: ["2", 280], A: ["7", 210], B: ["15", 130], byGroup: { unique: "11", map: "4", fragment: "13" } },
    sizes: SZ.even, tint: 0.32, form: F("full glass hue wide rank"), tags: ["app", "dark", "cool"],
  },
  {
    id: "sweetfishdark", credit: "Colors from the Ayu theme (MIT license).", name: "Sweetfish Dark", family: "apps",
    tagline: "Bright orange, lime and sky blue on near-black.",
    description: "A near-black theme with bright, clean orange, lime and sky blue. Neutral text, color in the labels.",
    ink: [11, 14, 20], paper: [191, 189, 182],
    hues: { currency: [255, 143, 64], unique: [240, 113, 120], map: [230, 225, 207], gem: [149, 230, 203], fragment: [210, 166, 255], gear: [89, 194, 255], jewel: [210, 166, 255], flask: [170, 217, 76], quest: [170, 217, 76], gold: [230, 180, 80], unknown: [255, 70, 200], craft: [172, 182, 191], misc: [99, 106, 114], socket: [230, 180, 80] },
    sounds: { S: ["15", 280], A: ["2", 210], B: ["9", 120], byGroup: { unique: "6", map: "14", fragment: "1" } },
    sizes: SZ.steep, tint: 0.38, form: F("top tinted plain normal dot"), tags: ["app", "dark", "vivid"],
  },
  {
    id: "sweetfishlight", credit: "Colors from the Ayu theme (MIT license).", name: "Sweetfish Light", family: "apps",
    tagline: "Orange, lime and sky blue on clean white.",
    description: "Clean white labels with orange, lime and sky blue. Neutral text, color in the labels.",
    ink: [252, 252, 252], paper: [92, 97, 102],
    hues: { currency: [250, 141, 62], unique: [240, 113, 113], map: [92, 97, 102], gem: [76, 191, 153], fragment: [163, 122, 204], gear: [57, 158, 230], jewel: [163, 122, 204], flask: [134, 179, 0], quest: [134, 179, 0], gold: [242, 174, 73], unknown: [220, 40, 160], craft: [120, 123, 128], misc: [120, 123, 128], socket: [242, 174, 73] },
    sounds: { S: ["2", 270], A: ["15", 200], B: ["9", 110], byGroup: { unique: "14", map: "6", fragment: "12" } },
    sizes: SZ.steep, tint: 0.2, form: F("top tinted plain normal dot"), tags: ["app", "light", "vivid"],
  },
  {
    id: "ultraviolet", credit: "Colors from the Shades of Purple theme by Ahmad Awais (MIT license).", name: "Ultraviolet", family: "apps",
    tagline: "Bold purple with sunny yellow and hot pink.",
    description: "A loud purple theme with sunny yellow, orange and hot pink. Solid color labels and bold frames.",
    ink: [45, 43, 85], paper: [255, 255, 255],
    hues: { currency: [250, 208, 0], unique: [255, 98, 140], map: [255, 255, 255], gem: [158, 255, 255], fragment: [255, 157, 0], gear: [130, 170, 255], jewel: [179, 98, 255], flask: [165, 255, 144], quest: [165, 255, 144], gold: [250, 208, 0], unknown: [255, 40, 220], craft: [208, 200, 255], misc: [168, 160, 220], socket: [255, 157, 0] },
    sounds: { S: ["16", 300], A: ["11", 240], B: ["6", 140], byGroup: { unique: "13", map: "10", fragment: "3" } },
    sizes: SZ.tall, tint: 0.4, form: F("bold solid hue wide kind"), tags: ["app", "dark", "vivid", "loud"],
  },
  {
    id: "cobalt", credit: "Colors from the Cobalt2 theme by Wes Bos (MIT license).", name: "Cobalt Deep", family: "apps",
    tagline: "Deep cobalt blue with electric yellow and mint.",
    description: "Deep cobalt blue with electric yellow, orange and mint. Plain dark labels, color in the text and bold frames.",
    ink: [25, 53, 73], paper: [255, 255, 255],
    hues: { currency: [255, 198, 0], unique: [255, 98, 140], map: [255, 255, 255], gem: [128, 255, 187], fragment: [255, 157, 0], gear: [0, 136, 255], jewel: [170, 120, 255], flask: [58, 217, 0], quest: [58, 217, 0], gold: [255, 198, 0], unknown: [255, 40, 220], craft: [158, 255, 255], misc: [136, 160, 180], socket: [255, 157, 0] },
    sounds: { S: ["12", 290], A: ["16", 220], B: ["4", 130], byGroup: { unique: "5", map: "8", fragment: "15" } },
    sizes: SZ.even, tint: 0, form: F("bold ink hue normal rank"), tags: ["app", "dark", "high-contrast"],
  },
  {
    id: "spark", name: "Spark", family: "apps",
    tagline: "Hot pink, lime and orange on olive-black, inspired by the classic Monokai colors.",
    description: "Inspired by the classic Monokai editor colors: olive-black labels with hot pink, lime, orange and sky blue, glassy and full of beams.",
    ink: [39, 40, 34], paper: [248, 248, 242],
    hues: { currency: [253, 151, 31], unique: [249, 38, 114], map: [248, 248, 242], gem: [102, 217, 239], fragment: [174, 129, 255], gear: [102, 217, 239], jewel: [174, 129, 255], flask: [166, 226, 46], quest: [166, 226, 46], gold: [230, 219, 116], unknown: [255, 60, 230], craft: [207, 207, 194], misc: [117, 113, 94], socket: [230, 219, 116] },
    sounds: { S: ["11", 290], A: ["6", 220], B: ["14", 130], byGroup: { unique: "16", map: "2", fragment: "12" } },
    sizes: SZ.even, tint: 0.4, form: F("full glass hue wide dot"), tags: ["app", "dark", "vivid"],
  },
  {
    id: "synthwave", credit: "Colors from the SynthWave '84 theme by Robb Owen (MIT license).", name: "Synthwave", family: "games",
    tagline: "Neon pink, cyan and sunset gold on a purple night drive.",
    description: "A retro 80s night drive, neon pink and cyan with sunset gold. Glassy labels and beams on almost everything.",
    ink: [38, 35, 53], paper: [255, 255, 255],
    hues: { currency: [254, 222, 93], unique: [249, 126, 114], map: [54, 249, 246], gem: [114, 241, 184], fragment: [255, 126, 219], gear: [54, 249, 246], jewel: [255, 126, 219], flask: [114, 241, 184], quest: [114, 241, 184], gold: [254, 222, 93], unknown: [255, 50, 230], craft: [210, 190, 240], misc: [132, 139, 189], socket: [249, 126, 114] },
    sounds: { S: ["15", 300], A: ["5", 230], B: ["12", 140], byGroup: { unique: "7", map: "2", fragment: "14" } },
    sizes: SZ.tall, tint: 0.4, form: F("full glass hue wide kind"), tags: ["game", "dark", "vivid"],
  },
  // Game genre moods: our own palettes
  {
    id: "arcade", name: "Arcade Cabinet", family: "games",
    tagline: "CRT neon on pitch black: yellow, cherry and cyan, like a coin-op arcade.",
    description: "A coin-op arcade cabinet: pitch-black labels, pixel-bright yellow, cherry and cyan, bold frames, map icons by value and beams on everything that matters.",
    ink: [0, 0, 0], paper: [255, 255, 255], dark: [0, 0, 0],
    hues: { currency: [255, 230, 0], unique: [255, 46, 99], map: [0, 240, 255], gem: [57, 255, 20], fragment: [255, 120, 0], gear: [60, 120, 255], jewel: [190, 60, 255], flask: [57, 255, 20], quest: [57, 255, 20], gold: [255, 230, 0], unknown: [255, 0, 255], craft: [220, 220, 220], misc: [160, 160, 160], socket: [255, 160, 0] },
    sounds: { S: ["1", 300], A: ["4", 250], B: ["7", 160], byGroup: { unique: "11", map: "3", fragment: "16" } },
    sizes: SZ.steep, tint: 0, form: F("bold ink hue wide rank"), tags: ["game", "dark", "vivid", "loud"],
  },
  {
    id: "pocket", name: "Pocket Screen", family: "games",
    tagline: "Four shades of green, like an old handheld's screen. Shapes tell drops apart.",
    description: "An old handheld's green screen: only four shades of green, so map icon shapes and label sizes tell drops apart. Unusual, calm and very readable.",
    ink: [15, 56, 15], paper: [224, 248, 208], dark: [15, 56, 15],
    hues: { currency: [155, 188, 15], unique: [200, 232, 120], map: [224, 248, 208], gem: [139, 172, 15], fragment: [176, 214, 96], gear: [120, 160, 40], jewel: [176, 214, 96], flask: [139, 172, 15], quest: [139, 172, 15], gold: [200, 232, 120], unknown: [255, 255, 255], craft: [139, 172, 15], misc: [100, 140, 40], socket: [155, 188, 15] },
    beams: { unknown: "White", unique: "Yellow" },
    sounds: { S: ["2", 260], A: ["2", 190], B: ["2", 110] },
    sizes: SZ.big, tint: 0.2, form: F("bold ink plain normal kind"), tags: ["game", "dark", "monochrome", "natural"],
  },
  {
    id: "amber", name: "Amber Terminal", family: "games",
    tagline: "Glowing amber phosphor on black, like a vintage computer terminal.",
    description: "A vintage terminal: amber phosphor on black, everything in shades of one warm glow. Plain labels, dot icons and beams only for the very best.",
    ink: [10, 7, 0], paper: [255, 176, 0], dark: [10, 7, 0],
    hues: { currency: [255, 204, 0], unique: [255, 122, 0], map: [255, 231, 160], gem: [255, 190, 90], fragment: [255, 160, 60], gear: [230, 150, 40], jewel: [255, 170, 80], flask: [230, 170, 60], quest: [255, 220, 120], gold: [255, 204, 0], unknown: [255, 255, 255], craft: [210, 150, 60], misc: [170, 120, 40], socket: [240, 160, 40] },
    beams: { unknown: "White", map: "Yellow" },
    sounds: { S: ["10", 240], A: ["10", 170], B: null },
    sizes: SZ.compact, tint: 0.15, form: F("full ink plain top dot"), tags: ["game", "dark", "monochrome", "quiet"],
  },
  {
    id: "hellgate", name: "Hellgate", family: "games",
    tagline: "Bone, blood and tarnished gold on black, for gothic dungeon crawls.",
    description: "A gothic dungeon crawl: black and blood-red labels with bone-white text and tarnished gold. Solid color for the best drops, deep and heavy sounds.",
    ink: [18, 4, 4], paper: [232, 220, 200], dark: [18, 4, 4],
    hues: { currency: [201, 162, 39], unique: [179, 0, 27], map: [232, 220, 200], gem: [120, 170, 150], fragment: [150, 40, 90], gear: [140, 150, 170], jewel: [130, 60, 160], flask: [120, 150, 90], quest: [190, 170, 120], gold: [201, 162, 39], unknown: [255, 60, 200], craft: [180, 170, 150], misc: [130, 120, 110], socket: [160, 110, 70] },
    sounds: { S: ["16", 300], A: ["13", 260], B: ["14", 160], byGroup: { unique: "8", map: "7", fragment: "13" } },
    sizes: SZ.tall, tint: 0.4, form: F("full solid hue normal kind"), tags: ["game", "dark", "warm", "loud"],
  },
  {
    id: "starship", name: "Starship HUD", family: "games",
    tagline: "Cyan and amber readouts on a cockpit's glass, for sci-fi fans.",
    description: "A starship's heads-up display: see-through glass labels, cyan and amber readouts, neutral text, simple dot markers and long beams.",
    ink: [2, 18, 26], paper: [207, 250, 255],
    hues: { currency: [255, 181, 71], unique: [255, 92, 92], map: [77, 232, 255], gem: [124, 255, 178], fragment: [190, 140, 255], gear: [77, 232, 255], jewel: [190, 140, 255], flask: [124, 255, 178], quest: [124, 255, 178], gold: [255, 181, 71], unknown: [255, 60, 220], craft: [170, 210, 220], misc: [100, 150, 160], socket: [255, 181, 71] },
    sounds: { S: ["6", 280], A: ["12", 210], B: ["1", 130], byGroup: { unique: "15", map: "4", fragment: "9" } },
    sizes: SZ.compact, tint: 0.3, form: F("top glass plain wide dot"), tags: ["game", "dark", "cool"],
  },
  {
    id: "treasure", name: "Sunken Treasure", family: "games",
    tagline: "Doubloon gold and coral on deep sea teal, for pirate adventures.",
    description: "A pirate's haul: deep sea teal labels, doubloon gold, coral red and sea-glass green, frameless and warm.",
    ink: [6, 35, 43], paper: [247, 233, 196],
    hues: { currency: [242, 193, 78], unique: [228, 87, 46], map: [127, 209, 185], gem: [127, 209, 185], fragment: [240, 140, 170], gear: [110, 170, 220], jewel: [180, 130, 220], flask: [150, 210, 120], quest: [150, 210, 120], gold: [242, 193, 78], unknown: [255, 70, 200], craft: [220, 200, 160], misc: [140, 160, 150], socket: [210, 150, 90] },
    sounds: { S: ["9", 290], A: ["3", 220], B: ["8", 130], byGroup: { unique: "16", map: "6", fragment: "11" } },
    sizes: SZ.even, tint: 0.34, form: F("full glass hue top kind"), tags: ["game", "dark", "warm"],
  },
  {
    id: "inkseal", name: "Ink and Seal", family: "games",
    tagline: "Black ink and a red seal on rice paper, like a brush painting.",
    description: "A brush painting: rice-paper labels, black ink text and a red seal for the best drops. Light, quiet and elegant, with simple dot icons.",
    ink: [244, 239, 230], paper: [26, 26, 26], dark: [244, 239, 230],
    hues: { currency: [178, 34, 34], unique: [139, 26, 26], map: [26, 26, 26], gem: [40, 100, 90], fragment: [120, 40, 90], gear: [40, 60, 110], jewel: [90, 50, 120], flask: [60, 100, 50], quest: [60, 100, 50], gold: [150, 100, 20], unknown: [200, 20, 140], craft: [80, 80, 80], misc: [100, 100, 100], socket: [120, 80, 40] },
    beams: { map: "Grey" },
    sounds: { S: ["5", 220], A: ["10", 150], B: null },
    sizes: SZ.gentle, tint: 0.15, form: F("full ink hue top dot"), tags: ["game", "light", "calm", "quiet"],
  },
  {
    id: "cathedral", name: "Stained Glass", family: "games",
    tagline: "Ruby, sapphire, emerald and gold, lit like a cathedral window.",
    description: "A cathedral window: jewel-tone glass, ruby for uniques, sapphire for maps, emerald for gems and gold for currency, each in a bold lead frame.",
    ink: [16, 8, 28], paper: [255, 246, 224],
    hues: { currency: [255, 200, 61], unique: [224, 17, 95], map: [62, 124, 255], gem: [27, 183, 110], fragment: [255, 120, 60], gear: [90, 160, 255], jewel: [155, 48, 255], flask: [27, 183, 110], quest: [120, 220, 140], gold: [255, 200, 61], unknown: [255, 60, 230], craft: [220, 200, 170], misc: [150, 140, 160], socket: [200, 140, 80] },
    sounds: { S: ["8", 290], A: ["14", 220], B: ["3", 130], byGroup: { unique: "16", map: "12", fragment: "5" } },
    sizes: SZ.tall, tint: 0.38, form: F("bold glass hue normal kind"), tags: ["game", "dark", "vivid"],
  },
  {
    id: "brassworks", name: "Brass Works", family: "games",
    tagline: "Brass, copper and steel with patina green, for steampunk tinkerers.",
    description: "A steampunk workshop: brass and copper plates, steel and patina green, neutral text and map icons by value.",
    ink: [30, 20, 10], paper: [243, 226, 192],
    hues: { currency: [212, 162, 76], unique: [193, 80, 46], map: [184, 196, 200], gem: [79, 163, 165], fragment: [180, 110, 140], gear: [140, 160, 180], jewel: [150, 110, 170], flask: [120, 160, 100], quest: [140, 180, 120], gold: [212, 162, 76], unknown: [255, 70, 200], craft: [190, 170, 140], misc: [140, 125, 100], socket: [180, 120, 70] },
    sounds: { S: ["13", 280], A: ["7", 210], B: ["11", 130], byGroup: { unique: "4", map: "10", fragment: "1" } },
    sizes: SZ.tall, tint: 0.32, form: F("full solid plain normal rank"), tags: ["game", "dark", "warm"],
  },
  {
    id: "vapor", name: "Vapor Dream", family: "games",
    tagline: "Pastel pink, cyan and mint, dreamy and glassy, vaporwave style.",
    description: "Vaporwave: dreamy pastel pink, cyan, mint and lilac on deep violet, frameless glass labels and lots of beams.",
    ink: [27, 11, 46], paper: [255, 240, 251],
    hues: { currency: [255, 113, 206], unique: [255, 184, 108], map: [1, 205, 254], gem: [5, 255, 161], fragment: [185, 103, 255], gear: [1, 205, 254], jewel: [185, 103, 255], flask: [5, 255, 161], quest: [5, 255, 161], gold: [255, 251, 150], unknown: [255, 40, 160], craft: [230, 200, 255], misc: [150, 130, 190], socket: [255, 184, 108] },
    sounds: { S: ["3", 260], A: ["5", 200], B: ["10", 120], byGroup: { unique: "8", map: "12", fragment: "15" } },
    sizes: SZ.gentle, tint: 0.4, form: F("none glass hue wide dot"), tags: ["game", "dark", "vivid", "soft"],
  },
  {
    id: "glacier", name: "Glacier Keep", family: "games",
    tagline: "Ice blue and frost white with a warm ember for uniques, for frozen fortresses.",
    description: "A frozen fortress: glassy ice-blue labels, frost-white text and a warm ember for uniques. Map icons by value, solid color for top drops.",
    ink: [11, 26, 38], paper: [240, 250, 255],
    hues: { currency: [159, 232, 255], unique: [255, 159, 107], map: [255, 255, 255], gem: [130, 255, 230], fragment: [200, 170, 255], gear: [120, 170, 240], jewel: [200, 170, 255], flask: [160, 230, 200], quest: [160, 230, 200], gold: [255, 230, 150], unknown: [255, 70, 200], craft: [200, 220, 230], misc: [130, 150, 170], socket: [190, 210, 230] },
    sounds: { S: ["12", 280], A: ["15", 200], B: ["2", 120], byGroup: { unique: "9", map: "5", fragment: "14" } },
    sizes: SZ.even, tint: 0.3, form: F("full solid plain wide rank"), tags: ["game", "dark", "cool"],
  },
  {
    id: "glowshroom", name: "Glowshroom", family: "games",
    tagline: "Bioluminescent mint, pink and lime glowing in a dark cave.",
    description: "A glowing mushroom cave: near-black labels lit by bioluminescent mint, pink, lime and blue. Frameless, with beams that light the way.",
    ink: [7, 20, 16], paper: [230, 255, 244],
    hues: { currency: [124, 255, 203], unique: [255, 122, 217], map: [181, 255, 107], gem: [92, 225, 255], fragment: [255, 170, 230], gear: [92, 225, 255], jewel: [200, 140, 255], flask: [181, 255, 107], quest: [181, 255, 107], gold: [255, 240, 140], unknown: [255, 60, 220], craft: [180, 220, 200], misc: [110, 150, 130], socket: [220, 200, 120] },
    sounds: { S: ["14", 270], A: ["3", 200], B: ["6", 120], byGroup: { unique: "10", map: "13", fragment: "4" } },
    sizes: SZ.even, tint: 0.34, form: F("none tinted hue wide rank"), tags: ["game", "dark", "vivid", "natural"],
  },
  {
    id: "wasteland", name: "Wasteland", family: "games",
    tagline: "Rust, olive and sun-bleached canvas, for post-apocalyptic scavengers.",
    description: "A scavenger's wasteland: sun-bleached canvas text on dark grit, rust orange, olive drab and dried-blood red. Rugged plain labels and dot icons.",
    ink: [28, 26, 18], paper: [233, 224, 201],
    hues: { currency: [217, 142, 4], unique: [182, 65, 43], map: [168, 176, 122], gem: [120, 160, 140], fragment: [170, 110, 110], gear: [140, 150, 130], jewel: [150, 120, 140], flask: [150, 170, 90], quest: [190, 190, 120], gold: [220, 180, 80], unknown: [255, 80, 190], craft: [180, 170, 140], misc: [130, 120, 100], socket: [180, 120, 60] },
    sounds: { S: ["4", 280], A: ["11", 210], B: ["13", 130], byGroup: { unique: "6", map: "16", fragment: "2" } },
    sizes: SZ.compact, tint: 0.2, form: F("top ink hue normal dot"), tags: ["game", "dark", "warm", "natural"],
  },
  {
    id: "cybernoir", name: "Cyber Noir", family: "games",
    tagline: "Hazard yellow and hot red on black chrome, for neon-lit city streets.",
    description: "A neon city at night: black chrome labels, hazard yellow, hot red and electric cyan. Solid labels, neutral text and sharp bold frames.",
    ink: [0, 0, 0], paper: [252, 238, 10], dark: [0, 0, 0],
    hues: { currency: [252, 238, 10], unique: [255, 0, 60], map: [0, 240, 255], gem: [0, 255, 159], fragment: [255, 0, 200], gear: [0, 180, 255], jewel: [180, 0, 255], flask: [0, 255, 159], quest: [0, 255, 159], gold: [252, 238, 10], unknown: [255, 0, 255], craft: [200, 200, 200], misc: [140, 140, 140], socket: [255, 140, 0] },
    sounds: { S: ["11", 300], A: ["1", 240], B: ["15", 150], byGroup: { unique: "3", map: "9", fragment: "7" } },
    sizes: SZ.steep, tint: 0.1, form: F("bold solid plain normal kind"), tags: ["game", "dark", "vivid", "loud", "high-contrast"],
  },
] satisfies Palette[]).map(fromPalette);

/** Forms of the earlier looks (frame fill text beams icons), so every look is built differently. */
const FORMS: Record<string, string> = {
  ember: "full tinted hue normal kind", frost: "none glass hue normal kind", arcane: "full glass hue normal kind",
  verdant: "top tinted hue normal kind", clear: "bold tinted hue normal kind", ashen: "top ink hue top dot",
  bloodmoon: "bold solid plain wide rank", obsidian: "bold ink plain normal dot", abyss: "none tinted hue wide kind",
  grave: "full glass plain normal rank", royal: "full solid hue normal kind", solar: "bold solid hue wide kind",
  parchment: "bold ink hue top kind", petal: "none solid hue normal dot", neon: "bold glass hue wide kind",
  toxic: "bold tinted plain wide dot", storm: "top solid hue normal rank", dune: "full ink plain normal kind",
  harvest: "none tinted hue normal kind", tritan: "bold ink hue normal rank", mono: "bold ink plain wide rank",
  bigprint: "full solid plain normal kind", moonlit: "none glass plain top kind", warhorn: "bold tinted hue wide kind",
  broadcast: "full solid plain wide dot", whisper: "none ink hue top dot", clearcalm: "top tinted hue top rank",
  studiodark: "none glass plain normal dot", studiolight: "none glass plain normal dot",
  panedark: "top tinted plain normal kind", panelight: "top tinted plain normal kind",
  forgeddark: "bold solid hue normal kind", forgedlight: "bold solid hue normal kind",
  claydark: "none tinted plain top dot", claylight: "none tinted plain top dot",
  repodark: "full ink hue normal rank", repolight: "full ink hue normal rank",
  vampiredark: "bold glass hue wide kind", vampirelight: "bold glass hue wide kind",
  metrodark: "none glass hue wide kind", metrolight: "none glass hue wide kind",
  wingmandark: "full solid plain normal dot", wingmanlight: "full solid plain normal dot",
  dialoguedark: "top ink plain top dot", dialoguelight: "top ink plain top dot",
  blueprintdark: "full ink plain normal kind", blueprintlight: "full ink plain normal kind",
  canvasdark: "top tinted hue normal rank", canvaslight: "top tinted hue normal rank",
  sunfadedark: "full tinted hue top kind", sunfadelight: "full tinted hue top kind",
  polardark: "none tinted hue normal dot", polarlight: "none tinted hue normal dot",
  campfiredark: "bold tinted hue normal kind", campfirelight: "bold tinted hue normal kind",
};
// ---------------------------------------------------------------------------------------------
// Exclusive looks: each built around something the game can do that other filters leave unused.

// Pro: clean, simple looks. The same quiet build in different text sizes and three neutral bases.
const PRO_HUES = { currency: [236, 196, 110], unique: [232, 128, 84], map: [226, 228, 232], gem: [112, 206, 196], fragment: [206, 150, 204], gear: [140, 170, 226], jewel: [176, 150, 226], gold: [222, 204, 140], flask: [150, 204, 150], quest: [150, 220, 160] } satisfies Palette["hues"];
const PRO_SOUNDS: Sounds = { S: ["6", 260], A: ["2", 180], B: null, byGroup: { unique: "3", map: "12" } };
const pro = (id: string, name: string, tagline: string, description: string, sizes: TemplateLook["sizes"], form: string, over: Partial<Palette> = {}): Palette => ({
  id, name, family: "pro", tagline, description, ink: [14, 14, 16], paper: [234, 234, 238], dark: [8, 8, 10],
  hues: PRO_HUES, sounds: PRO_SOUNDS, sizes, solidTop: false, tint: 0.08, form: F(form), tags: ["pro", "clean", "minimal", "dark"], ...over,
});
const PRO_LOOKS: TemplateLook[] = [
  pro("procompact", "Pro Compact", "Clean dark labels with small text. More of the ground stays visible.",
    "Small, plain labels that keep the screen open: neutral text, one accent color per kind of drop, frames only on the best drops.", [38, 36, 34, 32, 30, 28], "top ink plain top dot", { sounds: { S: ["6", 260], A: ["2", 180], B: null, byGroup: { unique: "13", map: "12" } } }),
  pro("proclean", "Pro Clean", "Clean dark labels with medium text. Simple, even, easy to read.",
    "The balanced Pro look: medium text in even steps, neutral labels, accent color in the text of each kind of drop, beams on the best only.", [42, 40, 38, 36, 34, 32], "top ink hue top dot", { solidTop: true, sounds: { S: ["3", 260], A: ["10", 180], B: null, byGroup: { unique: "13", map: "12" } } }),
  pro("prolarge", "Pro Large", "Clean dark labels with large text, readable from across the room.",
    "Large, plain labels for big screens and couch play: every drop that shows is easy to read, and the best drops get a frame, a beam and a sound.", [45, 45, 43, 41, 39, 37], "top ink hue top kind", { solidTop: true, sounds: { S: ["16", 260], A: ["9", 180], B: null, byGroup: { unique: "13", map: "12" } } }),
  pro("promono", "Pro Mono", "White and gray only. Size alone says how good a drop is.",
    "No color at all: white text on black, with text size falling steeply from the best drops to the least. Map icons keep their shapes so kinds stay apart.", [45, 40, 35, 31, 28, 26], "top ink plain top kind",
    { ink: [0, 0, 0], paper: [246, 246, 246], hues: { currency: [255, 255, 255], unique: [255, 255, 255], map: [230, 230, 230], gem: [214, 214, 214], fragment: [226, 226, 226], gear: [200, 200, 200], jewel: [214, 214, 214], gold: [236, 236, 236], flask: [190, 190, 190], quest: [255, 255, 255], socket: [206, 206, 206], craft: [190, 190, 190], misc: [180, 180, 180] }, tint: 0, tags: ["pro", "clean", "minimal", "dark", "monochrome"] , sounds: { S: ["1", 260], A: ["12", 180], B: null, byGroup: { unique: "13", map: "12" } } }),
  pro("proslate", "Pro Slate", "Cool slate labels, thin frames, medium text.",
    "A cooler take on the Pro look: blue-gray labels with a thin frame on every drop that shows, medium text and soft sounds.", [43, 41, 38, 35, 33, 31], "full ink hue top dot",
    { ink: [18, 22, 30], paper: [226, 232, 242], dark: [10, 14, 22], tint: 0.14 , sounds: { S: ["15", 260], A: ["5", 180], B: null, byGroup: { unique: "13", map: "12" } } }),
  pro("propaper", "Pro Paper", "Light labels with dark text. Clean on dark ground.",
    "The Pro look turned over: pale labels with dark, plain text and deep accent colors, in compact text. Stands out on dark ground without a single beam more than needed.", [41, 38, 36, 34, 32, 30], "top solid plain top dot",
    { ink: [236, 236, 232], paper: [34, 34, 38], dark: [250, 250, 246], hues: { currency: [150, 104, 20], unique: [170, 70, 36], map: [60, 64, 74], gem: [20, 120, 112], fragment: [136, 66, 132], gear: [50, 84, 150], jewel: [98, 70, 160], gold: [130, 106, 30], flask: [50, 120, 60], quest: [40, 130, 70] }, tint: 0.1, tags: ["pro", "clean", "minimal", "light"] , sounds: { S: ["7", 260], A: ["4", 180], B: null, byGroup: { unique: "13", map: "12" } } }),
].map(fromPalette);

const EXCLUSIVE_LOOKS: TemplateLook[] = ([
  {
    id: "starfall", name: "Starfall", family: "exclusive",
    tagline: "Faint labels under a night sky; good drops flare like falling stars.",
    description: "Lesser drops fade into the ground as see-through ghost labels with no drop sound. Good drops land with a burst of light (a beam that flares, then goes) and a sound from where they fell. The very best keep a standing white beam and the only white cross on your minimap.",
    ink: [8, 10, 24], paper: [236, 240, 255], dark: [18, 14, 2],
    hues: { currency: [255, 226, 140], unique: [255, 150, 90], map: [180, 210, 255], gem: [120, 240, 230], fragment: [210, 170, 255], gear: [140, 170, 255], jewel: [200, 160, 255], gold: [255, 230, 150], flask: [150, 230, 190] },
    beams: { map: "Blue" },
    sounds: { S: ["6", 300], A: ["15", 240], B: ["3", 140], byGroup: { unique: "13", map: "5", fragment: "10" } },
    sizes: [45, 42, 37, 28, 23, 20], tint: 0.26, solidTop: true, library: "starfall",
    form: { ...F("none glass hue normal kind"), flare: true, ghost: true, mark: { shape: "Cross", color: "White" } },
    tags: ["dark", "cool", "exclusive"],
  },
  {
    id: "herald", name: "Herald's Code", family: "exclusive",
    tagline: "Color shows how good a drop is; shape and sound show what it is.",
    description: "One color code for everything: white for the very best, then yellow, orange, brown and gray, the same on the label, the beam and the minimap icon. Learn five colors once and read the value of any drop at a glance. The map icon's shape and the sound tell you what kind of drop it is, and item text keeps the game's rarity colors.",
    ink: [14, 12, 10], paper: [246, 240, 228], dark: [10, 8, 6],
    hues: { currency: [255, 214, 64], unique: [255, 142, 48], map: [246, 240, 228] },
    sounds: { S: ["16", 300], A: ["9", 240], B: ["11", 150], byGroup: { currency: "9", unique: "13", map: "7", fragment: "14", gem: "3", socket: "5", jewel: "8", craft: "10", flask: "12", quest: "4", unknown: "1", gear: "15", gold: "11" } },
    sizes: [45, 42, 38, 33, 29, 26], tint: 0.34, solidTop: true, library: "herald",
    form: { ...F("bold tinted hue normal kind"), value: true },
    tags: ["dark", "exclusive"],
  },
  {
    id: "tide", name: "Rising Tide", family: "exclusive",
    tagline: "Deep teal labels that grow with the moment: in the campaign, with bigger stacks, with higher waystones.",
    description: "The same drop announces itself in proportion. Bigger stacks of currency and high-tier waystones jump one rank up, with a bigger label, a beam and a louder alert, and in the campaign valuable kinds of drop show one rank bigger so new players miss nothing. Deep teal labels rising to gold.",
    ink: [4, 26, 32], paper: [228, 252, 250], dark: [4, 24, 28],
    hues: { currency: [255, 210, 90], unique: [255, 140, 90], map: [120, 230, 240], gem: [110, 250, 200], fragment: [230, 160, 240], gear: [120, 180, 255], jewel: [190, 160, 255], gold: [255, 226, 120], socket: [220, 190, 140] },
    sounds: { S: ["16", 300], A: ["12", 250], B: ["10", 150], byGroup: { unique: "13", map: "2", fragment: "5" } },
    sizes: [45, 42, 38, 34, 30, 27], tint: 0.38, solidTop: true, library: "tide",
    form: { ...F("full tinted hue wide kind"), grow: true },
    tags: ["dark", "cool", "exclusive"],
  },
  {
    id: "resonance", name: "Resonance", family: "exclusive",
    tagline: "Calm amethyst labels; the star is its own sound pack, heard from where the drop fell.",
    description: "A clean, quiet look built around sound: the original Resonance pack (singing bowls and deep tones, with several versions of the best-drop sounds so they never get stale), every alert played from where the item dropped, and the game's clink switched off whenever an alert plays. The best drops get a white moon on the minimap that nothing else uses.",
    ink: [16, 10, 22], paper: [244, 236, 255], dark: [18, 10, 26],
    hues: { currency: [214, 170, 255], unique: [255, 160, 100], map: [230, 226, 255], gem: [120, 230, 210], fragment: [255, 140, 200], gear: [150, 170, 255], gold: [240, 210, 140], jewel: [190, 150, 255] },
    sounds: { S: ["13", 290], A: ["8", 230], B: ["5", 130], byGroup: { unique: "1", map: "12", fragment: "14" } },
    sizes: [44, 41, 37, 32, 29, 26], tint: 0.3, solidTop: false, library: "resonance",
    form: { ...F("top ink hue normal dot"), mark: { shape: "Moon", color: "White" } },
    tags: ["dark", "calm", "exclusive"],
  },
] satisfies Palette[]).map(fromPalette);

/** Label sizes of the earlier looks that all shared one profile. */
const SIZES: Record<string, TemplateLook["sizes"]> = {
  obsidian: SZ.steep, grave: SZ.gentle, petal: SZ.gentle, toxic: SZ.steep, storm: SZ.tall, harvest: SZ.gentle,
  studiodark: SZ.compact, studiolight: SZ.compact, panedark: SZ.even, panelight: SZ.even, forgeddark: SZ.tall, forgedlight: SZ.tall,
  claydark: SZ.gentle, claylight: SZ.gentle, repodark: SZ.compact, repolight: SZ.compact, vampiredark: SZ.tall, vampirelight: SZ.tall,
  metrodark: SZ.steep, metrolight: SZ.steep, wingmandark: SZ.gentle, wingmanlight: SZ.gentle, dialoguedark: SZ.compact, dialoguelight: SZ.compact,
  blueprintdark: SZ.even, blueprintlight: SZ.even, canvasdark: SZ.tall, canvaslight: SZ.tall, sunfadedark: SZ.gentle, sunfadelight: SZ.gentle,
  polardark: SZ.steep, polarlight: SZ.steep, campfiredark: SZ.tall, campfirelight: SZ.tall,
};

export const TEMPLATES: TemplateLook[] = [
  {
    id: "ember",
    name: "Emberforge",
    tagline: "Warm charcoal labels with ember and gold accents. The poe2filters.com signature look.",
    description: "The house style: dark, warm labels that stay readable on every ground, with gold and ember highlights for the drops that matter.",
    ink: [24, 15, 10, 255], paper: [255, 240, 218, 255], dark: [26, 12, 4, 255],
    groups: {
      currency: g(255, 150, 44, "Orange"), gold: g(246, 206, 96, "Yellow"), unique: g(236, 96, 58, "Red"), map: g(250, 232, 200, "White"),
      fragment: g(222, 110, 176, "Pink"), gem: g(96, 214, 200, "Cyan"), socket: g(204, 166, 118, "Brown"), gear: g(124, 172, 255, "Blue"),
      jewel: g(176, 128, 255, "Purple"), craft: g(214, 206, 192, "Grey"), flask: g(128, 214, 120, "Green"), quest: g(132, 232, 150, "Green"),
      unknown: g(255, 40, 210, "Pink"), misc: g(206, 192, 170, "Grey"),
    },
    sounds: { S: ["16", 300], A: ["9", 240], B: ["11", 140], byGroup: { unique: "13", map: "7", fragment: "14", currency: "9" } },
    sizes: [45, 43, 40, 36, 33, 30],
    solidTop: true, tint: 0.3,
    swatch: ["#1a0f0a", "#ff962c", "#f6ce60", "#ec603a"],
    tags: ["dark", "warm"],
    family: "signature",
  },
  {
    id: "arcane",
    name: "Arcane Night",
    tagline: "Deep indigo labels with violet and teal glow.",
    description: "A cool, magical look: midnight labels, violet for currency, teal for gems and maps. Easy on the eyes in long sessions.",
    ink: [14, 10, 32, 255], paper: [236, 230, 255, 255], dark: [12, 6, 30, 255],
    groups: {
      currency: g(186, 132, 255, "Purple"), gold: g(255, 222, 120, "Yellow"), unique: g(255, 146, 92, "Orange"), map: g(110, 206, 255, "Cyan"),
      fragment: g(255, 110, 200, "Pink"), gem: g(70, 230, 200, "Cyan"), socket: g(160, 170, 255, "Blue"), gear: g(120, 150, 255, "Blue"),
      jewel: g(220, 150, 255, "Purple"), craft: g(196, 196, 224, "Grey"), flask: g(120, 230, 170, "Green"), quest: g(120, 240, 180, "Green"),
      unknown: g(255, 60, 220, "Pink"), misc: g(180, 176, 210, "Grey"),
    },
    sounds: { S: ["15", 300], A: ["12", 230], B: ["10", 130], byGroup: { unique: "8", map: "5", fragment: "3" } },
    sizes: [45, 42, 39, 36, 33, 30],
    solidTop: true, tint: 0.35,
    swatch: ["#0e0a20", "#ba84ff", "#46e6c8", "#ff925c"],
    tags: ["dark", "cool"],
    family: "dark",
  },
  {
    id: "frost",
    name: "Frostbound",
    tagline: "Clean steel-blue labels, icy whites for top drops.",
    description: "Crisp and calm: steel labels, white and ice-blue for the best drops, warm orange kept for uniques so they never get lost.",
    ink: [10, 20, 30, 255], paper: [236, 248, 255, 255], dark: [6, 16, 28, 255],
    groups: {
      currency: g(140, 222, 255, "Cyan"), gold: g(255, 226, 140, "Yellow"), unique: g(255, 170, 90, "Orange"), map: g(236, 246, 255, "White"),
      fragment: g(196, 160, 255, "Purple"), gem: g(110, 240, 220, "Cyan"), socket: g(170, 200, 230, "Grey"), gear: g(110, 160, 240, "Blue"),
      jewel: g(150, 190, 255, "Blue"), craft: g(200, 214, 226, "Grey"), flask: g(150, 230, 200, "Green"), quest: g(140, 240, 190, "Green"),
      unknown: g(255, 80, 200, "Pink"), misc: g(170, 186, 200, "Grey"),
    },
    sounds: { S: ["6", 280], A: ["3", 220], B: ["15", 120], byGroup: { unique: "1", map: "12", fragment: "10" } },
    sizes: [45, 42, 39, 35, 32, 29],
    solidTop: true, tint: 0.28,
    swatch: ["#0a141e", "#8cdeff", "#ecf6ff", "#ffaa5a"],
    tags: ["dark", "cool", "calm"],
    family: "signature",
  },
  {
    id: "verdant",
    name: "Wildwood",
    tagline: "Forest greens and bronze, like an old hunter's kit.",
    description: "Earthy and natural: moss-dark labels, bronze for currency, bright leaf green for the drops you should never miss.",
    ink: [12, 22, 12, 255], paper: [240, 248, 224, 255], dark: [10, 20, 6, 255],
    groups: {
      currency: g(226, 178, 92, "Brown"), gold: g(246, 220, 110, "Yellow"), unique: g(244, 120, 64, "Orange"), map: g(170, 236, 110, "Green"),
      fragment: g(210, 140, 220, "Purple"), gem: g(96, 220, 190, "Cyan"), socket: g(190, 160, 110, "Brown"), gear: g(140, 190, 240, "Blue"),
      jewel: g(200, 150, 240, "Purple"), craft: g(206, 210, 180, "Grey"), flask: g(120, 220, 120, "Green"), quest: g(150, 250, 140, "Green"),
      unknown: g(255, 60, 210, "Pink"), misc: g(186, 196, 160, "Grey"),
    },
    sounds: { S: ["13", 300], A: ["4", 230], B: ["8", 130], byGroup: { unique: "11", map: "2", fragment: "5" } },
    sizes: [45, 42, 39, 36, 33, 30],
    solidTop: false, tint: 0.32,
    swatch: ["#0c160c", "#e2b25c", "#aaec6e", "#f47840"],
    tags: ["dark", "warm", "natural"],
    family: "natural",
  },
  {
    id: "clear",
    name: "Clear Sight",
    tagline: "High contrast and color-blind friendly. Shapes and sizes carry the meaning.",
    description: "Built for readability: pure black labels, a color-blind-safe palette, bigger text, and every group with its own map icon shape, so nothing depends on telling red from green.",
    ink: [0, 0, 0, 255], paper: [255, 255, 255, 255], dark: [0, 0, 0, 255],
    groups: {
      // Okabe-Ito color-blind-safe palette.
      currency: g(240, 228, 66, "Yellow"), gold: g(240, 228, 66, "Yellow"), unique: g(230, 159, 0, "Orange"), map: g(255, 255, 255, "White"),
      fragment: g(204, 121, 167, "Pink"), gem: g(86, 180, 233, "Cyan"), socket: g(86, 180, 233, "Blue"), gear: g(0, 114, 178, "Blue"),
      jewel: g(204, 121, 167, "Purple"), craft: g(200, 200, 200, "Grey"), flask: g(0, 158, 115, "Green"), quest: g(0, 158, 115, "Green"),
      unknown: g(213, 94, 0, "Orange"), misc: g(190, 190, 190, "Grey"),
    },
    sounds: { S: ["16", 300], A: ["9", 260], B: ["11", 160], byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 44, 42, 39, 36, 34],
    solidTop: true, tint: 0,
    swatch: ["#000000", "#f0e442", "#56b4e9", "#e69f00"],
    tags: ["accessible", "high-contrast", "color-blind"],
    family: "accessible",
  },
  {
    id: "ashen",
    name: "Ashen Minimal",
    tagline: "Quiet, see-through labels. Only the best drops get color, beams and sound.",
    description: "Minimal on purpose: most labels are soft gray on a see-through background with no beam or sound, so the screen stays calm and the few great drops really stand out.",
    ink: [16, 16, 18, 255], paper: [232, 232, 236, 255], dark: [10, 10, 12, 255],
    groups: {
      currency: g(255, 200, 120, "Orange"), gold: g(230, 210, 150, "Yellow"), unique: g(255, 140, 80, "Orange"), map: g(230, 230, 240, "White"),
      fragment: g(220, 160, 220, "Pink"), gem: g(140, 220, 220, "Cyan"), socket: g(200, 190, 170, "Grey"), gear: g(170, 190, 230, "Blue"),
      jewel: g(200, 170, 240, "Purple"), craft: g(200, 200, 200, "Grey"), flask: g(170, 220, 170, "Green"), quest: g(170, 240, 170, "Green"),
      unknown: g(255, 90, 210, "Pink"), misc: g(180, 180, 186, "Grey"),
    },
    sounds: { S: ["16", 220], A: ["9", 150], B: null },
    sizes: [44, 40, 36, 33, 30, 27],
    solidTop: false, tint: 0.12,
    swatch: ["#101012", "#e8e8ec", "#ffc878", "#ff8c50"],
    tags: ["minimal", "quiet"],
    family: "quiet",
  },
  {
    id: "bloodmoon",
    name: "Blood Moon",
    tagline: "Loud and bold: crimson and bone, big beams, big sounds.",
    description: "For players who want to hear and see every good drop: crimson labels, bone-white text, beams on everything worth a look, and louder alerts.",
    ink: [30, 6, 8, 255], paper: [255, 236, 226, 255], dark: [30, 0, 4, 255],
    groups: {
      currency: g(255, 70, 60, "Red"), gold: g(255, 206, 110, "Yellow"), unique: g(255, 150, 60, "Orange"), map: g(255, 236, 226, "White"),
      fragment: g(255, 110, 190, "Pink"), gem: g(110, 220, 230, "Cyan"), socket: g(220, 150, 120, "Brown"), gear: g(150, 170, 255, "Blue"),
      jewel: g(200, 130, 255, "Purple"), craft: g(220, 200, 196, "Grey"), flask: g(150, 220, 130, "Green"), quest: g(150, 240, 150, "Green"),
      unknown: g(255, 40, 220, "Pink"), misc: g(210, 186, 180, "Grey"),
    },
    sounds: { S: ["16", 300], A: ["12", 300], B: ["9", 220], byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 44, 41, 38, 35, 31],
    solidTop: true, tint: 0.4,
    swatch: ["#1e0608", "#ff463c", "#ffece2", "#ff963c"],
    tags: ["dark", "loud"],
    family: "loud",
  },
  ...EXCLUSIVE_LOOKS,
  ...PRO_LOOKS,
  ...MORE_LOOKS,
  ...THEME_LOOKS,
];

// ---------------------------------------------------------------------------------------------
// The 210 looks of looks-more.ts (generated from design/looks/palettes-*.txt): original palettes
// in seven families, each with a build of its own.
const STYLE_TAG = /%[HD]\d\b/g;
const HIGHLIGHT_TAG = /![a-z]+_[a-z0-9]+\b/g;
const RANK_TAG = /\+(?:rank|group):\S+/g;

/** Takes every `tag` out of a rule's comment, together with the spaces in front of it. */
function dropTags(s: string, tag: RegExp): string {
  let out = "";
  let last = 0;
  for (const m of s.matchAll(tag)) {
    out += s.slice(last, m.index).trimEnd();
    last = m.index + m[0].length;
  }
  return out + s.slice(last);
}

const hexRgb = (h: string): RGB => [Number.parseInt(h.slice(0, 2), 16), Number.parseInt(h.slice(2, 4), 16), Number.parseInt(h.slice(4, 6), 16)];
/** Ids of the generated looks: they are main filters on /filters but get no ready-made starter rows. */
export const GENERATED_LOOKS = new Set([...MORE_LOOK_ROWS.map((r) => r[0]), ...PRO_LOOKS.map((t) => t.id)]);
for (const [id, name, family, tagline, ink, paper, currency, unique, map, gem, gear, tags, spec, size, solidTop, tint, snd] of MORE_LOOK_ROWS) {
  const [frame, fill, text, beams, icons, ...flags] = spec.split(" ");
  const form = { frame, fill, text, beams, icons, ...(flags.includes("flare") ? { flare: true } : {}), ...(flags.includes("ghost") ? { ghost: true } : {}) } as Form;
  const [S, A, B, vS, vA, vB, bu, bm, bf] = snd.split(" ");
  const tagList = tags.split(",");
  const built = formWords(form).map((w, i) => (i ? w.charAt(0).toLowerCase() + w.slice(1) : w));
  TEMPLATES.push(fromPalette({
    id, name, family: family as Family, tagline,
    description: `${tagline}${built.length ? ` ${built.length > 1 ? `${built.slice(0, -1).join(", ")} and ${built[built.length - 1]}` : built[0]}.` : ""}`,
    ink: hexRgb(ink), paper: hexRgb(paper), ...(tagList.includes("light") ? { dark: [255, 252, 246] as RGB } : {}),
    hues: { currency: hexRgb(currency), unique: hexRgb(unique), map: hexRgb(map), gem: hexRgb(gem), gear: hexRgb(gear) },
    sounds: { S: [S, Number(vS)], A: [A, Number(vA)], B: B === "-" ? null : [B, Number(vB)], byGroup: { unique: bu, map: bm, fragment: bf } },
    sizes: SZ[size as keyof typeof SZ], solidTop: !!solidTop, tint, tags: tagList, form,
    ...(tagList.includes("quiet") ? { library: "hush" } : tagList.includes("loud") ? { library: "drums" } : {}),
  }));
}
for (const t of TEMPLATES) {
  if (FORMS[t.id]) t.form = F(FORMS[t.id]);
  if (SIZES[t.id]) t.sizes = SIZES[t.id];
}

export const templateById = (id: string | undefined) => TEMPLATES.find((t) => t.id === (id && id !== RETIRED_LOOK ? id : DEFAULT_TEMPLATE));

/** Options on top of a look (recipe.look). */
export interface LookOptions {
  /** Template id. Default: the signature look. */
  id?: string;
  /** quiet: sounds only on S. loud: sounds on S, A and B at full volume. */
  sounds?: "quiet" | "normal" | "loud";
  /** Beams only on S and A, no backgrounds below C. */
  minimal?: boolean;
  /** A sound pack (SOUND_PACKS) in place of the look's own sounds. */
  pack?: string;
  /**
   * The player's own alert picks, on top of the pack: by kind of drop ("currency") or by rank
   * ("S", "A", "B"); "1".."16" or "none". A kind beats a rank. (Turning every sound off is
   * recipe.global.noSounds; a single rule's sound is recipe.styles.)
   */
  alerts?: Partial<Record<(typeof ALERT_KEYS)[number], string>>;
  /** Alerts play from where the item dropped (PlayAlertSoundPositional). Default on; false plays them at the player. */
  positional?: boolean;
  /**
   * Our sound library pack (sound-library.ts) to play when the player has its files: a pack id,
   * or "none"/left out for the game's alerts only (the default: built-in sounds work everywhere,
   * consoles included).
   */
  library?: string;
}

/** The library pack that suits a look (the one suggested first; never on unless the player picks it). */
const FAMILY_LIBRARY: Record<string, string> = {
  signature: "forge", exclusive: "starfall", pro: "crystal", accessible: "glacier", quiet: "hush", dark: "crystal", bright: "herald", vivid: "coin",
  natural: "tide", loud: "drums", apps: "crystal", games: "coin",
  elements: "tide", gems: "crystal", skies: "glacier", wilds: "tide", myth: "herald", craft: "resonance", realms: "forge",
};
export const defaultLibrary = (t: TemplateLook) => t.library ?? FAMILY_LIBRARY[t.family] ?? "forge";
/** The library pack a filter plays (null: the game's alerts only). */
export function libraryOf(_t: TemplateLook, opts: LookOptions): string | null {
  if (!opts.library || opts.library === "none") return null;
  return libraryById(opts.library)?.id ?? null;
}
/** An alert pick (LookOptions.alerts value): "none", a game alert "1".."16", or a library sound "lib:<pack>:<slot>". */
export const ALERT_PICK = /^(none|[1-9]|1[0-6]|lib:[a-z]+:[a-z]+)$/;
export function parseLibPick(v: string | undefined): { pack: string; slot: SoundSlot } | null {
  const m = v ? /^lib:([a-z]+):([a-z]+)$/.exec(v) : null;
  return m && libraryById(m[1]) && (SOUND_SLOTS as readonly string[]).includes(m[2]) ? { pack: m[1], slot: m[2] as SoundSlot } : null;
}

// Every filter is one of the site's own looks. A recipe saved with a look that no longer exists
// (older ones could name another author's filter) is drawn in the signature look.
export const lookId = (o: LookOptions | undefined) => templateById(o?.id)?.id ?? DEFAULT_TEMPLATE;
export const isOriginalLook = (_o: LookOptions | undefined) => true;

// ---------------------------------------------------------------------------------------------
// Groups and ranks, read from the rule tags.

/** the rule style tag ("!currency_a") and importance tags ("%D7"), if the rule still has them. */
const styleTag = (rest: string) => /!([a-z]+)_([a-z0-9]+)/.exec(rest);

export function groupOf(b: Block): Group {
  const own = /\+group:([a-z]+)/.exec(b.rest) ?? HOUSE_HEADER.exec(b.rest);
  if (own?.[1] && own[1] in GROUP_SHAPE) return own[1] as Group;
  const st = styleTag(b.rest);
  const type = (b.type ?? "").toLowerCase();
  if (st?.[1] === "utility" && st[2] === "unknownitem") return "unknown";
  if (b.tier === "restex") return "unknown";
  if (/^gold/.test(type) || st?.[1] === "gold") return "gold";
  if (type.startsWith("uniques") || type.includes("lineage") || st?.[1] === "uniques") return "unique";
  if (/waystone|^maps?\b|maplike/.test(type) || st?.[1] === "maps") return "map";
  if (/splinter|fragment|xeno|verisium|legacytemp|miscmapitems/.test(type) || st?.[1] === "fragments" || st?.[1] === "xeno") return "fragment";
  if (/^gems/.test(type) || /^typebased$/.test(st?.[1] ?? "") && /gems/.test(st?.[2] ?? "")) return "gem";
  if (/sockets/.test(type)) return "socket";
  if (/^currency/.test(type) || st?.[1] === "currency") return "currency";
  if (/jewels|jewellery/.test(type) || /^jewel/.test(st?.[2] ?? "")) return "jewel";
  if (/flask|charm/.test(type) || /flask/.test(st?.[2] ?? "")) return "flask";
  if (/quest/.test(type) || /quest/.test(st?.[2] ?? "")) return "quest";
  if (/salvag|chancing|normalcraft|relics/.test(type) || st?.[1] === "itemproperty") return "craft";
  if (/^custom$/.test(type)) return "misc";
  if (st?.[1] === "exotics" || st?.[1] === "gear" || /rare|magic|leveling|exotic|^rr|^ut|endgame|decorators/.test(type)) return "gear";
  return "misc";
}

/**
 * How important a rule is: S (best) .. E, F for hidden. the base letter tiers keep their letter;
 * "!apex_stier" is S; otherwise his highlight level ("%D7", "%H8") gives the rank.
 */
export function rankOf(b: Block): Rank {
  const own = /\+rank:([SABCDEF])\b/.exec(b.rest)?.[1] ?? HOUSE_HEADER.exec(b.rest)?.[2];
  if (own) return own as Rank;
  if (b.action === "Hide") return "F";
  if (b.tier && /^[sabcde]$/.test(b.tier)) return b.tier.toUpperCase() as Rank;
  if (/!apex_stier\b/.test(b.rest)) return "S";
  const m = /%[HD](\d)/.exec(b.rest);
  if (m) {
    const n = Number(m[1]);
    return n >= 8 ? "A" : n === 7 ? "B" : n === 6 ? "C" : n === 5 ? "D" : "E";
  }
  // No tag: judge from the look the rule has.
  const has = (kw: string) => findLine(b, kw) >= 0;
  const effect = b.lines[findLine(b, "PlayEffect")] ?? "";
  if (has("PlayEffect") && !/Temp/.test(effect) && has("PlayAlertSound")) return "A";
  if (has("PlayEffect")) return "B";
  if (has("MinimapIcon")) return "C";
  return "D";
}

// ---------------------------------------------------------------------------------------------
// Drawing.

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const mix = (a: RGBA, b: RGBA, t: number, alpha = 255): RGBA => [clamp(a[0] + (b[0] - a[0]) * t), clamp(a[1] + (b[1] - a[1]) * t), clamp(a[2] + (b[2] - a[2]) * t), alpha];
const lighten = (c: RGBA, t: number): RGBA => mix(c, [255, 255, 255, 255], t);
const GREY: RGBA = [160, 160, 160, 255];

/** Relative brightness 0..1 (sRGB weights, good enough for labels). */
const bright = (c: RGBA) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
/** WCAG relative luminance and contrast ratio. */
const luminance = (c: RGBA) => {
  const f = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
};
export const contrast = (a: RGBA, b: RGBA) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** A see-through color as it shows over a ground color. */
const over = (c: RGBA, g: [number, number, number]): RGBA => { const a = c[3] / 255; return [clamp(c[0] * a + g[0] * (1 - a)), clamp(c[1] * a + g[1] * (1 - a)), clamp(c[2] * a + g[2] * (1 - a)), 255]; };
/** A look with light labels (Parchment): text goes dark instead of light. */
const isLight = (t: TemplateLook) => bright(t.ink) > 0.5;
/** Towards the readable side: lighter on dark labels, darker on light ones. */
const toward = (t: TemplateLook, c: RGBA, amount: number): RGBA => (isLight(t) ? mix(c, [0, 0, 0, 255], amount) : lighten(c, amount));
/** Text must stay readable: lift dark colors (e.g. a deep blue) towards white on dark labels, darken light ones on light labels. */
const readable = (c: RGBA, t?: TemplateLook): RGBA => {
  let x = c;
  if (t && isLight(t)) {
    for (let i = 0; i < 10 && bright(x) > 0.3; i++) x = mix(x, [0, 0, 0, 255], 0.15);
    return x;
  }
  for (let i = 0; i < 8 && bright(x) < 0.65; i++) x = lighten(x, 0.15);
  return x;
};

/** What a rule of this kind and rank plays with these options, for previews (null: silent). */
export function soundFor(opts: LookOptions | undefined, group: Group, rank: Rank): Sound | null {
  const t = templateById(lookId(opts))!;
  return lookFor(t, group, rank, opts ?? {}).sound ?? null;
}

/** The full look the template gives a (group, rank). Hidden rules get a small muted label (seen with "show hidden"). */
export function lookFor(t: TemplateLook, group: Group, rank: Rank, opts: LookOptions = {}): Style {
  const s = rawLook(t, group, rank, opts);
  // See-through text (ghost and least labels) keeps its alpha through the readability fixes below.
  const textAlpha = s.text?.[3] ?? 255;
  const solid = (rank === "S" && t.solidTop) || (rank === "A" && t.form?.fill === "solid" && !opts.minimal);
  // S labels on a solid color use the template's dark text; every other label is dark, so its text must be light enough.
  if (s.text && !solid) s.text = readable(s.text, t);
  // A solid label in a dark color gets light text instead.
  if (solid && bright(hueFor(t, group, rank)) < 0.4) s.text = bright(t.paper) > 0.5 ? t.paper : [255, 250, 240, 255];
  // Light labels must be solid, or the dark ground shows through and swallows the dark text.
  if (isLight(t) && s.bg) s.bg = [s.bg[0], s.bg[1], s.bg[2], 255];
  // Last check: text against its label must pass WCAG's 4.5:1 for normal text (on a dark ground
  // when the label is see-through). Solid top labels switch between the look's light and dark
  // text; the rest are nudged lighter (or darker, on light labels) until they pass.
  if (s.text && s.bg) {
    const bg = over(s.bg, [30, 30, 30]);
    if (contrast(s.text, bg) < 4.5) {
      if (rank === "S" || solid) {
        const pick = [t.paper, t.dark, [255, 255, 255, 255] as RGBA, [0, 0, 0, 255] as RGBA].find((c) => contrast(c, bg) >= 4.5);
        s.text = pick ?? s.text;
      } else {
        // Text towards the look's side (lighter on dark looks), then the label towards the look's ink.
        let x = s.text;
        for (let i = 0; i < 6 && contrast(x, bg) < 4.5; i++) x = toward(t, x, 0.2);
        let b = s.bg;
        for (let i = 0; i < 10 && contrast(x, over(b, [30, 30, 30])) < 4.5; i++) b = mix(b, t.ink, 0.15, b[3]);
        s.text = x;
        s.bg = b;
      }
    }
  }
  if (s.text && textAlpha < 255) s.text = [s.text[0], s.text[1], s.text[2], textAlpha];
  return s;
}

function rawLook(t: TemplateLook, group: Group, rank: Rank, opts: LookOptions): Style {
  const s = baseLook(t, group, rank, opts);
  const f = t.form;
  if (!f || rank === "F") return s;
  const { hue: h, beam } = groupLook(t, group, rank);
  const minimal = !!opts.minimal || t.tags.includes("minimal");
  const r = RANK_ORDER.indexOf(rank);
  // Frames
  if (rank !== "S") {
    if (f.frame === "bold" && r <= 4) s.border = r <= 2 ? h : mix(t.ink, h, 0.8);
    if (f.frame === "none") s.border = null;
    if (f.frame === "top" && r >= 2) s.border = null;
  }
  // Fills
  if (rank !== "S" && s.bg) {
    if (f.fill === "solid" && rank === "A" && !minimal) { s.bg = h; s.text = t.dark; s.border = isLight(t) ? t.ink : t.paper; }
    else if (f.fill === "solid" && rank === "B") s.bg = mix(t.ink, h, 0.55, 245);
    if (f.fill === "glass") s.bg = [s.bg[0], s.bg[1], s.bg[2], Math.min(s.bg[3], [255, 175, 150, 130, 110, 90][r])];
    if (f.fill === "ink") s.bg = [t.ink[0], t.ink[1], t.ink[2], s.bg[3]];
  }
  // Text
  if (f.text === "plain" && r >= 1 && r <= 3 && !(f.fill === "solid" && rank === "A")) s.text = r === 3 ? mix(t.paper, h, 0.25) : t.paper;
  // A label that lost both its color wash and its frame keeps its color in the text.
  if (r >= 1 && r <= 3 && !s.border && f.fill === "ink" && f.text === "plain") s.text = toward(t, h, 0.2);
  // Beams
  if (f.beams === "top" && r >= 1) s.effect = null;
  if (f.beams === "wide" && !minimal) {
    if (r === 1 || r === 2) s.effect = { color: beam, temp: false };
    if (r === 3) s.effect = { color: beam, temp: true };
  }
  // Flare: a burst of light as the drop lands, then out of the way. S keeps its standing beam.
  if (f.flare && (r === 1 || r === 2) && s.effect) s.effect = { ...s.effect, temp: true };
  // Ghost labels: lesser drops fade into the ground, so the good ones flash by contrast.
  if (f.ghost && r >= 3) {
    s.border = null;
    if (s.bg) s.bg = [s.bg[0], s.bg[1], s.bg[2], [0, 0, 0, 110, 80, 60][r]];
    if (s.text) s.text = [s.text[0], s.text[1], s.text[2], [255, 255, 255, 240, 220, 205][r]];
    if (r >= 4) s.dropSound = false;
  }
  // Map icons
  if (s.icon && group !== "unknown") {
    if (f.icons === "rank") s.icon = { ...s.icon, shape: RANK_SHAPE[rank] ?? s.icon.shape };
    if (f.icons === "dot") s.icon = { ...s.icon, shape: "Circle" };
    if (f.mark && rank === "S") s.icon = { size: 0, color: f.mark.color, shape: f.mark.shape };
    // The mark's shape in its color means "best drop" only: nothing else uses that pair.
    else if (f.mark && s.icon.shape === f.mark.shape && s.icon.color === f.mark.color) s.icon = { ...s.icon, color: s.icon.color === "Grey" ? "White" : "Grey" };
  }
  return s;
}

/** Color by value (Form.value): one color per rank, the same on label, beam and map icon. */
const VALUE_LOOK: Record<Rank, GroupLook> = {
  S: { hue: [255, 255, 255, 255], beam: "White" }, A: { hue: [255, 214, 64, 255], beam: "Yellow" }, B: { hue: [255, 142, 48, 255], beam: "Orange" },
  C: { hue: [206, 150, 96, 255], beam: "Brown" }, D: { hue: [170, 170, 176, 255], beam: "Grey" }, E: { hue: [150, 150, 156, 255], beam: "Grey" }, F: { hue: [130, 130, 130, 255], beam: "Grey" },
};
/** The color a look draws a (group, rank) in: the kind's color, or the rank's in looks where color shows value. */
export const groupLook = (t: TemplateLook, group: Group, rank: Rank): GroupLook => (t.form?.value && group !== "unknown" ? VALUE_LOOK[rank] : t.groups[group]);
export const hueFor = (t: TemplateLook, group: Group, rank: Rank): RGBA => groupLook(t, group, rank).hue;

function baseLook(t: TemplateLook, group: Group, rank: Rank, opts: LookOptions): Style {
  const gl = groupLook(t, group, rank);
  const h = gl.hue;
  const shape = GROUP_SHAPE[group];
  const quiet = opts.sounds === "quiet";
  // Warhorn is at full volume unless the player picks other sounds.
  const loud = opts.sounds === "loud" || (!opts.sounds && t.tags.includes("max-volume"));
  const minimal = !!opts.minimal || t.tags.includes("minimal");
  const table = soundPackById(opts.pack)?.sounds ?? t.sounds;
  const picked = (r: "S" | "A" | "B") => opts.alerts?.[group] ?? opts.alerts?.[r];
  const lib = libraryOf(t, opts);
  const sound = (r: "S" | "A" | "B"): Sound | null => {
    const s = table[r];
    const pick = picked(r);
    if (pick === "none") return null;
    const libPick = parseLibPick(pick);
    const vol = (r !== "S" ? table.vol?.[group] : undefined) ?? s?.[1] ?? (r === "S" ? 300 : r === "A" ? 220 : 140);
    // A library pick still needs a game alert under it, for players without the file.
    const id = (libPick ? null : pick) ?? (s ? (r !== "S" ? table.byGroup?.[group] ?? s[0] : s[0]) : libPick ? (r === "S" ? "16" : "9") : null);
    if (!id) return null;
    const file = libPick ? libraryFile(libPick.pack, libPick.slot) : lib && !/^([1-9]|1[0-6])$/.test(pick ?? "") ? libraryFile(lib, slotFor(group, r)) : undefined;
    return {
      id, vol: loud ? 300 : quiet ? Math.round(vol * 0.6) : vol,
      ...(opts.positional === false ? {} : { positional: true }),
      ...(file ? { file } : {}),
    };
  };
  switch (rank) {
    case "S":
      return {
        text: t.solidTop ? t.dark : t.paper,
        bg: t.solidTop ? h : mix(t.ink, h, 0.55),
        border: t.solidTop ? (isLight(t) ? t.ink : t.paper) : toward(t, h, 0.3),
        size: t.sizes[0],
        effect: { color: gl.beam, temp: false },
        icon: { size: 0, color: gl.beam, shape: group === "unknown" ? "Star" : shape },
        sound: sound("S"),
      };
    case "A":
      return {
        text: t.tint ? toward(t, h, 0.45) : t.paper,
        bg: mix(t.ink, h, t.tint ? Math.min(0.5, t.tint + 0.15) : 0),
        border: h,
        size: t.sizes[1],
        effect: { color: gl.beam, temp: minimal },
        icon: { size: 0, color: gl.beam, shape },
        // Unknown items always alert, even in quiet mode: nobody should miss a new kind of drop.
        sound: quiet && group !== "unknown" && !picked("A") ? null : sound("A"),
      };
    case "B":
      return {
        text: toward(t, h, 0.2),
        bg: mix(t.ink, h, t.tint, 240),
        border: mix(t.ink, h, 0.8),
        size: t.sizes[2],
        effect: minimal ? null : { color: gl.beam, temp: true },
        icon: { size: 1, color: gl.beam, shape },
        sound: !picked("B") && (quiet || (!loud && !table.wideB && !["currency", "unique", "map", "fragment", "unknown"].includes(group))) ? null : sound("B"),
      };
    case "C":
      return {
        text: h,
        bg: minimal ? mix(t.ink, h, 0, 150) : mix(t.ink, h, t.tint * 0.6, 220),
        border: mix(t.ink, h, 0.55),
        size: t.sizes[3],
        effect: null,
        icon: minimal ? null : { size: 2, color: gl.beam, shape },
        sound: null,
      };
    case "D":
      // A softer, part see-through frame: D labels sit back a little.
      return { text: mix(h, GREY, 0.3), bg: mix(t.ink, h, t.tint * 0.3, minimal ? 120 : 200), border: minimal ? null : mix(t.ink, h, 0.3, 200), size: t.sizes[4], effect: null, icon: null, sound: null };
    case "E":
      // The least drops: slightly see-through text, and they land without the game's clink.
      return { text: mix(h, GREY, 0.55, 230), bg: mix(t.ink, GREY, 0, minimal ? 100 : 170), border: null, size: t.sizes[5], effect: null, icon: null, sound: null, dropSound: false };
    default:
      return { text: mix(h, GREY, 0.7), bg: mix(t.ink, GREY, 0, 140), border: null, size: 18, effect: null, icon: null, sound: null };
  }
}

const SOUND_KWS = ["PlayAlertSound", "PlayAlertSoundPositional", "CustomAlertSound", "CustomAlertSoundOptional"];
const STYLE_KWS: Record<keyof Omit<Style, "hide">, string[]> = {
  text: ["SetTextColor"], border: ["SetBorderColor"], bg: ["SetBackgroundColor"], size: ["SetFontSize"],
  sound: SOUND_KWS, effect: ["PlayEffect"], icon: ["MinimapIcon"], dropSound: ["EnableDropSound", "DisableDropSound"],
  dropSoundIfAlert: ["EnableDropSoundIfAlertSound", "DisableDropSoundIfAlertSound"],
};
const STYLE_KEYS = Object.keys(STYLE_KWS) as (keyof typeof STYLE_KWS)[];

/** The game's rarity text colors. */
const RARITY_TEXT: Record<string, RGBA> = { Normal: [200, 200, 200, 255], Magic: [136, 136, 255, 255], Rare: [255, 255, 119, 255], Unique: [175, 96, 37, 255] };
const RARITY_GROUPS = new Set<Group>(["gear", "jewel", "craft", "flask", "misc"]);
/** The one rarity a rule is for ("Rarity Rare", "Rarity == Magic"), or null. */
function singleRarity(b: Block): string | null {
  const line = b.lines.find((l) => keyword(l) === "Rarity");
  const m = line ? /^Rarity\s+(?:==?\s+)?(Normal|Magic|Rare|Unique)\s*$/.exec(line.trim()) : null;
  return m ? m[1] : null;
}

/** Restyle one rule. */
function restyle(b: Block, t: TemplateLook, opts: LookOptions, looks: Map<string, Style>): void {
  const group = groupOf(b);
  const rank = rankOf(b);
  // The same group and rank always get the same look: work it out once per build.
  let look = looks.get(`${group}/${rank}`);
  if (!look) looks.set(`${group}/${rank}`, (look = lookFor(t, group, rank, opts)));
  // Each line's keyword, read once (this runs for every rule of every build).
  const first = new Map<string, string>();
  for (const l of b.lines) {
    const kw = keyword(l);
    if (!first.has(kw)) first.set(kw, l);
  }
  const cont = first.has("Continue");
  const change: Style = {};
  for (const k of STYLE_KEYS) {
    const want = look[k];
    let line: string | undefined;
    for (const kw of STYLE_KWS[k]) if ((line = first.get(kw)) !== undefined) break;
    if (line !== undefined) {
      // A beam that says "None", an icon of -1, or a disabled sound stays switched off.
      if (/^PlayEffect\s+None/.test(line) || /^MinimapIcon\s+-1/.test(line)) continue;
      if (k === "size" && want == null) continue;
      if (want === undefined) continue;
      // Decorator rules (Continue) mark things for later rules: keep what they set, in our colors
      // (the group's full color, whatever the rank, since marking is their whole job).
      if (cont && (k === "text" || k === "border")) {
        (change as Record<string, unknown>)[k] = k === "text" ? readable(toward(t, hueFor(t, group, rank), 0.2), t) : hueFor(t, group, rank);
        continue;
      }
      if (cont && want === null) {
        if (k === "effect") (change as Record<string, unknown>)[k] = { color: groupLook(t, group, rank).beam, temp: true };
        else if (k === "icon") (change as Record<string, unknown>)[k] = { size: 2, color: groupLook(t, group, rank).beam, shape: GROUP_SHAPE[group] };
        else if (k === "border") change.border = hueFor(t, group, rank);
        else if (k === "bg") change.bg = mix(t.ink, hueFor(t, group, rank), t.tint);
        else if (k === "sound") change.sound = null;
        continue;
      }
      (change as Record<string, unknown>)[k] = want;
    } else if (!cont && b.action === "Show" && want && (k === "effect" || k === "icon" || k === "sound")) {
      // The look wants a beam, map icon or alert the base rule doesn't have (top drops, a "wide
      // beams" look's lesser drops, or a label grown one rank up): add it, so the look shows in full.
      (change as Record<string, unknown>)[k] = want;
    } else if (!cont && b.action === "Show" && k === "dropSound" && want === false) {
      // Ghost labels: lesser drops land without the game's clink.
      change.dropSound = false;
    }
  }
  // A rule that plays our alert plays it clean, without the game's drop clink on top.
  const alerts = change.sound !== undefined ? !!change.sound : SOUND_KWS.some((kw) => first.has(kw));
  if (!cont && b.action === "Show" && alerts) change.dropSoundIfAlert = false;
  // Players read rarity from the text color before anything else (the game's own convention),
  // so gear rules for one rarity keep the game's rarity color, in the template's brightness.
  if (change.text && RARITY_GROUPS.has(group)) {
    const r = singleRarity(b);
    if (r) {
      const a = change.text[3];
      change.text = rank === "S" && t.solidTop ? change.text : readable(RARITY_TEXT[r], t);
      change.text = [change.text[0], change.text[1], change.text[2], a];
    }
  }
  applyStyle(b, change);
  // Our own tags in place of the base's style and highlight tags. $type/$tier stay: they are how
  // the editor, imports and other tools find a rule again.
  const header = b.rest.replace(HOUSE_HEADER, () => ` # $type->${b.type ?? ""} $tier->${b.tier ?? ""}`);
  const comment = dropTags(dropTags(dropTags(header, STYLE_TAG), HIGHLIGHT_TAG), RANK_TAG);
  b.rest = `${comment.trimEnd()} +rank:${rank} +group:${group}`;
  if (!/#/.test(b.rest)) b.rest = ` #${b.rest}`;
}

/**
 * The site's own extra rules (class presets, starter rules) set only what they are about, such as
 * a gold border. Everything else comes from the look, as for rare gear (rank B), so these labels
 * never fall back to the game's plain gray-on-black: text in the rarity's color, the look's label
 * fill and size. What the rule sets itself wins.
 */
export function fillRuleLook(b: Block, opts: LookOptions | undefined): void {
  if (b.action !== "Show" || findLine(b, "Continue") >= 0) return;
  const t = templateById(lookId(opts))!;
  const look = lookFor(t, "gear", "B", opts ?? {});
  const has = (kw: string) => findLine(b, kw) >= 0;
  const r = singleRarity(b);
  const change: Style = {};
  if (!has("SetTextColor")) change.text = r ? readable(RARITY_TEXT[r], t) : look.text;
  if (!has("SetBackgroundColor")) change.bg = look.bg;
  if (!has("SetBorderColor") && look.border) change.border = look.border;
  if (!has("SetFontSize")) change.size = look.size;
  applyStyle(b, change);
}

/** Kinds of drop whose labels grow in the campaign (Form.grow). Gear stays as it is: there's too much of it. */
const GROW_CAMPAIGN = new Set<Group>(["currency", "unique", "fragment", "gem", "socket", "jewel", "flask"]);
const RANK_UP: Partial<Record<Rank, Rank>> = { B: "A", C: "B", D: "C", E: "D" };

/**
 * Labels that grow with the moment (Form.grow): a copy of a rule, one rank up, placed just before
 * it with one extra condition, so the game picks the bigger look first when it applies:
 *   - currency stacks of 5 or more (10 or more below rank C);
 *   - waystones of tier 11 and up;
 *   - in the campaign (area level below the endgame's), for the kinds in GROW_CAMPAIGN.
 * Rules already about stack sizes, waystone tiers or area levels are left alone.
 */
function growCopies(nodes: Node[]): Node[] {
  const out: Node[] = [];
  for (const n of nodes) {
    if (n.kind !== "block" || n.action !== "Show" || n.type === "custom" || n.disabled || findLine(n, "Continue") >= 0) { out.push(n); continue; }
    const group = groupOf(n);
    const rank = rankOf(n);
    const up = RANK_UP[rank];
    const has = (kw: string) => findLine(n, kw) >= 0;
    const copy = (cond: string, why: string): Block => ({
      ...n, lines: [cond, ...n.lines], rest: `${dropTags(n.rest, RANK_TAG)} +rank:${up} +group:${group} grows: ${why}`,
    });
    if (up && group === "currency" && has("BaseType") && !has("StackSize")) out.push(copy(`StackSize >= ${rank === "B" || rank === "C" ? 5 : 10}`, "bigger stack"));
    if (up && group === "map" && !has("WaystoneTier") && /waystone/i.test(n.lines.join(" "))) out.push(copy("WaystoneTier >= 11", "high waystone"));
    if (up && GROW_CAMPAIGN.has(group) && !has("AreaLevel")) out.push(copy(`AreaLevel < ${ENDGAME_LEVEL}`, "campaign"));
    out.push(n);
  }
  return out;
}

/** Applies a look to every rule. */
export function applyTemplate(nodes: Node[], opts: LookOptions | undefined): void {
  const t = templateById(lookId(opts))!;
  if (t.form?.grow) {
    const grown = growCopies(nodes);
    nodes.splice(0, nodes.length, ...grown);
  }
  const looks = new Map<string, Style>();
  for (const n of nodes) if (n.kind === "block" && n.type !== "custom") restyle(n, t, opts ?? {}, looks);
}
