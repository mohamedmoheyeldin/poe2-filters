/**
 * Themes: whole-filter changes.
 *  - The filter's look (recipe.look): one of poe2filters.com's own looks (template.ts), or
 *    NeverSink's original look. Every other change is applied on top of it.
 *  - Global one-click edits (recipe.global): back to game defaults, sizes, transparency. They're
 *    applied before every other change, so your own looks still win.
 *  - Global filter themes: every look the filter uses more than once (e.g. "currency A tier" is
 *    used by 6 rules). Change it here and every rule with that look changes with it.
 */
import type { GlobalEdits } from "../../filter/recipe";
import type { Style } from "../../filter/style";
import { exaltInDivine, PRICE_KINDS, sheetFor, PRICE_SUGGESTIONS, priceRuleCounts, pricesFreshness, type PriceKind, type PriceRule } from "../../filter/prices";
import { HIDDEN } from "../../filter/recipe";
import { DEFAULT_TEMPLATE, lookFor, lookId, NEVERSINK_LOOK, SOUND_PACKS, TEMPLATES, type Group, type LookOptions, type Rank } from "../../filter/template";
import { clear, h } from "../dom";
import { labelEl } from "../label";
import { change, niceTier, niceType, S, setStyles } from "../state";
import { sectionTitle } from "../ui";
import { styleControls } from "./looks";

type Flag = "noSizes" | "noBg" | "noBorder" | "noText" | "noSounds" | "noIcons" | "noBeams" | "maxSize";

const REMOVE: [Flag, string, string][] = [
  ["noSizes", "Remove all sizes", "Every label at the game's default size (32)."],
  ["noBg", "Remove all background colours", "Labels use the game's default background."],
  ["noBorder", "Remove all border colours", "No coloured borders."],
  ["noText", "Remove all text colours", "Names in the game's own rarity colours."],
  ["noSounds", "Remove all sounds", "No drop sounds (light beams stay)."],
  ["noIcons", "Remove all map icons", "Nothing on the minimap."],
  ["noBeams", "Remove all beams", "No light beams."],
];

let openSig: string | null = null;

function setGlobal(patch: Partial<GlobalEdits>): void {
  change((r) => {
    const g: GlobalEdits = { ...(r.global ?? {}), ...patch };
    for (const k of Object.keys(g) as (keyof GlobalEdits)[]) {
      const v = g[k];
      if (v === false || v === undefined || v === 0 || (k === "bgOpacity" && v === 100)) delete g[k];
    }
    if (Object.keys(g).length) r.global = g;
    else delete r.global;
  });
}

/** Looks shared by more than one rule: signature -> the rule keys that use it. */
function themes(): { sig: string; style: Style; keys: string[]; sample: string; names: string[] }[] {
  const by = new Map<string, { sig: string; style: Style; keys: string[]; sample: string; names: string[] }>();
  for (const g of S.groups) {
    for (const t of g.tiers) {
      if (t.action === "Hide") continue;
      const s = t.style;
      if (!s.text && !s.border && !s.bg && !s.effect && !s.icon) continue; // plain labels aren't a theme
      const { hide: _h, ...look } = s;
      const sig = JSON.stringify(look);
      let e = by.get(sig);
      if (!e) by.set(sig, (e = { sig, style: look, keys: [], sample: t.sample, names: [] }));
      e.keys.push(`${g.type}|${t.tier}`);
      const name = /^[a-z]$|^t\d+$/i.test(t.tier) ? `${niceType(g)} ${niceTier(t.tier)}` : niceType(g);
      if (!e.names.includes(name)) e.names.push(name);
    }
  }
  return [...by.values()].filter((e) => e.keys.length > 1).sort((a, b) => b.keys.length - a.keys.length);
}

export function setLook(patch: Partial<LookOptions>): void {
  change((r) => {
    const l: LookOptions = { ...(r.look ?? {}), ...patch };
    if (l.id === DEFAULT_TEMPLATE) delete l.id;
    if (l.sounds === "normal") delete l.sounds;
    if (!l.minimal) delete l.minimal;
    if (!l.pack) delete l.pack;
    if (l.alerts && !Object.keys(l.alerts).length) delete l.alerts;
    if (l.id === NEVERSINK_LOOK) { delete l.sounds; delete l.minimal; delete l.pack; delete l.alerts; }
    if (Object.keys(l).length) r.look = l;
    else delete r.look;
  });
}

