/**
 * poe2filters.com's own looks ("templates"). Every filter made on the site (editor filters, the
 * filters the site lists itself, community filters) is drawn with one of these unless the player
 * picks "NeverSink's original look".
 *
 * What comes from where, honestly:
 *   - Which items exist, the rules that find them and the tier each item is in: NeverSink's filter
 *     (MIT licence), re-read on every NeverSink release. Tiering data stays NeverSink's.
 *   - How everything looks and sounds: ours. Every colour, label size, beam, minimap icon and alert
 *     sound is replaced from the tables below, the rule tags are rewritten into our own vocabulary,
 *     and the file gets our own header, section layout, contents and credits (see finishFile).
 *
 * How a rule is restyled: each rule gets a *group* (currency, uniques, maps...) and a *rank*
 * (S best .. E least, F hidden) from NeverSink's tags, and the template decides the look for that
 * pair. Properties are only replaced where the rule already sets them (so rules that add a border
 * on top of an earlier match, with Continue, keep working); beams, icons and sounds are added to
 * S and A ranks and trimmed from the lowest ranks by the template's own rules.
 *
 * Pure: no DOM, shared by the Worker, the editor and the website.
 */
import { findLine, HOUSE_HEADER, keyword, type Block, type Node } from "./parse";
import { applyStyle, type RGBA, type Style } from "./style";

export const NEVERSINK_LOOK = "neversink";
export const DEFAULT_TEMPLATE = "ember";

export type Group =
  | "currency" | "gold" | "unique" | "map" | "fragment" | "gem" | "socket" | "gear" | "jewel" | "craft" | "flask" | "quest" | "unknown" | "misc";
export type Rank = "S" | "A" | "B" | "C" | "D" | "E" | "F";
export const RANK_ORDER: Rank[] = ["S", "A", "B", "C", "D", "E", "F"];

/** Our own minimap icon shape per group: the shape says what dropped, the colour how good it is. */
export const GROUP_SHAPE: Record<Group, string> = {
  currency: "Kite", gold: "Raindrop", unique: "UpsideDownHouse", map: "Triangle", fragment: "Moon", gem: "Pentagon",
  socket: "Pentagon", gear: "Hexagon", jewel: "Hexagon", craft: "Square", flask: "Raindrop", quest: "Star", unknown: "Star", misc: "Hexagon",
};

export const GROUP_NAMES: Record<Group, string> = {
  currency: "Currency", gold: "Gold", unique: "Uniques", map: "Waystones and maps", fragment: "Fragments, splinters and tablets", gem: "Gems",
  socket: "Runes and soul cores", gear: "Weapons and armour", jewel: "Jewels and jewellery", craft: "Crafting bases", flask: "Flasks and charms",
  quest: "Quest items", unknown: "Unknown items", misc: "Other",
};

interface GroupLook {
  /** Main colour of the group. */
  hue: RGBA;
  /** Beam and icon colour (the game's colour names). */
  beam: string;
}

/** Sounds: the alert (1-16) and volume per rank, and which groups sound at rank B. */
interface Sounds {
  S: [string, number];
  A: [string, number];
  B: [string, number] | null;
  /** Group-specific A-rank alerts, so currency and uniques can be told apart by ear. */
  byGroup?: Partial<Record<Group, string>>;
}

export interface TemplateLook {
  id: string;
  name: string;
  /** One line for pickers. */
  tagline: string;
  /** Who it's for. */
  description: string;
  /** Label background base (dark). */
  ink: RGBA;
  /** Light text colour. */
  paper: RGBA;
  /** Text on the brightest labels. */
  dark: RGBA;
  groups: Record<Group, GroupLook>;
  sounds: Sounds;
  /** Label size per rank, S..E (hidden rules stay small). */
  sizes: [number, number, number, number, number, number];
  /** Solid colour fill on S labels (true) or a dark label with a thick coloured frame (false). */
  solidTop: boolean;
  /** How strongly the group colour tints backgrounds (0..1). */
  tint: number;
  /** Shown as small swatches in pickers. */
  swatch: string[];
  /** Kind of look, for filtering lists. */
  tags: string[];
  /** Where pickers list it (see FAMILIES). */
  family: Family;
}

