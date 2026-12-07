/**
 * Cosmetic: how items look, never whether they show. Drop tier styles per page (S..F rows),
 * whole-filter label size, smaller hidden items, cosmetic presets and custom cosmetic rules.
 */
import { COLORS, type Style } from "../../filter/style";
import { clear, h, modal } from "../dom";
import { labelEl, EFFECT_CSS, iconEl } from "../label";
import { displayOrder, keysAtRank, RANK_INFO, RANKS, type Rank } from "../ranks";
import { change, newId, S, setPref, setStyles } from "../state";
import { check, explainer, sectionTitle } from "../ui";
import { styleControls } from "./looks";
import { withCard } from "../hovercard";
import type { Block } from "../../filter/parse";
import { openSelector } from "../selector";

let pageId = "currency";
let open: Rank | null = null;

const SOUNDS = Array.from({ length: 16 }, (_, i) => String(i + 1));

function rowStyle(keys: string[]): { style: Style; sample: string; node: number | null } {
  // The page's main list first ("currency" before "currency->omen" or "gold").
  for (const key of [...keys].sort((a, b) => a.split("|")[0].length - b.split("|")[0].length)) {
    const [type, tier] = key.split("|");
    const g = S.groups.find((x) => x.type === type);
    const t = g?.tiers.find((x) => x.tier === tier);
    if (t) return { style: { ...t.style, hide: t.action === "Hide" }, sample: t.sample, node: t.blocks[0] };
  }
  return { style: {}, sample: "Example", node: null };
}

function presets(): void {
  const all = S.groups.flatMap((g) => g.tiers.map((t) => `${g.type}|${t.tier}`));
  const apply = (fn: () => void) => () => { fn(); m.close(); };
  const box = h("div", { class: "stack" },
    h("p", { class: "muted", text: "One click changes for the whole filter. You can undo any of them." }),
    h("button", { text: "NeverSink's default look (remove all look changes)", onclick: apply(() => change((r) => { delete r.styles; delete r.fontShift; })) }),
    h("button", { text: "Quiet: no drop sounds", onclick: apply(() => setStyles(all, { sound: null })) }),
    h("button", { text: "Clean: no beams below the top tiers", onclick: apply(() => setStyles(all.filter((k) => !/\|(s|a|t1)$/.test(k)), { effect: null })) }),
    h("button", { text: "Big labels (+4 size)", onclick: apply(() => change((r) => { r.fontShift = Math.min(10, (r.fontShift ?? 0) + 4); })) }),
    h("button", { text: "Minimal map: map icons only for the top tiers", onclick: apply(() => setStyles(all.filter((k) => !/\|(s|a|b|t1|t2)$/.test(k)), { icon: null })) }));
  const m = modal("Cosmetic presets", box);
}

