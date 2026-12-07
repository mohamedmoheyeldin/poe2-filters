/**
 * Presets: where you are in the game (-> NeverSink strictness), NeverSink style, label style
 * presets (tiered colours and sizes), and class (hides weapons you can't use while levelling).
 */
import { parse } from "../../filter/parse";
import { readStyle, type RGBA, type Style } from "../../filter/style";
import { clear, h } from "../dom";
import { labelEl } from "../label";
import { keysAtRank, PAGES, RANKS, type Rank } from "../ranks";
import { change, niceTier, S, setPref } from "../state";
import { check, sectionTitle, seg } from "../ui";
import { withCard } from "../hovercard";
import type { Block } from "../../filter/parse";

const STAGES: { name: string; level: string; strict: number; text: string; glyph: string; tint: string }[] = [
  { name: "Campaign", level: "Level 1", strict: 1, tint: "#6b3a1a", text: "A new character: shows what helps you level, hides normal and magic clutter you don't need, and highlights every kind of currency.", glyph: "M30 58 L50 20 L70 58 Z M40 58 L50 38 L60 58 M22 64 H78" },
  { name: "Interludes", level: "Level 55", strict: 2, tint: "#3a4a3a", text: "Late campaign: still levelling, but fewer low-value items on the ground.", glyph: "M24 64 V34 Q50 8 76 34 V64 M36 64 V40 Q50 26 64 40 V64" },
  { name: "Progressing Maps", level: "Level 70", strict: 3, tint: "#5a4a2a", text: "First maps: only items worth picking up, plus good crafting bases.", glyph: "M22 26 L40 20 L60 28 L78 22 V66 L60 72 L40 64 L22 70 Z M40 20 V64 M60 28 V72" },
  { name: "Early Endgame", level: "Level 80", strict: 4, tint: "#1f4a5a", text: "Atlas progress: valuable items only, the rest stays hidden.", glyph: "M50 18 A30 30 0 1 1 49.9 18 Z M50 30 L56 48 L50 70 L44 48 Z" },
  { name: "Late Endgame", level: "Level 90+", strict: 5, tint: "#2a3a5a", text: "Juiced maps and bosses: just the drops that matter.", glyph: "M50 16 L58 40 L84 42 L63 57 L70 82 L50 67 L30 82 L37 57 L16 42 L42 40 Z" },
  { name: "Very Late Endgame", level: "Level 95+", strict: 6, tint: "#5a1a1a", text: "Only the very best drops are shown. For farming at the top.", glyph: "M50 14 L64 36 L88 50 L64 64 L50 86 L36 64 L12 50 L36 36 Z M50 36 L56 50 L50 64 L44 50 Z" },
];
const STYLE_NAMES: Record<string, string> = { NORMAL: "Normal", DARKMODE: "Dark Mode", CUSTOMSOUNDS: "Custom Sounds" };
const STRICT_NAMES = ["Soft", "Regular", "Semi-Strict", "Strict", "Very Strict", "Uber Strict", "Uber Plus Strict"];
const CLASSES: Record<string, string[]> = {
  Warrior: ["One Hand Maces", "Two Hand Maces", "Shields"],
  Mercenary: ["Crossbows", "Shields"],
  Ranger: ["Bows", "Quivers"],
  Huntress: ["Spears", "Bucklers"],
  Monk: ["Quarterstaves"],
  Witch: ["Wands", "Sceptres", "Foci"],
  Sorceress: ["Staves", "Wands", "Foci"],
  Druid: ["Talismans", "Staves"],
};
const WEAPONS = [...new Set(Object.values(CLASSES).flat())];
const CLASS_GLYPH: Record<string, string> = {
  Warrior: "M30 70 L60 40 M56 30 L72 46 L66 52 L50 36 Z M26 66 L34 74",
  Mercenary: "M24 50 H76 M30 40 Q50 30 70 40 M30 60 Q50 70 70 60 M70 46 L80 50 L70 54",
  Ranger: "M36 22 Q70 50 36 78 M36 22 V78 M30 50 H78 M72 44 L80 50 L72 56",
  Huntress: "M28 72 L72 28 M66 24 L76 24 L76 34 M30 66 L36 72",
  Monk: "M30 76 L70 24 M26 72 L34 80 M66 20 L74 28",
  Witch: "M50 18 L58 40 L50 82 L42 40 Z M38 30 Q50 22 62 30",
  Sorceress: "M50 16 V84 M40 26 L50 16 L60 26 M38 46 Q50 34 62 46",
  Druid: "M50 20 Q74 40 50 80 Q26 40 50 20 M50 30 V72",
};