/** How pickers group the looks, in this order. */
export const FAMILIES = [
  { id: "signature", name: "Signature", text: "The poe2filters.com house looks." },
  { id: "dark", name: "Dark and moody", text: "Deep, rich labels that glow against the ground." },
  { id: "bright", name: "Bright and regal", text: "Light, warm and golden labels that feel like treasure." },
  { id: "vivid", name: "Vivid and neon", text: "Saturated colour for players who want drops to pop." },
  { id: "natural", name: "Earth and nature", text: "Woods, sand and harvest colours." },
  { id: "accessible", name: "Easy to see", text: "Colour-blind-safe palettes, high contrast and big text." },
  { id: "quiet", name: "Calm and quiet", text: "Fewer beams and sounds, so only great drops interrupt you." },
  { id: "loud", name: "Loud and bold", text: "Big labels, beams and full-volume alerts." },
] as const;
export type Family = (typeof FAMILIES)[number]["id"];

const g = (r: number, gg: number, b: number, beam: string): GroupLook => ({ hue: [r, gg, b, 255], beam });

// ---------------------------------------------------------------------------------------------
// More looks, from a short palette: any group not named gets a sensible colour, and beam and
// icon colours are picked from the game's colour names nearest to each group's colour.

type RGB = [number, number, number];
interface Palette {
  id: string; name: string; family: Family; tagline: string; description: string;
  ink: RGB; paper: RGB; dark?: RGB;
  hues: Partial<Record<Group, RGB>> & { currency: RGB; unique: RGB; map: RGB };
  sounds: Sounds; sizes?: TemplateLook["sizes"]; solidTop?: boolean; tint?: number; tags: string[];
  /** Override a group's beam colour name. */
  beams?: Partial<Record<Group, string>>;
}

const DEFAULT_HUES: Record<Group, RGB> = {
  currency: [255, 160, 60], gold: [246, 214, 110], unique: [236, 110, 60], map: [240, 236, 226], fragment: [222, 120, 190],
  gem: [96, 214, 200], socket: [204, 176, 134], gear: [124, 172, 255], jewel: [190, 140, 255], craft: [206, 200, 190],
  flask: [140, 220, 130], quest: [140, 236, 160], unknown: [255, 50, 215], misc: [190, 186, 176],
};

