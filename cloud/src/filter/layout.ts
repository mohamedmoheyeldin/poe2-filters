/**
 * The file layout of filters drawn with a poe2filters.com look (template.ts): our own header,
 * section banners, contents list and credits, in place of NeverSink's header, table of contents,
 * banners, waypoints and notes. Rules (blocks) are not touched here.
 *
 *   #::::::::  header (name, version, look, strictness, where the item tiers come from)
 *   #:: 01 :: Gold                      <- section banners (sectionOf reads both formats)
 *   #   -- 01.1 -- Sub section
 *   ...rules...
 *   #:: CREDITS                          <- NeverSink's MIT notice for the tiering data
 */
import { DEFAULT_FILTER_VERSION, neverSinkField, neverSinkHeaderEnd, NEVERSINK_MIT, oneLine, SITE, type FilterMeta } from "./header";
import type { Node } from "./parse";
import { STRICTNESS, STRICTNESS_NAMES } from "../shared/lists";
import { ALERT_KEYS, ALERT_PICK, libraryOf, soundPackById, templateById, type LookOptions, type TemplateLook } from "./template";
import { libraryById } from "./sound-library";
import { pricesLabel, type PriceSheet } from "./prices";

export const BAR = "#::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::";

/** A section banner line, in NeverSink's format or ours: level 1 (section) or 2 (sub-section). */
export function sectionOf(text: string): { level: 1 | 2; num: string; title: string } | null {
  let m = /^#:: (\d+) :: (.+)$/.exec(text);
  if (m) return { level: 1, num: m[1], title: m[2].trim() };
  m = /^#\s+-- (\d+\.\d+) -- (.+)$/.exec(text);
  if (m) return { level: 2, num: m[1], title: m[2].trim() };
  m = /^#\s*\[\[(\d+)\]\]\s*(.+)$/.exec(text);
  if (m) return { level: 1, num: m[1], title: m[2].trim() };
  m = /^#\s*\[(\d+)\]\s*(.+)$/.exec(text);
  if (m) return { level: 2, num: m[1], title: m[2].trim() };
  return null;
}

/** Our names for NeverSink's sections (first match wins); anything else keeps a tidied name. */
const SECTION_NAMES: [RegExp, string][] = [
  [/override/i, "Player overrides"],
  [/^gold/i, "Gold"],
  [/exotic bases/i, "Special bases"],
  [/exceptional items/i, "Exceptional items"],
  [/recombinator|identified mods/i, "Identified items worth a look"],
  [/rare item decorators/i, "Rare item markers"],
  [/normal, magic, rare hiding/i, "Clean-up: hide rules"],
  [/economy crafting/i, "Valuable crafting bases"],
  [/unidentified mod tier/i, "Rares with high mod tiers"],
  [/endgame flasks/i, "Flasks (endgame)"],
  [/endgame charms/i, "Charms (endgame)"],
  [/normal and magic items: endgame/i, "Normal and magic gear (endgame)"],
  [/hide layer 1/i, "Clean-up: normal and magic gear"],
  [/conditional hide/i, "Clean-up: conditional hiding"],
  [/rare - jewellery/i, "Rare jewelry (endgame)"],
  [/rare - gear/i, "Rare gear (endgame)"],
  [/untiered rare/i, "Other rares"],
  [/hide layer 2/i, "Clean-up: rare gear"],
  [/new league unknown/i, "New and unknown items"],
  [/socketables|runes/i, "Runes and soul cores"],
  [/^jewels/i, "Jewels"],
  [/relics/i, "Relics"],
  [/gems/i, "Gems"],
  [/normal waystone progression/i, "Waystone progression"],
  [/waystones/i, "Waystones"],
  [/leveling currencies/i, "Currency for leveling"],
  [/regular currency/i, "Currency"],
  [/currency - special/i, "Special currency"],
  [/misc map like/i, "Map-like items"],
  [/^uniques/i, "Uniques"],
  [/splinters|tablets|fragments/i, "Fragments, splinters and tablets"],
  [/misc map items/i, "Other map items"],
  [/remaining currency/i, "Other currency"],
  [/leveling - salvag/i, "Leveling: salvage"],
  [/outdated leveling flasks/i, "Leveling: old flasks"],
  [/life mana flasks/i, "Leveling: flasks and charms"],
  [/leveling - rules/i, "Leveling: rares"],
  [/leveling - useful/i, "Leveling: normal and magic gear"],
];

const tidy = (s: string) => {
  const t = oneLine(s.replace(/\s+/g, " "), 70);
  return t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t;
};
export const ourSectionName = (title: string) => SECTION_NAMES.find(([re]) => re.test(title))?.[1] ?? tidy(title);

const raw = (text: string): Node => ({ kind: "raw", text });
const isBar = (n: Node | undefined) => n?.kind === "raw" && /^#[=-]{10,}\s*$/.test(n.text);

/**
 * Rewrites NeverSink's file layout into ours: drops his header, table of contents, banners,
 * waypoints, notes and commented-out rules, and writes our banners. Returns the body (no header)
 * and the sections, for the contents list.
 */
