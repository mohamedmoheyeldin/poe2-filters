/**
 * Presets: where you are in the game (-> NeverSink strictness), the filter's look (ours, or NeverSink's styles), label style
 * presets (tiered colors and sizes), and class (hides weapons you can't use while leveling).
 */
import { parse } from "../../filter/parse";
import type { Recipe } from "../../filter/recipe";
import { CLASS_DEFENSES, CLASS_WEAPONS, CLASSES_SOON, DEFENSE_NAMES, SOON_TEXT, type Defense } from "../../shared/lists";
import { classRules } from "../../filter/mains";
import { applyClassRule, applyDefenseRules, applyEndgameRules, ENDGAME_GEAR } from "../../filter/presets";
import { CLASS_BLURB, CLASS_GLYPH } from "../../shared/class-emblems";
import { readStyle, type RGBA, type Style } from "../../filter/style";
import { clear, h } from "../dom";
import { labelEl } from "../label";
import { keysAtRank, PAGES, RANKS, type Rank } from "../ranks";
import { change, niceTier, S, setPref, snapshot } from "../state";
import { download } from "../dom";
import { check, sectionTitle, seg } from "../ui";
import { withCard } from "../hovercard";
import type { Block } from "../../filter/parse";
import { DEFAULT_FORM, DEFAULT_TEMPLATE, FAMILIES, formWords, isOriginalLook, lookFor, lookId, NEVERSINK_LOOK, templateById, TEMPLATES, type Group, type LookOptions, type Rank as TRank } from "../../filter/template";
import { lookOptions } from "./themes";
import { publicFetch } from "../../shared/public-fetch";
import { filterDetails } from "./details";

export const STAGES: { name: string; level: string; strict: number; text: string; glyph: string; tint: string }[] = [
  { name: "Campaign", level: "Level 1", strict: 1, tint: "#6b3a1a", text: "A new character: shows what helps you level, hides normal and magic clutter you don't need, and highlights every kind of currency.", glyph: "M30 58 L50 20 L70 58 Z M40 58 L50 38 L60 58 M22 64 H78" },
  { name: "Interludes", level: "Level 55", strict: 2, tint: "#3a4a3a", text: "Late campaign: still leveling, but fewer low-value items on the ground.", glyph: "M24 64 V34 Q50 8 76 34 V64 M36 64 V40 Q50 26 64 40 V64" },
  { name: "Progressing Maps", level: "Level 70", strict: 3, tint: "#5a4a2a", text: "First maps: only items worth picking up, plus good crafting bases.", glyph: "M22 26 L40 20 L60 28 L78 22 V66 L60 72 L40 64 L22 70 Z M40 20 V64 M60 28 V72" },
  { name: "Early Endgame", level: "Level 80", strict: 4, tint: "#1f4a5a", text: "Atlas progress: valuable items only, the rest stays hidden.", glyph: "M50 18 A30 30 0 1 1 49.9 18 Z M50 30 L56 48 L50 70 L44 48 Z" },
  { name: "Late Endgame", level: "Level 90+", strict: 5, tint: "#2a3a5a", text: "Juiced maps and bosses: just the drops that matter.", glyph: "M50 16 L58 40 L84 42 L63 57 L70 82 L50 67 L30 82 L37 57 L16 42 L42 40 Z" },
  { name: "Very Late Endgame", level: "Level 95+", strict: 6, tint: "#5a1a1a", text: "Only the very best drops are shown. For farming at the top.", glyph: "M50 14 L64 36 L88 50 L64 64 L50 86 L36 64 L12 50 L36 36 Z M50 36 L56 50 L50 64 L44 50 Z" },
];
export const STYLE_NAMES: Record<string, string> = { NORMAL: "Normal", DARKMODE: "Dark Mode", CUSTOMSOUNDS: "Custom Sounds" };
/** One line about each of NeverSink's styles (the same words as the desktop app). */
const STYLE_TEXT: Record<string, string> = {
  NORMAL: "NeverSink's standard look", AURA: "Alternative color theme", COBALT: "Cool blue theme",
  CUSTOMSOUNDS: "Standard look with NeverSink's own drop sounds", DARKMODE: "Darker labels, easy on the eyes",
  MYTHIC: "Alternative color theme", VAAL: "Blood-red Vaal theme", ZEN: "Calm, minimal labels",
};
/** The labels shown on each style card: what the style does to valuable drops. */
const STYLE_SAMPLES: [string, string, string][] = [["currency", "s", "Divine Orb"], ["currency", "a", "Exalted Orb"], ["currency", "c", "Regal Orb"], ["uniques", "t1", "Unique Belt"]];
/** Class follows the game: chosen outright, or left alone while strictness is Auto. */
export const classFromGame = (prefs: Record<string, unknown>): boolean => prefs.clsAuto === true || (prefs.auto === true && !prefs.clsOwn);