/** The game's beam/icon colour name nearest to a colour. */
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
    description: "Labels the colour of deep water, lit by bioluminescent aqua for currency and warm coral for uniques. Rich but restful.",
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
    description: "Bright and warm: solid gold and ivory top labels with dark text, honey-gold frames below. The brightest look we make, for dark maps.",
    ink: [40, 28, 6], paper: [255, 246, 220], dark: [30, 18, 0],
    hues: { currency: [255, 206, 60], unique: [255, 140, 50], map: [255, 246, 220], gem: [130, 230, 200], fragment: [255, 160, 200], gear: [150, 190, 255], gold: [255, 230, 120] },
    sounds: { S: ["16", 300], A: ["9", 250], B: ["11", 140], byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 43, 40, 37, 34, 31], tint: 0.34, tags: ["bright", "warm"],
  },
  {
    id: "parchment", name: "Parchment", family: "bright",
    tagline: "Light labels with ink-dark text, like an old map.",
    description: "Our only light look: cream parchment labels with dark ink text, and solid colour for the best drops. Stands out on dark, gloomy ground.",
    ink: [238, 226, 198], paper: [36, 24, 10], dark: [255, 250, 240],
    hues: { currency: [190, 96, 10], unique: [170, 40, 30], map: [50, 60, 110], gold: [160, 120, 10], gem: [20, 120, 110], fragment: [150, 40, 120], socket: [120, 90, 50], gear: [30, 80, 170], jewel: [110, 50, 170], craft: [96, 88, 78], flask: [40, 120, 40], quest: [30, 130, 60], unknown: [210, 0, 150], misc: [110, 100, 90] },
    beams: { map: "White", gold: "Yellow", craft: "Grey", misc: "Grey" },
    sounds: { S: ["16", 280], A: ["9", 220], B: ["11", 130], byGroup: { unique: "13", map: "7", fragment: "14" } },
    tint: 0.18, tags: ["light", "warm"],
  },
  {
    id: "petal", name: "Petalfall", family: "bright",
    tagline: "Soft blossom pink, cream and plum.",
    description: "Gentle and pretty: dusky plum labels with blossom pink, cream and soft gold. Calm colours that still make the best drops pop.",
    ink: [36, 14, 28], paper: [255, 236, 244],
    hues: { currency: [255, 150, 200], unique: [255, 170, 110], map: [255, 236, 244], gem: [150, 230, 220], fragment: [220, 160, 255], gear: [170, 180, 255], jewel: [230, 150, 255], gold: [255, 220, 150], flask: [180, 230, 170] },
    sounds: { S: ["15", 260], A: ["3", 200], B: ["10", 110], byGroup: { unique: "1", map: "5", fragment: "14" } },
    tint: 0.36, tags: ["soft", "warm"],
  },
  // Vivid and neon
  {
    id: "neon", name: "Neon Rift", family: "vivid",
    tagline: "Synthwave magenta and cyan on near-black.",
    description: "Loud colour, clean shapes: hot magenta currency, cyan maps, sunset orange uniques on near-black. Every tier is a different neon.",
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
    description: "Electric: slate-grey storm labels, lightning yellow for currency and electric blue for maps, with flashes of orange for uniques.",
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
    description: "Cosy autumn colours: dark bark labels, amber currency, rust-red uniques and olive maps. Warm without being loud.",
    ink: [24, 16, 8], paper: [255, 236, 206],
    hues: { currency: [255, 170, 60], unique: [214, 80, 40], map: [200, 210, 120], gem: [110, 200, 170], fragment: [210, 120, 150], gear: [130, 160, 210], gold: [240, 200, 90], flask: [170, 200, 100] },
    sounds: { S: ["13", 280], A: ["4", 210], B: ["8", 120], byGroup: { unique: "11", map: "2", fragment: "5" } },
    tint: 0.34, tags: ["warm", "natural", "calm"],
  },
  // Easy to see
  {
    id: "tritan", name: "Clear Sight Blue-Yellow", family: "accessible",
    tagline: "Safe for blue-yellow colour blindness (tritanopia).",
    description: "High contrast without relying on blue against yellow or green: red, pink, teal and white carry the meaning, and every group has its own map icon shape.",
    ink: [0, 0, 0], paper: [255, 255, 255], dark: [0, 0, 0],
    hues: { currency: [255, 70, 70], gold: [255, 150, 150], unique: [255, 120, 200], map: [255, 255, 255], fragment: [200, 80, 160], gem: [0, 190, 190], socket: [0, 160, 170], gear: [0, 200, 200], jewel: [230, 110, 190], craft: [200, 200, 200], flask: [0, 170, 170], quest: [255, 255, 255], unknown: [255, 40, 40], misc: [190, 190, 190] },
    sounds: { S: ["16", 300], A: ["9", 260], B: ["11", 160], byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 44, 42, 39, 36, 34], tint: 0, tags: ["accessible", "high-contrast", "colour-blind"],
  },
  {
    id: "mono", name: "Monochrome", family: "accessible",
    tagline: "No colour at all: brightness, size and icon shape do the work.",
    description: "For full colour blindness or anyone who wants a clean screen: only black, greys and white. Better drops are brighter and bigger, and every group has its own map icon shape.",
    ink: [0, 0, 0], paper: [255, 255, 255], dark: [0, 0, 0],
    hues: { currency: [255, 255, 255], gold: [214, 214, 214], unique: [236, 236, 236], map: [246, 246, 246], fragment: [224, 224, 224], gem: [220, 220, 220], socket: [200, 200, 200], gear: [210, 210, 210], jewel: [220, 220, 220], craft: [190, 190, 190], flask: [200, 200, 200], quest: [255, 255, 255], unknown: [255, 255, 255], misc: [180, 180, 180] },
    sounds: { S: ["16", 300], A: ["9", 250], B: ["11", 150], byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 43, 40, 37, 34, 31], tint: 0.1, tags: ["accessible", "high-contrast", "colour-blind", "monochrome"],
  },
  {
    id: "bigprint", name: "Big Print", family: "accessible",
    tagline: "Every label large and bold, for low vision, TVs and 4K screens.",
    description: "Readability first: the smallest shown label is size 38, text is bright on solid black, and colours are strong and simple.",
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
    description: "For players who never want to miss anything: big solid-colour labels on the top two ranks, beams on everything worth a look and full-volume alerts down to rank B.",
    ink: [20, 8, 0], paper: [255, 244, 230], dark: [20, 6, 0],
    hues: { currency: [255, 120, 0], unique: [255, 40, 40], map: [255, 244, 230], gem: [0, 230, 200], fragment: [255, 60, 200], gear: [60, 140, 255], jewel: [190, 90, 255], gold: [255, 220, 0] },
    sounds: { S: ["16", 300], A: ["12", 300], B: ["9", 260], byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 45, 43, 40, 36, 32], tint: 0.5, tags: ["loud", "dark", "max-volume"],
  },
  {
    id: "broadcast", name: "Broadcast", family: "loud",
    tagline: "Made for streams and videos: bold, solid labels that survive compression.",
    description: "Labels that stay readable on a compressed stream: strong solid colours, no see-through backgrounds, larger text and clear alerts your viewers will hear.",
    ink: [14, 14, 18], paper: [255, 255, 255], dark: [10, 10, 14],
    hues: { currency: [255, 170, 0], unique: [255, 80, 60], map: [255, 255, 255], gem: [0, 220, 220], fragment: [255, 90, 210], gear: [70, 150, 255], jewel: [180, 110, 255], gold: [255, 220, 40] },
    sounds: { S: ["16", 300], A: ["9", 280], B: ["11", 180], byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 44, 42, 40, 37, 34], tint: 0.4, tags: ["loud", "streaming", "high-contrast"],
  },
] satisfies Palette[]).map(fromPalette);