export function layoutBody(nodes: Node[]): { body: Node[]; sections: { num: string; title: string }[]; header: string } {
  const end = neverSinkHeaderEnd(nodes);
  const header = end > 0 ? nodes.slice(0, end).map((n) => (n as { text: string }).text).join("\n") : "";
  const src = end > 0 ? nodes.slice(end) : nodes;
  const out: Node[] = [];
  const sections: { num: string; title: string }[] = [];
  let sec = 0;
  let sub = 0;
  let inToc = false;
  for (let i = 0; i < src.length; i++) {
    const n = src[i];
    if (n.kind === "block") {
      inToc = false;
      out.push(n);
      continue;
    }
    const text = n.text;
    if (text.trim() === "") {
      inToc = false;
      if (out.length && !(out[out.length - 1].kind === "raw" && (out[out.length - 1] as { text: string }).text === "")) out.push(raw(""));
      continue;
    }
    if (!text.startsWith("#")) {
      out.push(n);
      continue;
    }
    if (isBar(n)) continue;
    if (/^#\s*\[WELCOME\]/i.test(text) || /TABLE OF CONTENTS/i.test(text)) {
      inToc = true;
      continue;
    }
    if (inToc) continue;
    const s = sectionOf(text);
    // A real banner sits between bars; a "# [1234]" line elsewhere is just a note.
    const banner = s && (isBar(src[i - 1]) || isBar(src[i + 1]));
    if (s && banner && s.level === 1) {
      sec++;
      sub = 0;
      const num = String(sec).padStart(2, "0");
      const title = ourSectionName(s.title);
      sections.push({ num, title });
      if (out.length && (out[out.length - 1] as { text?: string }).text !== "") out.push(raw(""));
      out.push(raw(BAR), raw(`#:: ${num} :: ${title}`), raw(BAR), raw(""));
      continue;
    }
    if (s && banner && s.level === 2) {
      sub++;
      out.push(raw(`#   -- ${String(Math.max(sec, 1)).padStart(2, "0")}.${sub} -- ${tidy(s.title)}`), raw(""));
      continue;
    }
    // Waypoints, notes and NeverSink's commented-out optional rules: not part of our file.
  }
  // No blank line pairs left over, and none at the very start.
  const body = out.filter((n, i) => !(n.kind === "raw" && n.text === "" && (i === 0 || (out[i - 1].kind === "raw" && (out[i - 1] as { text: string }).text === ""))));
  return { body, sections, header };
}

export interface HeaderInfo {
  name?: string;
  meta?: FilterMeta;
  look?: LookOptions;
  /** NeverSink's header (for his version, strictness and style). */
  nsHeader: string;
  sections: { num: string; title: string }[];
  /** Live prices used for the currency tiers, if any. */
  prices?: PriceSheet | null;
}

const strictnessName = (type: string) => {
  const n = Number(/^(\d+)/.exec(type)?.[1]);
  return Number.isInteger(n) && STRICTNESS[n] ? STRICTNESS_NAMES[STRICTNESS[n]] : oneLine(type, 30);
};

/** Our header, for filters drawn with a poe2filters.com look. */
export function originalHeader(h: HeaderInfo): Node[] {
  const t = templateById(h.look?.id)!;
  const title = oneLine(h.name || "My filter", 64) || "My filter";
  const meta = h.meta ?? {};
  const version = oneLine(meta.version || DEFAULT_FILTER_VERSION, 20) || DEFAULT_FILTER_VERSION;
  const coauthor = oneLine(meta.coauthor ?? "", 40);
  const description = oneLine(meta.description ?? "", 200);
  const type = neverSinkField(h.nsHeader, "TYPE");
  const style = neverSinkField(h.nsHeader, "STYLE") || "DEFAULT";
  const nsVersion = neverSinkField(h.nsHeader, "VERSION");
  const pack = soundPackById(h.look?.pack);
  const extras = [h.look?.minimal ? "minimal" : "", h.look?.sounds && h.look.sounds !== "normal" ? `${h.look.sounds} sounds` : "", pack ? `${pack.name} sounds` : "", h.look?.alerts && Object.keys(h.look.alerts).length ? "own alert picks" : ""].filter(Boolean).join(", ");
  const lines = [
    BAR,
    "#::",
    `#::   ${title.toUpperCase()}`,
    "#::   a Path of Exile 2 loot filter from poe2filters.com",
    "#::",
    BAR,
    "#",
    `#  filter ......... ${title}`,
    `#  version ........ ${version}`,
    `#  made by ........ poe2filters.com${coauthor ? ` with ${coauthor}` : ""}`,
    `#  look ........... ${t.name}${extras ? ` (${extras})` : ""}, an original poe2filters.com look [look:${lookMarker(h.look)}]`,
    ...soundsLines(t, h.look),
    ...(type ? [`#  strictness ..... ${strictnessName(type)}`] : []),
    ...(h.prices ? [`#  currency ....... sorted by live trade prices (${oneLine(pricesLabel(h.prices), 60)})`] : []),
    `#  item tiers ..... NeverSink's loot filter${nsVersion ? ` ${oneLine(nsVersion, 20)}` : ""} (MIT license, see CREDITS at the end)`,
    ...(type ? [`#  base ........... ${oneLine(type, 30)} ${oneLine(style, 20)}`] : []),
    ...(description ? ["#", `#  ${description}`] : []),
    "#",
    "#  install  Put this file in Documents/My Games/Path of Exile 2, then pick it in the",
    "#           game's options (Game > Item filter). The free poe2filters.com app can do",
    "#           this for you and keeps the filter up to date.",
    `#  edit     ${SITE}/editor`,
    `#  more     ${SITE}/filters`,
    `#  help     ${SITE}/contact`,
    "#",
    "#  reading  Every rule starts with  # [kind rank] type / tier  e.g.  # [currency A] currency / a",
    "#           Rank S is the best drop, then A to E; F is hidden. Inside a rule: what it",
    "#           matches first, then colors, size, map icon, beam and sound.",
    "#",
    ...(h.sections.length ? ["#  CONTENTS", ...h.sections.map((s) => `#    ${s.num}  ${s.title}`), "#"] : []),
    "",
  ];
  return lines.map(raw);
}