const TIER_COLORS: Record<string, [RGBA, RGBA]> = {
  S: [[255, 255, 255, 255], [132, 52, 212, 255]],
  A: [[255, 255, 255, 255], [205, 40, 40, 255]],
  B: [[0, 0, 0, 255], [236, 124, 28, 255]],
  C: [[0, 0, 0, 255], [232, 212, 70, 255]],
  D: [[0, 0, 0, 255], [238, 238, 238, 255]],
};
const NEUTRAL_TEXT: Record<string, RGBA> = {
  S: [196, 140, 255, 255], A: [255, 110, 100, 255], B: [255, 168, 80, 255], C: [240, 222, 110, 255], D: [240, 240, 240, 255],
};
const INCREASING: Record<string, number> = { S: 45, A: 43, B: 41, C: 39, D: 37 };

function glyph(d: string, size = 64): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", d);
  p.setAttribute("fill", "none");
  p.setAttribute("stroke", "#e9c98a");
  p.setAttribute("stroke-width", "3");
  p.setAttribute("stroke-linejoin", "round");
  p.setAttribute("stroke-linecap", "round");
  svg.append(p);
  return svg;
}

/** Re-applies the label scheme (colours, sizes, starting tier) to Currency + Uniques S..D. */
function applyScheme(prefs: Record<string, string | number | boolean>): (r: import("../../filter/recipe").Recipe) => void {
  return (r) => {
    const colors = String(prefs.labelColors ?? "default");
    const sizes = String(prefs.labelSizes ?? "default");
    const start = RANKS.indexOf((prefs.startTier as Rank) ?? "D");
    const pages = PAGES.filter((p) => p.id === "currency" || p.id === "uniques");
    r.styles ??= {};
    for (const rank of ["S", "A", "B", "C", "D"] as Rank[]) {
      const on = RANKS.indexOf(rank) <= start;
      for (const page of pages) {
        for (const key of keysAtRank(page, rank)) {
          const s: Style = { ...(r.styles[key] ?? {}) };
          delete s.text;
          delete s.bg;
          delete s.border;
          delete s.size;
          if (on && colors === "tiered") Object.assign(s, { text: TIER_COLORS[rank][0], border: TIER_COLORS[rank][0], bg: TIER_COLORS[rank][1] });
          if (on && colors === "neutral") Object.assign(s, { text: NEUTRAL_TEXT[rank], border: NEUTRAL_TEXT[rank], bg: [18, 14, 12, 245] as RGBA });
          if (on && sizes === "larger") s.size = Math.min(45, (S.baseStyles.get(key)?.size ?? 32) + 4);
          if (on && sizes === "increasing") s.size = INCREASING[rank];
          if (Object.keys(s).length) r.styles[key] = s;
          else delete r.styles[key];
        }
      }
    }
  };
}

const styleSamples = new Map<string, Style>();
async function loadStyleSample(level: number, style: string, onDone: () => void) {
  const key = `${level}|${style}`;
  if (styleSamples.has(key)) return;
  styleSamples.set(key, {});
  try {
    const res = await fetch(`/api/editor/base?level=${level}&style=${style}`, { credentials: "same-origin" });
    const nodes = parse(await res.text());
    const b = nodes.find((n) => n.kind === "block" && n.type === "currency" && n.tier === "a");
    if (b && b.kind === "block") styleSamples.set(key, readStyle(b));
    onDone();
  } catch {
    /* sample stays plain */
  }
}