export const TEMPLATES: TemplateLook[] = [
  {
    id: "ember",
    name: "Emberforge",
    tagline: "Warm charcoal labels with ember and gold accents. The poe2filters.com signature look.",
    description: "Our house style: dark, warm labels that stay readable on every ground, with gold and ember highlights for the drops that matter.",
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
    tagline: "High contrast and colour-blind friendly. Shapes and sizes carry the meaning.",
    description: "Built for readability: pure black labels, a colour-blind-safe palette, bigger text, and every group with its own map icon shape, so nothing depends on telling red from green.",
    ink: [0, 0, 0, 255], paper: [255, 255, 255, 255], dark: [0, 0, 0, 255],
    groups: {
      // Okabe-Ito colour-blind-safe palette.
      currency: g(240, 228, 66, "Yellow"), gold: g(240, 228, 66, "Yellow"), unique: g(230, 159, 0, "Orange"), map: g(255, 255, 255, "White"),
      fragment: g(204, 121, 167, "Pink"), gem: g(86, 180, 233, "Cyan"), socket: g(86, 180, 233, "Blue"), gear: g(0, 114, 178, "Blue"),
      jewel: g(204, 121, 167, "Purple"), craft: g(200, 200, 200, "Grey"), flask: g(0, 158, 115, "Green"), quest: g(0, 158, 115, "Green"),
      unknown: g(213, 94, 0, "Orange"), misc: g(190, 190, 190, "Grey"),
    },
    sounds: { S: ["16", 300], A: ["9", 260], B: ["11", 160], byGroup: { unique: "13", map: "7", fragment: "14" } },
    sizes: [45, 44, 42, 39, 36, 34],
    solidTop: true, tint: 0,
    swatch: ["#000000", "#f0e442", "#56b4e9", "#e69f00"],
    tags: ["accessible", "high-contrast", "colour-blind"],
    family: "accessible",
  },
  {
    id: "ashen",
    name: "Ashen Minimal",
    tagline: "Quiet, see-through labels. Only the best drops get colour, beams and sound.",
    description: "Minimal on purpose: most labels are soft grey on a see-through background with no beam or sound, so the screen stays calm and the few great drops really stand out.",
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
  ...MORE_LOOKS,
];

export const templateById = (id: string | undefined) => TEMPLATES.find((t) => t.id === (id || DEFAULT_TEMPLATE));

/** Options on top of a look (recipe.look). */
export interface LookOptions {
  /** Template id, or "neversink" for NeverSink's original look. Default: the signature look. */
  id?: string;
  /** quiet: sounds only on S. loud: sounds on S, A and B at full volume. */
  sounds?: "quiet" | "normal" | "loud";
  /** Beams only on S and A, no backgrounds below C. */
  minimal?: boolean;
}

export const lookId = (o: LookOptions | undefined) => (o?.id === NEVERSINK_LOOK ? NEVERSINK_LOOK : templateById(o?.id)?.id ?? DEFAULT_TEMPLATE);
export const isOriginalLook = (o: LookOptions | undefined) => lookId(o) !== NEVERSINK_LOOK;

// ---------------------------------------------------------------------------------------------
// Groups and ranks, read from NeverSink's tags.

/** NeverSink's style tag ("!currency_a") and importance tags ("%D7"), if the rule still has them. */
const styleTag = (rest: string) => /!([a-z]+)_([a-z0-9]+)/.exec(rest);

export function groupOf(b: Block): Group {
  const own = /\+group:([a-z]+)/.exec(b.rest) ?? HOUSE_HEADER.exec(b.rest);
  if (own?.[1] && own[1] in GROUP_SHAPE) return own[1] as Group;
  const st = styleTag(b.rest);
  const type = (b.type ?? "").toLowerCase();
  if (st?.[1] === "utility" && st[2] === "unknownitem") return "unknown";
  if (b.tier === "restex") return "unknown";
  if (/^gold/.test(type) || st?.[1] === "gold") return "gold";
  if (/^uniques|lineage/.test(type) || st?.[1] === "uniques") return "unique";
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
 * How important a rule is: S (best) .. E, F for hidden. NeverSink's letter tiers keep their letter;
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
  // No tag: judge from the look NeverSink gave it.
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
/** A see-through colour as it shows over a ground colour. */
const over = (c: RGBA, g: [number, number, number]): RGBA => { const a = c[3] / 255; return [clamp(c[0] * a + g[0] * (1 - a)), clamp(c[1] * a + g[1] * (1 - a)), clamp(c[2] * a + g[2] * (1 - a)), 255]; };
/** A look with light labels (Parchment): text goes dark instead of light. */
const isLight = (t: TemplateLook) => bright(t.ink) > 0.5;
/** Towards the readable side: lighter on dark labels, darker on light ones. */
const toward = (t: TemplateLook, c: RGBA, amount: number): RGBA => (isLight(t) ? mix(c, [0, 0, 0, 255], amount) : lighten(c, amount));
/** Text must stay readable: lift dark colours (e.g. a deep blue) towards white on dark labels, darken light ones on light labels. */
const readable = (c: RGBA, t?: TemplateLook): RGBA => {
  let x = c;
  if (t && isLight(t)) {
    for (let i = 0; i < 10 && bright(x) > 0.3; i++) x = mix(x, [0, 0, 0, 255], 0.15);
    return x;
  }
  for (let i = 0; i < 8 && bright(x) < 0.65; i++) x = lighten(x, 0.15);
  return x;
};

/** The full look the template gives a (group, rank). Hidden rules get a small muted label (seen with "show hidden"). */
export function lookFor(t: TemplateLook, group: Group, rank: Rank, opts: LookOptions = {}): Style {
  const s = rawLook(t, group, rank, opts);
  // S labels on a solid colour use the template's dark text; every other label is dark, so its text must be light enough.
  if (s.text && !(rank === "S" && t.solidTop)) s.text = readable(s.text, t);
  // A solid label in a dark colour gets light text instead.
  if (rank === "S" && t.solidTop && bright(t.groups[group].hue) < 0.4) s.text = bright(t.paper) > 0.5 ? t.paper : [255, 250, 240, 255];
  // Light labels must be solid, or the dark ground shows through and swallows the dark text.
  if (isLight(t) && s.bg) s.bg = [s.bg[0], s.bg[1], s.bg[2], 255];
  // Last check: text against its label must pass WCAG's 4.5:1 for normal text (on a dark ground
  // when the label is see-through). Solid top labels switch between the look's light and dark
  // text; the rest are nudged lighter (or darker, on light labels) until they pass.
  if (s.text && s.bg) {
    const bg = over(s.bg, [30, 30, 30]);
    if (contrast(s.text, bg) < 4.5) {
      if (rank === "S") {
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
  return s;
}

function rawLook(t: TemplateLook, group: Group, rank: Rank, opts: LookOptions): Style {
  const gl = t.groups[group];
  const h = gl.hue;
  const shape = GROUP_SHAPE[group];
  const quiet = opts.sounds === "quiet";
  // Warhorn is at full volume unless the player picks other sounds.
  const loud = opts.sounds === "loud" || (!opts.sounds && t.tags.includes("max-volume"));
  const minimal = !!opts.minimal || t.tags.includes("minimal");
  const sound = (r: "S" | "A" | "B") => {
    const s = r === "S" ? t.sounds.S : r === "A" ? t.sounds.A : t.sounds.B;
    if (!s) return null;
    const id = r === "A" ? t.sounds.byGroup?.[group] ?? s[0] : s[0];
    return { id, vol: loud ? 300 : quiet ? Math.round(s[1] * 0.6) : s[1] };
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
        sound: quiet && group !== "unknown" ? null : sound("A"),
      };
    case "B":
      return {
        text: toward(t, h, 0.2),
        bg: mix(t.ink, h, t.tint, 240),
        border: mix(t.ink, h, 0.8),
        size: t.sizes[2],
        effect: minimal ? null : { color: gl.beam, temp: true },
        icon: { size: 1, color: gl.beam, shape },
        sound: quiet || (!loud && !["currency", "unique", "map", "fragment", "unknown"].includes(group)) ? null : sound("B"),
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
      return { text: mix(h, GREY, 0.3), bg: mix(t.ink, h, t.tint * 0.3, minimal ? 120 : 200), border: minimal ? null : mix(t.ink, h, 0.3), size: t.sizes[4], effect: null, icon: null, sound: null };
    case "E":
      return { text: mix(h, GREY, 0.55), bg: mix(t.ink, GREY, 0, minimal ? 100 : 170), border: null, size: t.sizes[5], effect: null, icon: null, sound: null };
    default:
      return { text: mix(h, GREY, 0.7), bg: mix(t.ink, GREY, 0, 140), border: null, size: 18, effect: null, icon: null, sound: null };
  }
}

const SOUND_KWS = ["PlayAlertSound", "PlayAlertSoundPositional", "CustomAlertSound", "CustomAlertSoundOptional"];
const STYLE_KWS: Record<keyof Omit<Style, "hide">, string[]> = {
  text: ["SetTextColor"], border: ["SetBorderColor"], bg: ["SetBackgroundColor"], size: ["SetFontSize"],
  sound: SOUND_KWS, effect: ["PlayEffect"], icon: ["MinimapIcon"],
};
const has = (b: Block, kws: string[]) => b.lines.some((l) => kws.includes(keyword(l)));

/** The game's rarity text colours. */
const RARITY_TEXT: Record<string, RGBA> = { Normal: [200, 200, 200, 255], Magic: [136, 136, 255, 255], Rare: [255, 255, 119, 255], Unique: [175, 96, 37, 255] };
const RARITY_GROUPS = new Set<Group>(["gear", "jewel", "craft", "flask", "misc"]);
/** The one rarity a rule is for ("Rarity Rare", "Rarity == Magic"), or null. */
function singleRarity(b: Block): string | null {
  const line = b.lines.find((l) => keyword(l) === "Rarity");
  const m = line ? /^Rarity\s+(?:==?\s+)?(Normal|Magic|Rare|Unique)\s*$/.exec(line.trim()) : null;
  return m ? m[1] : null;
}

/** Restyle one rule. */
function restyle(b: Block, t: TemplateLook, opts: LookOptions): void {
  const group = groupOf(b);
  const rank = rankOf(b);
  const look = lookFor(t, group, rank, opts);
  const cont = findLine(b, "Continue") >= 0;
  const change: Style = {};
  for (const k of Object.keys(STYLE_KWS) as (keyof typeof STYLE_KWS)[]) {
    const present = has(b, STYLE_KWS[k]);
    const want = look[k];
    if (present) {
      // A beam that says "None", an icon of -1, or a disabled sound stays switched off.
      const line = b.lines.find((l) => STYLE_KWS[k].includes(keyword(l))) ?? "";
      if (/^PlayEffect\s+None/.test(line) || /^MinimapIcon\s+-1/.test(line)) continue;
      if (k === "size" && want == null) continue;
      if (want === undefined) continue;
      // Decorator rules (Continue) mark things for later rules: keep what they set, in our colours
      // (the group's full colour, whatever the rank, since marking is their whole job).
      if (cont && (k === "text" || k === "border")) {
        (change as Record<string, unknown>)[k] = k === "text" ? readable(toward(t, t.groups[group].hue, 0.2), t) : t.groups[group].hue;
        continue;
      }
      if (cont && want === null) {
        if (k === "effect") (change as Record<string, unknown>)[k] = { color: t.groups[group].beam, temp: true };
        else if (k === "icon") (change as Record<string, unknown>)[k] = { size: 2, color: t.groups[group].beam, shape: GROUP_SHAPE[group] };
        else if (k === "border") change.border = t.groups[group].hue;
        else if (k === "bg") change.bg = mix(t.ink, t.groups[group].hue, t.tint);
        else if (k === "sound") change.sound = null;
        continue;
      }
      (change as Record<string, unknown>)[k] = want;
    } else if (!cont && b.action === "Show" && (rank === "S" || rank === "A") && want && (k === "effect" || k === "icon" || k === "sound")) {
      (change as Record<string, unknown>)[k] = want;
    }
  }
  // Players read rarity from the text colour before anything else (the game's own convention),
  // so gear rules for one rarity keep the game's rarity colour, in the template's brightness.
  if (change.text && RARITY_GROUPS.has(group)) {
    const r = singleRarity(b);
    if (r) change.text = rank === "S" && t.solidTop ? change.text : readable(RARITY_TEXT[r], t);
  }
  applyStyle(b, change);
  // Our own tags in place of NeverSink's style and highlight tags. $type/$tier stay: they are how
  // the editor, imports and other tools find a rule again.
  const comment = b.rest.replace(HOUSE_HEADER, () => ` # $type->${b.type ?? ""} $tier->${b.tier ?? ""}`).replace(/\s*%[HD]\d\b/g, "").replace(/\s*![a-z]+_[a-z0-9]+\b/g, "").replace(/\s*\+(rank|group):\S+/g, "");
  b.rest = `${comment.trimEnd()} +rank:${rank} +group:${group}`;
  if (!/#/.test(b.rest)) b.rest = ` #${b.rest}`;
}

/** Applies a look to every rule. NeverSink's look ("neversink") leaves the rules as they are. */
export function applyTemplate(nodes: Node[], opts: LookOptions | undefined): void {
  if (!isOriginalLook(opts)) return;
  const t = templateById(opts?.id)!;
  for (const n of nodes) if (n.kind === "block" && n.type !== "custom") restyle(n, t, opts ?? {});
}