/** Credits at the end of the file: what is ours and what is NeverSink's, with his MIT notice. */
export function credits(h: HeaderInfo): Node[] {
  const t = templateById(h.look?.id)!;
  const nsVersion = neverSinkField(h.nsHeader, "VERSION");
  return [
    "",
    BAR,
    "#:: CREDITS",
    BAR,
    "#",
    `#  Look, label sizes, beams, map icons, sounds and file layout: poe2filters.com`,
    `#  (the ${t.name} look).${t.credit ? ` ${t.credit}` : ""}`,
    "#",
    ...(h.prices ? ["#  Currency, omens, essences, fragments, runes and soul cores are re-sorted by trade prices.", "#"] : []),
    `#  Item tiers and the rules that find items come from NeverSink's Indepth Loot Filter`,
    `#  for Path of Exile 2${nsVersion ? ` (${oneLine(nsVersion, 20)})` : ""}: https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2`,
    "#  used under the MIT license:",
    "#",
    ...NEVERSINK_MIT.map((l) => (l ? `#  ${l}` : "#")),
  ].map(raw);
}

/** "ember+minimal+quiet+pack=bykind+S=6+currency=none": the look and its options, in the header. */
/** Where the filter's own sounds come from, and what plays without them. */
function soundsLines(t: TemplateLook, o: LookOptions | undefined): string[] {
  const lib = libraryOf(t, o ?? {});
  const pack = lib ? libraryById(lib) : undefined;
  if (!pack) return [`#  sounds ......... the game's own alerts${o?.positional === false ? "" : ", played from where each item drops"}`];
  return [
    `#  sounds ......... ${pack.name}, poe2filters.com's own sound pack${o?.positional === false ? "" : ", played from where each item drops"}.`,
    `#                   Put the p2f-${pack.id}-*.mp3 files next to this filter (${SITE}/editor#sounds); without`,
    "#                   them (and on consoles) the game's own alerts play instead.",
  ];
}

function lookMarker(o: LookOptions | undefined): string {
  const t = templateById(o?.id)!;
  const parts = [t.id];
  if (o?.minimal) parts.push("minimal");
  if (o?.sounds && o.sounds !== "normal") parts.push(o.sounds);
  if (o?.pack) parts.push(`pack=${o.pack}`);
  for (const [k, v] of Object.entries(o?.alerts ?? {})) if (v) parts.push(`${k}=${v.replace(/:/g, ".")}`);
  if (o?.positional === false) parts.push("atplayer");
  if (o?.library) parts.push(`lib=${o.library}`);
  return parts.join("+");
}

/** The look a filter's header names ("[look:ember+minimal]"), for imports. */
export function detectLook(text: string): LookOptions | null {
  const m = /\[look:([a-z]+)((?:\+[A-Za-z]+(?:=[a-z0-9.]+)?)*)\]/.exec(text.slice(0, 6000));
  if (!m || !templateById(m[1]) || templateById(m[1])!.id !== m[1]) return null;
  const extras = m[2].split("+").filter(Boolean);
  const o: LookOptions = { id: m[1] };
  if (extras.includes("minimal")) o.minimal = true;
  if (extras.includes("quiet")) o.sounds = "quiet";
  if (extras.includes("loud")) o.sounds = "loud";
  if (extras.includes("atplayer")) o.positional = false;
  for (const e of extras) {
    const [k, v] = e.split("=");
    if (v === undefined) continue;
    if (k === "pack") { if (soundPackById(v)) o.pack = v; }
    else if (k === "lib") { if (v === "none" || libraryById(v)) o.library = v; }
    else if ((ALERT_KEYS as readonly string[]).includes(k) && ALERT_PICK.test(v.replace(/\./g, ":"))) (o.alerts ??= {})[k as (typeof ALERT_KEYS)[number]] = v.replace(/\./g, ":");
  }
  return o;
}