export function renderPresets(root: HTMLElement): void {
  const r = S.doc.recipe;
  const prefs = r.prefs ?? {};
  const level = r.base.level;
  const stageIdx = typeof prefs.stage === "number" ? prefs.stage : STAGES.findIndex((s) => s.strict === level);
  const stage = STAGES[stageIdx];
  const styles = [...new Set((S.catalog?.filters ?? []).map((f) => f.style))].sort((a, b) => (a === "NORMAL" ? -1 : b === "NORMAL" ? 1 : a.localeCompare(b)));
  const setLevel = (lv: number, stageI?: number) =>
    setPref("stage", stageI, (x) => { x.base = { ...x.base, level: Math.max(0, Math.min(6, lv)) }; });

  // Preview strip: currency S..E, a unique and gold, as the filter shows them now.
  const strip = h("div", { class: "ground strip wide" });
  const add = (key: string) => {
    const [type, tier] = key.split("|");
    const g = S.groups.find((x) => x.type === type);
    const t = g?.tiers.find((x) => x.tier === tier);
    if (t) strip.append(withCard(labelEl(t.sample, { ...t.style, hide: false }, { beam: true }), { title: t.sample, sub: niceTier(t.tier), nodeIndex: t.blocks[0], block: S.out.nodes[t.blocks[0]] as Block, style: t.style }));
  };
  ["currency|s", "currency|a", "currency|b", "currency|c", "currency|d", "currency|e", "uniques|t1", "uniques|t2"].forEach(add);
  const gold = S.groups.find((g) => g.type === "gold");
  gold?.tiers.slice(0, 4).forEach((t) => strip.append(withCard(labelEl(t.sample, { ...t.style, hide: false }, { beam: true, scale: 0.9 }), { title: t.sample, sub: niceTier(t.tier), nodeIndex: t.blocks[0], block: S.out.nodes[t.blocks[0]] as Block, style: t.style })));

  for (const st of styles) loadStyleSample(level, st, () => renderPresets(root));
  const scheme = (k: string, v: string | number) => {
    const next = { ...prefs, [k]: v };
    setPref(k, v, applyScheme(next));
  };

  clear(root, h("div", { class: "presets" },
    sectionTitle("Select where you are in the game", "This picks how strict the filter is: how much it hides."),
    h("div", { class: "stages" }, ...STAGES.map((s, i) =>
      h("button", { class: `stage${i === stageIdx ? " on" : ""}`, onclick: () => setLevel(s.strict - (prefs.ssf ? 1 : 0), i) },
        h("b", { text: s.name }), h("small", { text: s.level }),
        h("div", { class: "stage-art", style: { background: `radial-gradient(circle at 50% 60%, ${s.tint}, #0b0807 75%)` } }, glyph(s.glyph, 70))))),
    h("div", { class: "chk-row center" },
      check("Solo Self-Found (SSF): show a bit more", !!prefs.ssf, (on) => setPref("ssf", on || undefined, (x) => {
        const base = stage ? stage.strict : x.base.level + (on ? 0 : 1);
        x.base = { ...x.base, level: Math.max(0, Math.min(6, base - (on ? 1 : 0))) };
      })),
    ),
    h("p", { class: "center muted", text: stage ? `${stage.text} Strictness: ${STRICT_NAMES[level]}.` : `Strictness: ${STRICT_NAMES[level]}.` }),
    h("div", { class: "center" }, h("span", { class: "muted", text: "Fine-tune strictness: " }),
      seg(STRICT_NAMES.map((n, i): [string, string] => [String(i), n]), String(level), (v) => setLevel(Number(v)))),

    sectionTitle("Filter style", "NeverSink's colour themes. Your own changes stay on top of the one you pick."),
    h("div", { class: "style-row" }, ...styles.map((st) => {
      const sample = styleSamples.get(`${level}|${st}`);
      return h("button", { class: `style-pick${st === r.base.style ? " on" : ""}`, onclick: () => change((x) => { x.base = { ...x.base, style: st }; }) },
        h("b", { text: STYLE_NAMES[st] ?? st.charAt(0) + st.slice(1).toLowerCase() }),
        h("div", { class: "ground mini-strip" }, labelEl("Divine Orb", { ...(sample ?? {}), hide: false }, { scale: 0.75 })));
    })),

    sectionTitle("Customize styles", "The look of the most valuable drops. Fine-tune every tier on the Cosmetic tab."),
    h("div", { class: "chk-row center" },
      check("Change top-tier label styles", !!prefs.tiered, (on) => setPref("tiered", on || undefined, applyScheme(on ? prefs : {}))),
      check("Transparent gold", !!prefs.transparentGold, (on) => setPref("transparentGold", on || undefined, (x) => {
        x.styles ??= {};
        for (const t of gold?.tiers ?? []) {
          const key = `gold|${t.tier}`;
          if (on) x.styles[key] = { ...(x.styles[key] ?? {}), bg: [0, 0, 0, 0] };
          else if (x.styles[key]) delete x.styles[key].bg;
        }
      }))),
    strip,

    prefs.tiered
      ? h("div", { class: "tiered" },
          sectionTitle("Tiered label styles", "Make top-tier currency and unique labels stand out more."),
          h("div", { class: "kv" }, h("span", { text: "Label colours" }),
            seg([["default", "Default"], ["neutral", "Accent, neutral"], ["tiered", "Accent, tiered"]], String(prefs.labelColors ?? "default"), (v) => scheme("labelColors", v))),
          h("div", { class: "kv" }, h("span", { text: "Label sizes" }),
            seg([["default", "Default"], ["larger", "Larger"], ["increasing", "Increasing"]], String(prefs.labelSizes ?? "default"), (v) => scheme("labelSizes", v))),
          h("div", { class: "kv" }, h("span", { text: "Starting tier" }),
            h("input", { type: "range", min: "0", max: "4", value: String(RANKS.indexOf((prefs.startTier as Rank) ?? "D")), onchange: (e: Event) => scheme("startTier", RANKS[Number((e.target as HTMLInputElement).value)]) }),
            h("b", { class: "num", text: `${(prefs.startTier as string) ?? "D"}-Tier and up` })),
          h("div", { class: "kv" }, h("span", { text: "Default size" }),
            h("input", { type: "range", min: "-10", max: "10", value: String(r.fontShift ?? 0), onchange: (e: Event) => change((x) => { const v = Number((e.target as HTMLInputElement).value); if (v) x.fontShift = v; else delete x.fontShift; }) }),
            h("b", { class: "num", text: r.fontShift ? (r.fontShift > 0 ? `+${r.fontShift}` : String(r.fontShift)) : "Default" })))
      : null,

    sectionTitle("Select your class", "While levelling, normal and magic weapons your class can't use are hidden."),
    h("div", { class: "classes" },
      ...["Any", ...Object.keys(CLASSES)].map((c) =>
        h("button", { class: `cls${(prefs.cls ?? "Any") === c ? " on" : ""}`, onclick: () => setPref("cls", c === "Any" ? undefined : c, (x) => {
          x.rules = (x.rules ?? []).filter((rule) => rule.id !== "preset-class");
          if (c === "Any") return;
          const hide = WEAPONS.filter((w) => !CLASSES[c].includes(w));
          x.rules.unshift({ id: "preset-class", on: true, name: `Levelling: hide weapons a ${c} can't use`, action: "Hide", conds: ["AreaLevel < 65", "Rarity <= Magic", `Class == ${hide.map((w) => `"${w}"`).join(" ")}`], style: {}, cont: false });
        }) },
          h("b", { text: c }),
          h("div", { class: "cls-art" }, c === "Any" ? glyph("M50 20 A30 30 0 1 1 49.9 20 Z M38 50 H62 M50 38 V62", 56) : glyph(CLASS_GLYPH[c], 56)),
          h("small", { class: "muted", text: c === "Any" ? "Show all weapons" : CLASSES[c].join(", ") })))),
  ));
}