/** Options on top of our looks: sounds and minimal. (Trade prices are their own opt-in section.) */
export function lookOptions(): HTMLElement {
  const opts = S.doc.recipe.look ?? {};
  const choice = (label: string, on: boolean, click: () => void) => h("button", { class: on ? "primary" : "", text: label, attrs: { "aria-pressed": String(on) }, onclick: click });
  const row = (label: string, ...kids: (HTMLElement | null)[]) =>
    h("div", { class: "look-opt-row" }, h("span", { class: "look-opt-label", text: label }), h("div", { class: "look-opt-ctl" }, ...kids));
  return h("div", { class: "look-opts" },
    row("Sounds",
      h("div", { class: "seg" },
        choice("Quiet", opts.sounds === "quiet", () => setLook({ sounds: "quiet" })),
        choice("Normal", !opts.sounds || opts.sounds === "normal", () => setLook({ sounds: "normal" })),
        choice("Loud", opts.sounds === "loud", () => setLook({ sounds: "loud" })))),
    row("Sound pack",
      h("select", { attrs: { "aria-label": "Sound pack" }, onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; setLook({ pack: v || undefined }); } },
        h("option", { value: "", text: "The look's own sounds", selected: !opts.pack }),
        ...SOUND_PACKS.map((p) => h("option", { value: p.id, text: p.name, title: p.text, selected: opts.pack === p.id })))),
    row("Minimal labels",
      h("div", { class: "seg" },
        choice("Off", !opts.minimal, () => opts.minimal && setLook({ minimal: false })),
        choice("On", !!opts.minimal, () => !opts.minimal && setLook({ minimal: true })))));
}

/** The current look, with a way to the full picker on the Presets page. */
function lookPanel(): HTMLElement {
  const cur = lookId(S.doc.recipe.look);
  const t = cur === NEVERSINK_LOOK ? null : TEMPLATES.find((x) => x.id === cur)!;
  const samples: [Group, Rank, string][] = [["currency", "S", "Divine Orb"], ["unique", "A", "Unique"], ["map", "C", "Waystone"]];
  return h("div", { class: "panel" },
    h("div", { class: "look-current" },
      t
        ? h("span", { class: "look-samples" }, ...samples.map(([g, r, n]) => labelEl(n, { ...lookFor(t, g, r, S.doc.recipe.look), hide: false }, { scale: 0.6 })))
        : null,
      h("div", {},
        h("b", { text: t ? t.name : "NeverSink's look" }),
        h("span", { class: "muted", text: t ? ` ${t.tagline}` : " NeverSink's own colours, sounds and file layout, unchanged." })),
      h("a", { class: "btn", href: "#presets/look", text: `Choose from ${TEMPLATES.length} looks` })),
    t ? lookOptions() : h("p", { class: "muted", text: "Your filter uses NeverSink's look: its header credits NeverSink's filter as the base." }));
}

const STRICT_WORDS = ["Soft", "Regular", "Semi-Strict", "Strict", "Very Strict", "Uber Strict", "Uber Plus Strict"];

function setPriceRule(kind: PriceKind, patch: PriceRule): void {
  change((r) => {
    const rules = { ...(r.priceRules ?? {}) };
    const rule: PriceRule = { ...(rules[kind] ?? {}), ...patch };
    for (const k of ["hide", "highlight"] as const) if (rule[k] === undefined || Number.isNaN(rule[k])) delete rule[k];
    if (!rule.unit) delete rule.unit;
    if (rule.hide !== undefined || rule.highlight !== undefined) rules[kind] = rule; else delete rules[kind];
    if (Object.keys(rules).length) r.priceRules = rules; else delete r.priceRules;
  });
}

/**
 * Trade prices, opt-in (Eldin, 2026-12-07): nothing about prices shows until the player turns this
 * on. The game can't read prices: we sort item names into tiers when the file is built.
 */
