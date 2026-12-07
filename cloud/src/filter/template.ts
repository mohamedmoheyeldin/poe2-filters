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
import { findLine, keyword, type Block, type Node } from "./parse";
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
}

const g = (r: number, gg: number, b: number, beam: string): GroupLook => ({ hue: [r, gg, b, 255], beam });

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
  },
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
  const own = /\+group:([a-z]+)/.exec(b.rest);
  if (own && own[1] in GROUP_SHAPE) return own[1] as Group;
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
  const own = /\+rank:([SABCDEF])\b/.exec(b.rest);
  if (own) return own[1] as Rank;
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
/** Text on a dark label must stay readable: lift dark colours (e.g. a deep blue) towards white. */
const readable = (c: RGBA): RGBA => {
  let x = c;
  for (let i = 0; i < 8 && bright(x) < 0.65; i++) x = lighten(x, 0.15);
  return x;
};

/** The full look the template gives a (group, rank). Hidden rules get a small muted label (seen with "show hidden"). */
export function lookFor(t: TemplateLook, group: Group, rank: Rank, opts: LookOptions = {}): Style {
  const s = rawLook(t, group, rank, opts);
  // S labels on a solid colour use the template's dark text; every other label is dark, so its text must be light enough.
  if (s.text && !(rank === "S" && t.solidTop)) s.text = readable(s.text);
  // A solid label in a dark colour gets light text instead.
  if (rank === "S" && t.solidTop && bright(t.groups[group].hue) < 0.4) s.text = t.paper;
  return s;
}

function rawLook(t: TemplateLook, group: Group, rank: Rank, opts: LookOptions): Style {
  const gl = t.groups[group];
  const h = gl.hue;
  const shape = GROUP_SHAPE[group];
  const quiet = opts.sounds === "quiet";
  const loud = opts.sounds === "loud";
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
        border: t.solidTop ? t.paper : lighten(h, 0.3),
        size: t.sizes[0],
        effect: { color: gl.beam, temp: false },
        icon: { size: 0, color: gl.beam, shape: group === "unknown" ? "Star" : shape },
        sound: sound("S"),
      };
    case "A":
      return {
        text: t.tint ? lighten(h, 0.45) : t.paper,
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
        text: lighten(h, 0.2),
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
        (change as Record<string, unknown>)[k] = k === "text" ? lighten(t.groups[group].hue, 0.2) : t.groups[group].hue;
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
    if (r) change.text = rank === "S" && t.solidTop ? change.text : readable(RARITY_TEXT[r]);
  }
  applyStyle(b, change);
  // Our own tags in place of NeverSink's style and highlight tags. $type/$tier stay: they are how
  // the editor, imports and other tools find a rule again.
  const comment = b.rest.replace(/\s*%[HD]\d\b/g, "").replace(/\s*![a-z]+_[a-z0-9]+\b/g, "").replace(/\s*\+(rank|group):\S+/g, "");
  b.rest = `${comment.trimEnd()} +rank:${rank} +group:${group}`;
  if (!/#/.test(b.rest)) b.rest = ` #${b.rest}`;
}

/** Applies a look to every rule. NeverSink's look ("neversink") leaves the rules as they are. */
export function applyTemplate(nodes: Node[], opts: LookOptions | undefined): void {
  if (!isOriginalLook(opts)) return;
  const t = templateById(opts?.id)!;
  for (const n of nodes) if (n.kind === "block" && n.type !== "custom") restyle(n, t, opts ?? {});
}