export const STRICT_NAMES = ["Soft", "Regular", "Semi-Strict", "Strict", "Very Strict", "Uber Strict", "Uber Plus Strict"];
const CLASSES = CLASS_WEAPONS;

export { applyClassRule };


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

/** Re-applies the label scheme (colors, sizes, starting tier) to Currency + Uniques S..D. */
function applyScheme(prefs: Record<string, string | number | boolean>): (r: Recipe) => void {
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

const styleSamples = new Map<string, Style[]>();
async function loadStyleSample(level: number, style: string, onDone: () => void) {
  const key = `${level}|${style}`;
  if (styleSamples.has(key)) return;
  styleSamples.set(key, []);
  try {
    const res = await publicFetch(`/api/editor/base?level=${level}&style=${style}`);
    const nodes = parse(await res.text());
    styleSamples.set(key, STYLE_SAMPLES.map(([type, tier]) => {
      const b = nodes.find((n) => n.kind === "block" && n.type === type && n.tier === tier);
      return b && b.kind === "block" ? readStyle(b) : {};
    }));
    onDone();
  } catch {
    /* sample stays plain */
  }
}

export function renderPresets(root: HTMLElement, arg = ""): void {
  const r = S.doc.recipe;
  const prefs = r.prefs ?? {};
  const level = r.base.level;
  const stageIdx = typeof prefs.stage === "number" ? prefs.stage : STAGES.findIndex((s) => s.strict === level);
  const stage = STAGES[stageIdx];
  const styles = [...new Set((S.catalog?.filters ?? []).map((f) => f.style))].sort((a, b) => (a === "NORMAL" ? -1 : b === "NORMAL" ? 1 : a.localeCompare(b)));
  // Auto strictness: the desktop app changes the strictness as the character levels; the file
  // built here holds `level`. Picking a level by hand turns Auto off.
  const auto = prefs.auto === true;
  const setLevel = (lv: number, stageI?: number) =>
    setPref("stage", stageI, (x) => { x.base = { ...x.base, level: Math.max(0, Math.min(6, lv)) }; if (x.prefs) { delete x.prefs.auto; if (!Object.keys(x.prefs).length) delete x.prefs; } });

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

  for (const st of styles) loadStyleSample(level, st, () => renderPresets(root, arg));
  const scheme = (k: string, v: string | number) => {
    const next = { ...prefs, [k]: v };
    setPref(k, v, applyScheme(next));
  };

  const steps: Record<StepId, () => (Node | null)[]> = {
    stage: () => [
    sectionTitle("Strictness", "How much the filter hides. LootSync (Auto) lets the desktop app change it as your character levels; or pick one strictness yourself."),
    feature({
      tint: stage?.tint,
      kicker: auto ? "With the desktop app" : stage ? stage.level : "Custom",
      title: auto ? "LootSync (Auto strictness)" : stage ? stage.name : "Strictness",
      blurb: auto
        ? `LootSync in the desktop app loads this filter at the strictness that fits your character: Regular in the campaign, Strict from maps on, both yours to change in the app. With Class on LootSync (Auto), it also switches to your class's weapons and armor after your character's first level-up. Each time, the app tells you and you press reload in the game once. Copy the Share link and paste it in the app. A file saved from here stays at ${STRICT_NAMES[level]}.`
        : stage && classFromGame(prefs) ? `${stage.text} Class is LootSync (Auto): with the Share link in the desktop app, the filter switches to your character's class after its first level-up, and the strictness stays ${STRICT_NAMES[level]}.`
        : stage ? stage.text : "Strictness set by hand.",
      art: glyph(stage?.glyph ?? STAGES[3].glyph, 150),
      extra: h("div", { class: "feature-controls" },
        h("div", { class: "strict-row" }, h("span", { class: "feature-label", text: "Strictness" }),
          seg([["auto", "LootSync (Auto)"], ...STRICT_NAMES.map((n, i): [string, string] => [String(i), n])], auto ? "auto" : String(level), (v) => (v === "auto" ? setPref("auto", true) : setLevel(Number(v))))),
        h("div", { class: "strict-row" }, h("span", { class: "feature-label", text: "Class" }),
          seg([["game", "LootSync (Auto): from the game"], ["own", typeof prefs.cls === "string" && prefs.cls ? `Stays ${prefs.cls}` : "Stays Any class"]], classFromGame(prefs) ? "game" : "own",
            (v) => setPref("clsOwn", v === "own" || undefined, (x) => { if (v === "game") (x.prefs ??= {}).clsAuto = true; else if (x.prefs) delete x.prefs.clsAuto; }))),
        h("div", { class: "strict-row" }, h("span", { class: "feature-label", text: "Game mode" }),
          seg([["trade", "Trade league"], ["ssf", "Solo Self-Found (shows a bit more)"]], prefs.ssf ? "ssf" : "trade", (v) => {
            const on = v === "ssf";
            if (on === !!prefs.ssf) return;
            setPref("ssf", on || undefined, (x) => {
              const base = stage ? stage.strict : x.base.level + (on ? 0 : 1);
              x.base = { ...x.base, level: Math.max(0, Math.min(6, base - (on ? 1 : 0))) };
            });
          }))),
    }),
    medalRow("Strictness for", STAGES.map((s, i) => ({ name: s.name, sub: s.level, art: glyph(s.glyph, 40), on: !auto && i === stageIdx, pick: () => setLevel(s.strict - (prefs.ssf ? 1 : 0), i) }))),
    ...(isSimple() ? [
      sectionTitle("Your class", "Optional. The weapons and armor your class uses stand out, and normal and magic weapons it can't use are hidden."),
      classPicker(prefs.cls as string | undefined, true),
    ] : []),
    ],
    look: () => [
    sectionTitle("Pick a look", "Pick one and watch the drop beside you change. Its options are under the list."),
    lookPicker(styles, () => renderPresets(root, arg)),
    styleFeature(level, styles),
    ],
    build: () => [
    sectionTitle("Your campaign class", "While leveling, normal and magic weapons your class can't use are hidden. Only affects the campaign."),
    classPicker(prefs.cls as string | undefined),

    sectionTitle("Your endgame build", "Pick the weapons and off-hands you use. Their rares always show in maps, so you never miss an upgrade."),
    endgamePicker(prefs),

    sectionTitle("Your armor", "Pick the defenses your build uses. Rare armor pieces with only those always show in maps."),
    defensePicker(prefs),
    ],
    tune: () => [
    sectionTitle("Customize styles", "The look of the most valuable drops, as they drop now. Hover a label for its rule; fine-tune every tier on the Cosmetic tab."),
    h("div", { class: "panel custom-panel" },
    h("div", { class: "chk-row" },
      check("Change top-tier label styles", !!prefs.tiered, (on) => setPref("tiered", on || undefined, applyScheme(on ? prefs : {}))),
      check("Transparent gold", !!prefs.transparentGold, (on) => setPref("transparentGold", on || undefined, (x) => {
        x.styles ??= {};
        for (const t of gold?.tiers ?? []) {
          const key = `gold|${t.tier}`;
          if (on) x.styles[key] = { ...(x.styles[key] ?? {}), bg: [0, 0, 0, 0] };
          else if (x.styles[key]) delete x.styles[key].bg;
        }
      }))),
    strip),

    prefs.tiered
      ? h("div", { class: "tiered" },
          sectionTitle("Tiered label styles", "Make top-tier currency and unique labels stand out more."),
          h("div", { class: "kv" }, h("span", { text: "Label colors" }),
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

    ],
    save: () => saveStep(),
  };
  const cur = currentStep(arg);
  if (!steps[cur]) return;
  const listTop = root.querySelector(".lp-list")?.scrollTop ?? 0;
  clear(root, h("div", { class: "presets" },
    stepBar(cur, level, r.base.style, prefs),
    h("div", { class: "step-body", id: "step-body" }, ...steps[cur]()),
    stepNav(cur)));
  // Picking a look re-renders the step: keep the look list where it was.
  const list = root.querySelector(".lp-list");
  if (list && listTop) list.scrollTop = listTop;
}

function pickLook(id: string): void {
  change((x) => {
    const l: LookOptions = { ...(x.look?.id === NEVERSINK_LOOK ? {} : x.look ?? {}), id };
    if (l.id === DEFAULT_TEMPLATE) delete l.id;
    if (Object.keys(l).length) x.look = l; else delete x.look;
    // NeverSink's styles only matter for his look: ours start from his plain one.
    x.base = { ...x.base, style: "NORMAL" };
  });
}

let lookQuery = "";
let lookFamily = "";

/**
 * Every look in one compact list beside the live drop: search, family chips (ours first), and a
 * row per look with three sample labels. Picking one changes the preview at once.
 */
function lookPicker(styles: string[], again: () => void): HTMLElement {
  const r = S.doc.recipe;
  const q = lookQuery.trim().toLowerCase();
  const fams = [...FAMILIES.map((f) => ({ id: f.id, name: f.name })), { id: "neversink", name: "NeverSink's styles" }];
  const match = (...texts: string[]) => !q || texts.some((t) => t.toLowerCase().includes(q));
  const list = h("div", { class: "lp-list", attrs: { role: "radiogroup", "aria-label": "Looks" } });
  for (const f of fams) {
    if (lookFamily && lookFamily !== f.id) continue;
    const rows: HTMLElement[] = [];
    if (f.id === "neversink") {
      for (const st of styles) {
        const name = STYLE_NAMES[st] ?? st.charAt(0) + st.slice(1).toLowerCase();
        const text = STYLE_TEXT[st] ?? "NeverSink color theme";
        if (!match(name, text, "neversink")) continue;
        const samples = styleSamples.get(`${r.base.level}|${st}`) ?? [];
        const on = !isOriginalLook(r.look) && st === r.base.style;
        rows.push(lpRow(on, name, text, STYLE_SAMPLES.slice(0, 3).map(([, , t], i) => labelEl(t, { ...(samples[i] ?? {}), hide: false }, { scale: 0.55 })),
          () => change((x) => { x.look = { id: NEVERSINK_LOOK }; x.base = { ...x.base, style: st }; })));
      }
    } else {
      for (const t of TEMPLATES.filter((x) => x.family === f.id)) {
        const form = formWords(t.form ?? DEFAULT_FORM).filter(Boolean).join(" · ");
        if (!match(t.name, t.tagline, form, ...(t.tags ?? []))) continue;
        const on = isOriginalLook(r.look) && lookId(r.look) === t.id;
        rows.push(lpRow(on, t.name, t.tagline, LOOK_SAMPLES.slice(0, 3).map(([g, rank, text]) => labelEl(text, { ...lookFor(t, g, rank, r.look), hide: false }, { scale: 0.55 })), () => pickLook(t.id)));
      }
    }
    if (rows.length) list.append(h("div", { class: "lp-fam" }, h("h4", { text: f.name }), ...rows));
  }
  if (!list.childElementCount) list.append(h("p", { class: "muted", text: "No look matches. Try another word." }));
  const search = h("input", { type: "search", class: "lp-search", placeholder: `Search ${TEMPLATES.length} looks: dark, calm, color-blind…`, value: lookQuery,
    oninput: (e: Event) => { lookQuery = (e.target as HTMLInputElement).value; const pos = (e.target as HTMLInputElement).selectionStart; again(); const el = document.querySelector<HTMLInputElement>(".lp-search"); el?.focus(); if (pos !== null) el?.setSelectionRange(pos, pos); } });
  return h("div", { class: "look-picker" },
    h("div", { class: "lp-tools" },
      search,
      h("div", { class: "lp-chips" },
        h("button", { class: `chip${lookFamily ? "" : " on"}`, text: "All", onclick: () => { lookFamily = ""; again(); } }),
        ...fams.map((f) => h("button", { class: `chip${lookFamily === f.id ? " on" : ""}`, text: f.name, onclick: () => { lookFamily = lookFamily === f.id ? "" : f.id; again(); } })))),
    list);
}

function lpRow(on: boolean, name: string, text: string, labels: HTMLElement[], pick: () => void): HTMLElement {
  return h("button", { class: `lp-row${on ? " on" : ""}`, attrs: { role: "radio", "aria-checked": String(on) }, onclick: pick },
    h("span", { class: "lp-labels", attrs: { "aria-hidden": "true" } }, ...labels),
    h("span", { class: "lp-text" }, h("b", { text: name }), h("span", { text })));
}

/** The chosen look, large, with its options (sounds, minimal, currency tiers). */
function styleFeature(_level: number, _styles: string[]): HTMLElement {
  const r = S.doc.recipe;
  if (!isOriginalLook(r.look)) {
    const st = r.base.style;
    return feature({
      kicker: "NeverSink's style",
      title: STYLE_NAMES[st] ?? st.charAt(0) + st.slice(1).toLowerCase(),
      blurb: `${STYLE_TEXT[st] ?? "NeverSink color theme"}. NeverSink's own look, unchanged.`,
    });
  }
  const t = templateById(r.look?.id)!;
  const fam = FAMILIES.find((f) => f.id === t.family)!;
  const form = formWords(t.form ?? DEFAULT_FORM).filter(Boolean).join(" · ");
  return feature({
    kicker: `poe2filters.com look · ${fam.name}`,
    title: t.name,
    blurb: t.description || t.tagline,
    sub: form || undefined,
    extra: lookOptions(),
  });
}

/** Sample drops on every look card: the best currency, a good unique, a map, a lesser currency. */
const LOOK_SAMPLES: [Group, TRank, string][] = [["currency", "S", "Divine Orb"], ["currency", "A", "Exalted Orb"], ["unique", "A", "Unique Belt"], ["map", "B", "Waystone (Tier 15)"]];


/**
 * The Setup tab is a few steps, one at a time, in order: #presets/<step>. Simple mode has three
 * (look, strictness and class, save); Advanced adds the endgame build and the fine-tune step.
 */
type StepId = "stage" | "look" | "build" | "tune" | "save";
const ALL_STEPS: { id: StepId; title: string; text: string }[] = [
  { id: "stage", title: "Strictness", text: "How much the filter hides: Auto, or one strictness you pick." },
  { id: "look", title: "Filter look", text: "Colors, label sizes, beams and sounds." },
  { id: "build", title: "Your build", text: "Your class for the campaign, your weapons for maps." },
  { id: "tune", title: "Fine-tune", text: "Optional: how the most valuable drops look." },
  { id: "save", title: "Save", text: "Put the filter in your game." },
];
const SIMPLE_STEPS: { id: StepId; title: string; text: string }[] = [
  { id: "look", title: "Pick a look", text: "How your loot looks and sounds." },
  { id: "stage", title: "Strictness and class", text: "How much it hides, and who you play." },
  { id: "save", title: "Save to your game", text: "Put the filter in your game." },
];
const isSimple = () => document.body.classList.contains("mode-simple");
let STEPS = ALL_STEPS;
const LS_STEP = "poe2f.editor.step";
function currentStep(arg: string): StepId {
  STEPS = isSimple() ? SIMPLE_STEPS : ALL_STEPS;
  const want = arg || localStorage.getItem(LS_STEP) || STEPS[0].id;
  const id = (STEPS.find((x) => x.id === want)?.id ?? STEPS[0].id) as StepId;
  localStorage.setItem(LS_STEP, id);
  return id;
}
const goStep = (id: StepId) => {
  location.hash = `#presets/${id}`;
  requestAnimationFrame(() => document.querySelector(".step-bar")?.scrollIntoView({ behavior: "smooth", block: "start" }));
};

/** The step bar: every step with its number, its current choice, and where you are. */
function stepBar(cur: StepId, level: number, style: string, prefs: Record<string, string | number | boolean>): HTMLElement {
  const build = [prefs.cls && prefs.cls !== "Any" ? String(prefs.cls) : "", prefs.endgame ? "endgame gear" : ""].filter(Boolean).join(" + ");
  const tuned = prefs.tiered || prefs.transparentGold;
  const value: Record<StepId, string> = {
    stage: `${(typeof prefs.stage === "number" ? STAGES[prefs.stage]?.name : STAGES.find((x) => x.strict === level)?.name) ?? "Custom"} · ${STRICT_NAMES[level]}${prefs.ssf ? " · SSF" : ""}`,
    look: isOriginalLook(S.doc.recipe.look) ? templateById(S.doc.recipe.look?.id)!.name : `NeverSink's ${STYLE_NAMES[style] ?? style.charAt(0) + style.slice(1).toLowerCase()}`,
    build: build || "Any class",
    tune: tuned ? "Changed" : "As the style has it",
    save: "",
  };
  const at = STEPS.findIndex((x) => x.id === cur);
  return h("nav", { class: "step-bar", attrs: { "aria-label": `Step ${at + 1} of ${STEPS.length}` } },
    h("ol", {},
      ...STEPS.map((st, i) => h("li", {},
        h("button", { class: `step${st.id === cur ? " on" : ""}${i < at ? " done" : ""}`, attrs: st.id === cur ? { "aria-current": "step" } : {}, onclick: () => goStep(st.id) },
          h("span", { class: "step-num", text: String(i + 1) }),
          h("span", { class: "step-text" },
            h("span", { class: "step-title", text: st.title }),
            value[st.id] ? h("span", { class: "step-value", text: value[st.id] }) : h("span", { class: "step-hint", text: st.text })))))),
    h("div", { class: "step-progress", attrs: { "aria-hidden": "true" } }, h("i", { style: { width: `${((at + 1) / STEPS.length) * 100}%` } })));
}

/** Back and Next under every step. */
function stepNav(cur: StepId): HTMLElement {
  const at = STEPS.findIndex((x) => x.id === cur);
  const prev = STEPS[at - 1];
  const next = STEPS[at + 1];
  return h("div", { class: "step-nav" },
    prev ? h("button", { onclick: () => goStep(prev.id) }, h("span", { text: `← Back: ${prev.title}` })) : h("span", {}),
    h("span", { class: "step-count", text: `Step ${at + 1} of ${STEPS.length}` }),
    next ? h("button", { class: "primary", onclick: () => goStep(next.id) }, h("span", { text: `Next: ${next.title} →` })) : h("span", {}));
}

/** The last step: put the filter in the game, keep a copy, or go further in Advanced mode. */
function saveStep(): (Node | null)[] {
  const row = (title: string, text: string, btn: HTMLElement) => h("div", { class: "io-row" }, h("div", { class: "io-text" }, h("b", { text: title }), h("span", { text })), btn);
  return [
    sectionTitle("Save your filter", "Put it in your game. In game: Options › Game › Item filter, pick it, and press Refresh after every change."),
    h("div", { class: "panel name-panel" },
      h("h3", { text: "1. Name it" }),
      filterDetails(true)),
    h("div", { class: "panel save-panel" },
      h("h3", { text: "2. Save it" }),
      h("div", { class: "io-col" },
        row("Save it to your game folder", "Pick Documents › My Games › Path of Exile 2 once; after that one click saves it there. Chrome and Edge only.", h("button", { class: "primary", text: "Save to game folder", onclick: () => window.dispatchEvent(new CustomEvent("poe2f:save")) })),
        row("Download the .filter file", "Then move it to Documents › My Games › Path of Exile 2.", h("button", { text: "Download .filter", onclick: () => { snapshot("Downloaded"); download(`${S.doc.name.replace(/[^\w .()-]/g, "_").trim() || "filter"}.filter`, S.out.text); } })),
        row("Keep a copy of your choices", "Export this filter's settings to open them again in any browser.", h("button", { text: "Export settings", onclick: () => window.dispatchEvent(new CustomEvent("poe2f:export")) })))),
    h("div", { class: "panel more-panel" },
      h("h3", { text: "Want more control?" }),
      h("p", { class: "muted", text: "Advanced mode adds every rule of the filter, the tier lists, your own rules and the label looks of every tier." }),
      h("div", { class: "row" },
        h("a", { class: "btn", href: "#rules", text: "Customize every rule" }),
        h("a", { class: "btn", href: "#tiers", text: "Tier lists" }),
        h("a", { class: "btn", href: "#preview", text: "See your loot" }))),
  ];
}

export { ENDGAME_GEAR };

function endgamePicker(prefs: Record<string, string | number | boolean>): HTMLElement {
  const gear = String(prefs.endgame ?? "").split(",").filter(Boolean);
  const hide = !!prefs.endgameHide;
  const set = (next: string[], hideOthers = hide) => change((x) => {
    x.prefs = { ...(x.prefs ?? {}) };
    if (next.length) x.prefs.endgame = next.join(","); else delete x.prefs.endgame;
    if (hideOthers) x.prefs.endgameHide = true; else delete x.prefs.endgameHide;
    applyEndgameRules(x, next, hideOthers);
  });
  return h("div", { class: "panel endgame-panel" },
    h("p", { class: "muted", text: "Only affects endgame areas (level 65+). The class above only affects the campaign: use one, both, or neither." }),
    h("div", { class: "chip-row", attrs: { role: "group", "aria-label": "Weapons and off-hands you use in endgame" } },
      ...ENDGAME_GEAR.map((w) => {
        const on = gear.includes(w);
        return h("button", { class: `chip${on ? " on" : ""}`, attrs: { "aria-pressed": String(on) }, text: w, onclick: () => set(on ? gear.filter((x) => x !== w) : [...gear, w]) });
      })),
    h("div", { class: "chk-row" },
      check("Hide normal and magic weapons I don't use", hide, (on) => set(gear, on)),
      gear.length ? h("button", { class: "link", text: "Clear", onclick: () => set([], false) }) : null),
    gear.length ? h("p", { class: "muted", text: `Rare ${gear.join(", ")} always show in endgame, with a gold border.` }) : null);
}

/** Armor picker: the defenses the build uses (the class's by default), for the armor preset. */
function defensePicker(prefs: Record<string, string | number | boolean>): HTMLElement {
  const all = Object.keys(DEFENSE_NAMES) as Defense[];
  const mine = String(prefs.defense ?? "").split(",").filter((d): d is Defense => (all as string[]).includes(d));
  const hide = !!prefs.defenseHide;
  const cls = typeof prefs.cls === "string" ? prefs.cls : "";
  const set = (next: Defense[], hideOthers = hide) => change((x) => {
    x.prefs = { ...(x.prefs ?? {}) };
    if (next.length) x.prefs.defense = next.join(","); else delete x.prefs.defense;
    if (hideOthers && next.length) x.prefs.defenseHide = true; else delete x.prefs.defenseHide;
    applyDefenseRules(x, next, hideOthers);
  });
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
  return h("div", { class: "panel endgame-panel" },
    h("p", { class: "muted", text: "Only affects endgame areas (level 65+). Pieces that mix two of your picks count too." }),
    h("div", { class: "chip-row", attrs: { role: "group", "aria-label": "Defenses your build uses" } },
      ...all.map((d) => {
        const on = mine.includes(d);
        return h("button", { class: `chip${on ? " on" : ""}`, attrs: { "aria-pressed": String(on) }, text: cap(DEFENSE_NAMES[d]), onclick: () => set(on ? mine.filter((x) => x !== d) : [...mine, d]) });
      }),
      CLASS_DEFENSES[cls] ? h("button", { class: "link", text: `Use the ${cls}'s (${CLASS_DEFENSES[cls].map((d) => DEFENSE_NAMES[d]).join(" and ")})`, onclick: () => set(CLASS_DEFENSES[cls]) }) : null),
    h("div", { class: "chk-row" },
      check("Hide normal and magic armor with other defenses", hide, (on) => set(mine, on)),
      mine.length ? h("button", { class: "link", text: "Clear", onclick: () => set([], false) }) : null),
    mine.length && mine.length < all.length ? h("p", { class: "muted", text: `Rare ${mine.map((d) => DEFENSE_NAMES[d]).join(" and ")} armor always shows in endgame, with a gold border.` }) : null);
}

/**
 * The class picker's look, for any choice: a featured panel (small line, big gold title, a line
 * about it, a large emblem in rings) and a row of medallions under it.
 */
/** The big box at the top of a step: centered kicker, title and line, then its controls (Eldin's layout). */
function feature(o: { kicker: string; title: string; blurb: string; sub?: string; art?: Element; extra?: HTMLElement; tint?: string; rings?: boolean }): HTMLElement {
  if (o.art instanceof SVGElement) o.art.classList.add("cls-feature-glyph");
  const el = h("div", { class: "cls-feature centered" },
    o.art ? h("div", { class: `cls-feature-art${o.rings === false ? " no-rings" : ""}`, attrs: { "aria-hidden": "true" } }, o.rings === false ? null : h("span", { class: "cls-rings" }), o.art as HTMLElement) : null,
    h("div", { class: "cls-feature-text" },
      h("span", { class: "cls-the", text: o.kicker }),
      h("h3", { class: "cls-name", text: o.title }),
      h("p", { class: "cls-blurb", text: o.blurb }),
      o.sub ? h("p", { class: "cls-weapons", text: o.sub }) : null),
    o.extra ? h("div", { class: "cls-feature-extra" }, o.extra) : null);
  if (o.tint) el.style.setProperty("--feature-tint", o.tint);
  return el;
}

function medalRow(label: string, items: { name: string; sub?: string; art: Element; on: boolean; pick: () => void }[]): HTMLElement {
  return h("div", { class: "medals", attrs: { role: "radiogroup", "aria-label": label } },
    ...items.map((it) => {
      if (it.art instanceof SVGElement) it.art.classList.add("medal-glyph");
      return h("div", { class: "medal-cell" },
        h("button", { class: `medal medal-lg${it.on ? " on" : ""}`, title: it.name, attrs: { role: "radio", "aria-checked": String(it.on), "aria-label": it.name }, onclick: it.pick }, it.art as HTMLElement),
        h("span", { class: `medal-name${it.on ? " on" : ""}`, text: it.name }),
        it.sub ? h("span", { class: "medal-sub", text: it.sub }) : null);
    }));
}

/** One round medallion with a class symbol. */
export function medal(c: string, on: boolean, size: "lg" | "sm", onclick: () => void): HTMLElement {
  const svg = glyph(CLASS_GLYPH[c] ?? CLASS_GLYPH.Any, size === "lg" ? 46 : 30);
  svg.classList.add("medal-glyph");
  return h("button", { class: `medal medal-${size}${on ? " on" : ""}`, title: c, attrs: { role: "radio", "aria-checked": on ? "true" : "false", "aria-label": c === "Any" ? "Any class" : c }, onclick }, svg);
}

/** Class picker like the game site's: the chosen class large, a row of medallions to pick from. */
/** whole: one pick also sets the class's endgame weapons and armor (Simple mode); otherwise only the campaign rule. */
function classPicker(current: string | undefined, whole = false): HTMLElement {
  const sel = current && CLASSES[current] ? current : "Any";
  const pick = (c: string) => setPref("cls", c === "Any" ? undefined : c, (x) => {
    applyClassRule(x, c);
    if (!whole) return;
    if (c !== "Any" && CLASSES[c]) { classRules(x, c); return; }
    applyEndgameRules(x, [], false);
    applyDefenseRules(x, [], false);
    if (x.prefs) { delete x.prefs.endgame; delete x.prefs.endgameHide; delete x.prefs.defense; delete x.prefs.defenseHide; }
  });
  const big = glyph(CLASS_GLYPH[sel] ?? CLASS_GLYPH.Any, 150);
  big.classList.add("cls-feature-glyph");
  return h("div", { class: "cls-picker" },
    h("div", { class: "cls-feature" },
      h("div", { class: "cls-feature-text" },
        h("span", { class: "cls-the", text: sel === "Any" ? "Any" : "The" }),
        h("h3", { class: "cls-name", text: sel === "Any" ? "Class" : sel }),
        h("p", { class: "cls-blurb", text: CLASS_BLURB[sel] ?? "" }),
        h("p", { class: "cls-weapons", text: sel === "Any" ? "No weapons hidden" : `Shown while leveling: ${CLASSES[sel].join(", ")}` })),
      h("div", { class: "cls-feature-art", attrs: { "aria-hidden": "true" } }, h("span", { class: "cls-rings" }), big)),
    h("div", { class: "medals", attrs: { role: "radiogroup", "aria-label": "Class" } },
      ...["Any", ...Object.keys(CLASSES)].map((c) => h("div", { class: "medal-cell" }, medal(c, c === sel, "lg", () => pick(c)), h("span", { class: `medal-name${c === sel ? " on" : ""}`, text: c }))),
      ...CLASSES_SOON.map((c) => soonMedal(c, "lg"))));
}

/** A 1.0 class before launch: shown grayed out with a "Coming soon" tag, not selectable. */
export function soonMedal(c: string, size: "lg" | "sm"): HTMLElement {
  const m = medal(c, false, size, () => {});
  m.classList.add("is-soon");
  (m as HTMLButtonElement).disabled = true;
  m.title = `${c}: ${SOON_TEXT}`;
  m.setAttribute("aria-label", `${c}: ${SOON_TEXT}`);
  return h("div", { class: "medal-cell" }, m, h("span", { class: "medal-name", text: c }), h("span", { class: "p2-soon", text: SOON_TEXT }));
}