function priceRulesPanel(): HTMLElement {
  const r = S.doc.recipe;
  const on = r.economy === "live" || r.economy === "hardcore" || !!(r.priceRules && Object.keys(r.priceRules).length);
  const how = h("p", { class: "muted", text: "Path of Exile 2 can't read prices: a filter only knows item names, kinds and tiers. So when this is on, we sort items into tiers by today's trade prices each time your filter is built. The website and the desktop app rebuild it for you, so keep it updated to stay right." });
  if (!on) {
    return h("div", { class: "panel price-rules" }, how,
      h("div", { class: "look-opts" },
        h("button", { class: "primary", text: "Use trade prices", disabled: lookId(r.look) === NEVERSINK_LOOK, onclick: () => change((x) => { x.economy = "live"; }) }),
        lookId(r.look) === NEVERSINK_LOOK ? h("span", { class: "muted", text: "Works with poe2filters.com's looks. Pick one of our looks first." }) : null));
  }
  if (!S.prices || !exaltInDivine(S.prices)) return h("div", { class: "panel" }, how, h("p", { class: "muted", text: "Today's prices haven't loaded yet. Your filter keeps NeverSink's tiers until they do." }));
  const rules = r.priceRules ?? {};
  const sheet = sheetFor(S.prices, r.economy)!;
  const counts = priceRuleCounts(S.baseNodes, sheet, rules, HIDDEN);
  const level = r.base.level;
  const choice = (label: string, active: boolean, click: () => void) => h("button", { class: active ? "primary" : "", text: label, attrs: { "aria-pressed": String(active) }, onclick: click });
  const num = (kind: PriceKind, field: "hide" | "highlight", label: string) =>
    h("label", { class: "oc-num" }, h("span", { class: "muted", text: label }),
      h("input", { type: "number", min: "0", step: "any", placeholder: "off", value: rules[kind]?.[field] === undefined ? "" : String(rules[kind]![field]),
        attrs: { "aria-label": `${label} (${rules[kind]?.unit === "div" ? "Divine" : "Exalted"} Orbs)` },
        onchange: (e: Event) => { const v = (e.target as HTMLInputElement).value.trim(); setPriceRule(kind, { [field]: v === "" ? undefined : Math.max(0, Number(v)) }); } }),
      h("span", { class: "muted", text: rules[kind]?.unit === "div" ? "div" : "ex" }));
  return h("div", { class: "panel price-rules" }, how,
    h("div", { class: "look-opts" },
      h("span", { class: "muted", text: "Prices from" }),
      choice("This league", r.economy !== "hardcore", () => change((x) => { x.economy = "live"; })),
      S.prices.hardcore || r.economy === "hardcore" ? choice("Hardcore", r.economy === "hardcore", () => change((x) => { x.economy = "hardcore"; })) : null,
      h("span", { class: "muted", text: `the price source: ${pricesFreshness(sheet, Date.now() / 1000)}` }),
      h("button", { text: "Turn off trade prices", onclick: () => change((x) => { delete x.economy; delete x.priceRules; }) })),
    h("p", { class: "muted", text: "Currency, omens, essences, fragments, runes and soul cores move to the tier their price earns. Rarely traded items are left alone, and your own tier moves still win. Add your own lines below: hide what's worth less, highlight what's worth more." }),
    h("div", { class: "look-opts" },
      h("button", { text: `Suggested lines for ${STRICT_WORDS[level] ?? "this strictness"}`, onclick: () => change((x) => { const s = PRICE_SUGGESTIONS[level] ?? {}; x.priceRules = Object.fromEntries(PRICE_KINDS.map((k) => [k.id, { ...s }])); }) }),
      h("button", { text: "Clear lines", onclick: () => change((x) => { delete x.priceRules; }) })),
    ...PRICE_KINDS.map((k) => {
      const c = counts[k.id];
      return h("div", { class: "oc-row price-row" },
        h("div", { class: "oc-text" }, h("b", { text: k.name }),
          h("span", { class: "muted", text: c ? ` Hides ${c.hidden}, highlights ${c.highlighted} right now.` : rules[k.id] ? " Nothing to change at today's prices." : "" })),
        num(k.id, "hide", "Hide below"),
        num(k.id, "highlight", "Highlight from"),
        h("select", { attrs: { "aria-label": `${k.name}: price unit` }, onchange: (e: Event) => setPriceRule(k.id, { unit: (e.target as HTMLSelectElement).value === "div" ? "div" : undefined }) },
          h("option", { value: "ex", text: "Exalted Orbs", selected: rules[k.id]?.unit !== "div" }),
          h("option", { value: "div", text: "Divine Orbs", selected: rules[k.id]?.unit === "div" })));
    }));
}