export function renderCosmetic(root: HTMLElement): void {
  const pages = displayOrder();
  const page = pages.find((p) => p.id === pageId) ?? pages[0];
  const shift = S.doc.recipe.fontShift ?? 0;
  const prefs = S.doc.recipe.prefs ?? {};

  const row = (rank: Rank) => {
    const keys = keysAtRank(page, rank);
    if (!keys.length) return null;
    const { style: s, sample, node } = rowStyle(keys);
    const info = RANK_INFO[rank];
    const patch = (p: Style) => setStyles(keys, p);
    const color = info.color === "visible" ? "visible, no highlight" : info.color === "hidden" ? "hidden" : `${info.color} highlight`;
    return h("div", { class: `ct-row${open === rank ? " open" : ""}` },
      h("div", { class: "ct-main" },
        h("div", { class: "ct-name" }, h("b", { class: `rk rk-${rank.toLowerCase()}`, text: info.name }), h("span", { text: ` - ${color}` }), h("small", { class: "muted", text: ` (${keys.length} rule${keys.length > 1 ? "s" : ""})` })),
        h("label", { class: "chk" }, h("input", { type: "checkbox", checked: !!s.hide, onchange: (e: Event) => patch({ hide: (e.target as HTMLInputElement).checked }) }), h("span", { text: "Hide" })),
        h("div", { class: "ct-cell" },
          h("select", { title: "Beam", onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; patch({ effect: v ? { color: v, temp: false } : null }); } },
            h("option", { value: "", text: "No beam", selected: !s.effect }), ...COLORS.map((c) => h("option", { value: c, text: `${c} beam`, selected: s.effect?.color === c }))),
          s.effect ? h("i", { class: "beam-dot", style: { background: EFFECT_CSS[s.effect.color] } }) : null,
          s.icon ? iconEl(s.icon, 14) : null),
        h("div", { class: "ct-cell" },
          h("select", { title: "Sound", onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; patch({ sound: v ? { id: v, vol: s.sound?.vol ?? 300 } : null }); } },
            h("option", { value: "", text: "No sound", selected: !s.sound }), ...SOUNDS.map((x) => h("option", { value: x, text: `Sound (${x})`, selected: s.sound?.id === x })))),
        h("div", { class: "ct-example ground" }, withCard(labelEl("Example", { ...s, hide: false }, { scale: 0.8 }), { title: sample, sub: `${info.name} (${keys.length} rule${keys.length > 1 ? "s" : ""})`, nodeIndex: node, block: node === null ? null : (S.out.nodes[node] as Block), style: s })),
        h("button", { class: "more", text: open === rank ? "Close" : "…", title: "Edit every detail", onclick: () => { open = open === rank ? null : rank; renderCosmetic(root); } })),
      open === rank ? h("div", { class: "ct-edit" }, h("div", { class: "ground mini" }, labelEl(sample, { ...s, hide: false }, { beam: true })), styleControls(s, patch)) : null);
  };

  const smallHidden = (id: string, label: string) =>
    check(label, !!prefs[`small_${id}`], (on) => {
      const p = pages.find((x) => x.id === id)!;
      const keys = keysAtRank(p, "F");
      setPref(`small_${id}`, on || undefined, (r) => {
        r.styles ??= {};
        for (const k of keys) {
          if (on) r.styles[k] = { ...(r.styles[k] ?? {}), size: 18, bg: [0, 0, 0, 0], border: null };
          else if (r.styles[k]) {
            delete r.styles[k].size;
            delete r.styles[k].bg;
            delete r.styles[k].border;
          }
        }
      });
    }, "Hidden items show (with Alt) small and see-through");

  clear(root, h("div", { class: "cosmetic" },
    sectionTitle("Cosmetic", "How items look, never whether they show: label size, drop tier styles, hidden items and your own cosmetic rules."),
    h("div", { class: "panel page-intro" },
      h("p", { class: "muted", text: "For the whole filter:" }),
      h("div", { class: "intro-btns" },
        h("label", { class: "inline" }, h("span", { text: "Label size" }),
          h("input", { type: "range", min: "-10", max: "10", value: String(shift), onchange: (e: Event) => change((r) => { const v = Number((e.target as HTMLInputElement).value); if (v) r.fontShift = v; else delete r.fontShift; }) }),
          h("b", { class: "num", text: shift ? (shift > 0 ? `+${shift}` : String(shift)) : "Default" })),
        h("button", { text: "Cosmetic presets", onclick: presets }),
        h("button", { text: "Skin gallery", onclick: () => openSelector("skins") }))),
    sectionTitle("Drop tier styles", "The look of each drop tier. Changes apply to every list on the page at that tier."),
    h("div", { class: "subtabs" }, ...pages.map((p) => h("button", { class: p.id === page.id ? "on" : "", text: p.name, onclick: () => { pageId = p.id; open = null; renderCosmetic(root); } }))),
    h("div", { class: "ct-table" }, ...RANKS.map(row)),
    sectionTitle("Smaller & transparent hidden items", "Hidden items still appear when you hold Alt in game. Make them small and see-through so they stay out of the way."),
    h("div", { class: "chk-row" }, smallHidden("gear", "Gear"), smallHidden("jewellery", "Jewellery"), smallHidden("items", "Other equipment"), smallHidden("currency", "Currency"), smallHidden("uniques", "Uniques")),
    sectionTitle("Custom cosmetic rules", "Your own look for specific items, on top of NeverSink's rules."),
    explainer("cosmetic-continue", "Partial (Continue)",
      "A cosmetic rule normally lets the filter keep looking at later rules (Continue). That way NeverSink's tier still adds its beam, map icon and sound, and your rule only changes what you set.",
      "If you set your own beam or map icon, turn Continue off for that rule so NeverSink's highlight doesn't override yours."),
    h("button", { class: "wide", text: "Add custom cosmetic rule", onclick: () => {
      change((r) => { (r.rules ??= []).push({ id: newId().slice(0, 10), on: true, name: "My look", action: "Show", conds: ['BaseType == ""'], style: { text: [255, 255, 255, 255], border: [255, 255, 255, 255] }, cont: true }); });
      location.hash = "#custom";
    } }),
  ));
}