export function renderThemes(root: HTMLElement): void {
  const g = S.doc.recipe.global ?? {};
  const flag = (k: Flag) => !!g[k];
  const row = (title: string, text: string, on: boolean, toggle: () => void, extra?: HTMLElement | null) =>
    h("div", { class: `oc-row${on ? " on" : ""}` },
      h("button", { class: on ? "primary" : "", text: on ? "Active" : "Activate", attrs: { "aria-pressed": String(on) }, onclick: toggle }),
      h("div", { class: "oc-text" }, h("b", { text: title }), h("span", { class: "muted", text: ` ${text}` })),
      extra ?? null);
  const num = (value: number, min: number, max: number, step: number, on: (v: number) => void, label: string) =>
    h("label", { class: "oc-num" }, h("span", { class: "muted", text: label }),
      h("input", { type: "number", min: String(min), max: String(max), step: String(step), value: String(value), onchange: (e: Event) => on(Number((e.target as HTMLInputElement).value)) }));

  const list = themes();
  clear(root, h("div", { class: "themes" },
    sectionTitle("Filter look", "Colours, label sizes, beams, map icons and sounds for the whole filter. Our looks are poe2filters.com's own; which items show still follows the tiers. Your other changes are applied on top."),
    lookPanel(),
    h("div", { class: "adv-only" },
      sectionTitle("Trade prices (optional)", "Off unless you turn it on. Sort currency tiers by today's trade prices, and hide or highlight items by what they're worth."),
      priceRulesPanel()),
    sectionTitle("Global one-click edits", "Quick edits for the whole filter. They're applied before your other changes, so your own looks still win. Click again to turn one off."),
    h("div", { class: "panel oc" },
      h("h3", { text: "Back to the game's defaults" }),
      ...REMOVE.map(([k, t, d]) => row(t, d, flag(k), () => setGlobal({ [k]: !flag(k) }))),
      h("h3", { text: "Label sizes" }),
      row("Maximize size", "Every shown label at the biggest size (45).", flag("maxSize"), () => setGlobal({ maxSize: !flag("maxSize") })),
      row("Change all sizes", "Every size moved by the same amount.", !!g.sizeShift, () => setGlobal({ sizeShift: g.sizeShift ? 0 : 4 }),
        g.sizeShift ? num(g.sizeShift, -20, 20, 1, (v) => setGlobal({ sizeShift: Math.max(-20, Math.min(20, Math.round(v))) }), "By") : null),
      row("Scale all sizes", "Squeeze the sizes into a smaller range, keeping their order: e.g. 18-45 becomes 30-45, so everything is bigger.", !!g.sizeMin, () => setGlobal({ sizeMin: g.sizeMin ? 0 : 30 }),
        g.sizeMin ? num(g.sizeMin, 19, 44, 1, (v) => setGlobal({ sizeMin: Math.max(19, Math.min(44, Math.round(v))) }), "Smallest") : null),
      h("h3", { text: "Transparency" }),
      row("See-through backgrounds", "Label backgrounds let more of the ground through.", g.bgOpacity !== undefined, () => setGlobal({ bgOpacity: g.bgOpacity !== undefined ? 100 : 70 }),
        g.bgOpacity !== undefined ? num(g.bgOpacity, 10, 99, 5, (v) => setGlobal({ bgOpacity: Math.max(10, Math.min(99, Math.round(v))) }), "Opacity %") : null)),

    sectionTitle("Global filter themes", "Looks that several rules share. Change one here and every rule using it changes too."),
    list.length
      ? h("div", { class: "panel theme-list" }, ...list.map((t) => {
          const open = openSig === t.sig;
          return h("div", { class: `theme-row${open ? " open" : ""}` },
            h("button", { class: "theme-head", attrs: { "aria-expanded": String(open) }, onclick: () => { openSig = open ? null : t.sig; renderThemes(root); } },
              h("span", { class: "theme-name" }, h("b", { text: t.names.slice(0, 2).join(", ") }), h("span", { class: "muted", text: `${t.names.length > 2 ? ` and ${t.names.length - 2} more groups` : ""} · used by ${t.keys.length} rules` })),
              labelEl("Example Item", { ...t.style, hide: false }, { scale: 0.8 })),
            open
              ? h("div", { class: "theme-body" },
                  h("p", { class: "muted", text: `Used in: ${t.names.join(", ")}` }),
                  styleControls(t.style, (p) => { setStyles(t.keys, p); openSig = JSON.stringify({ ...t.style, ...p }); }))
              : null);
        }))
      : h("p", { class: "muted", text: "Loading the filter…" }),
  ));
}
