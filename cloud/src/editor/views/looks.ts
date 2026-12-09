/** Looks & visibility of every NeverSink rule, section by section, plus bulk tools. */
import { cleanSoundFile, COLORS, SHAPES, type Sound, type Style } from "../../filter/style";
import { libraryFile, SLOT_NAMES, SOUND_LIBRARY, SOUND_SLOTS, type SoundSlot } from "../../filter/sound-library";

/** The library pick ("lib:pack:slot") a sound's file stands for, if it is one of ours. */
function libValue(x: Sound | null | undefined): string | null {
  const m = x?.file ? /^p2f-([a-z]+)-([a-z]+)(?:-\d)?\.mp3/.exec(x.file) : null;
  return m ? `lib:${m[1]}:${m[2]}` : null;
}
import { clear, h } from "../dom";
import { fromHex, hex, labelEl } from "../label";
import { niceTier, niceType, resetStyle, S, setStyle, change, type TypeGroup } from "../state";
import { explainer } from "../ui";
import { withCard } from "../hovercard";
import type { Block } from "../../filter/parse";
import { showRuleOf } from "./output";
import { icon } from "../icons";
import { groupIcon } from "../group-icons";

const SOUNDS = Array.from({ length: 16 }, (_, i) => String(i + 1));

/** Controls for one label look. `onPatch` gets only what changed. */
export function styleControls(s: Style, onPatch: (p: Style) => void, opts: { compact?: boolean } = {}): HTMLElement {
  const color = (label: string, key: "text" | "border" | "bg") => {
    const v = s[key];
    const on = !!v && (v[3] ?? 255) > 0;
    const pick = h("input", {
      type: "color",
      value: hex(v),
      title: `${label} color`,
      disabled: !on,
      onchange: (e: Event) => onPatch({ [key]: fromHex((e.target as HTMLInputElement).value, v?.[3] ?? 255) }),
    });
    // Every color can be see-through in the game (the 4th number), not only the background.
    const alpha = h("input", {
      type: "range", min: key === "bg" ? "0" : "40", max: "255", value: String(v?.[3] ?? 255), title: `${label} opacity`, class: "alpha", disabled: !on,
      onchange: (e: Event) => onPatch({ [key]: [...(v ?? [0, 0, 0, 255]).slice(0, 3), Number((e.target as HTMLInputElement).value)] as Style["bg"] }),
    });
    return h("label", { class: "ctl" },
      h("input", {
        type: "checkbox", checked: on, title: `Use a ${label.toLowerCase()} color`,
        onchange: (e: Event) => onPatch({ [key]: (e.target as HTMLInputElement).checked ? (v && (v[3] ?? 255) > 0 ? v : key === "bg" ? [0, 0, 0, 240] : [255, 255, 255, 255]) : null }),
      }),
      h("span", { text: label }), pick, alpha);
  };
  const select = (title: string, options: [string, string][], value: string, on: (v: string) => void) =>
    h("select", { title, onchange: (e: Event) => on((e.target as HTMLSelectElement).value) },
      ...options.map(([v, t]) => h("option", { value: v, text: t, selected: v === value })));

  return h("div", { class: `style-ctls${opts.compact ? " compact" : ""}` },
    color("Text", "text"),
    color("Border", "border"),
    color("Background", "bg"),
    h("label", { class: "ctl" }, h("span", { text: "Size" }),
      h("input", {
        type: "range", min: "18", max: "45", value: String(s.size ?? 32), title: `Font size ${s.size ?? 32}`,
        onchange: (e: Event) => onPatch({ size: Number((e.target as HTMLInputElement).value) }),
      }),
      h("b", { class: "num", text: String(s.size ?? 32) })),
    h("label", { class: "ctl" }, h("span", { text: "Beam" }),
      select("Light beam", [["", "None"], ...COLORS.map((c): [string, string] => [c, c])], s.effect?.color ?? "", (v) =>
        onPatch({ effect: v ? { color: v, temp: s.effect?.temp ?? false } : null })),
      s.effect ? h("label", { class: "tiny" }, h("input", { type: "checkbox", checked: s.effect.temp, onchange: (e: Event) => onPatch({ effect: { ...s.effect!, temp: (e.target as HTMLInputElement).checked } }) }), "short") : null),
    h("label", { class: "ctl" }, h("span", { text: "Map icon" }),
      select("Minimap icon size", [["", "None"], ["0", "Large"], ["1", "Medium"], ["2", "Small"]], s.icon ? String(s.icon.size) : "", (v) =>
        onPatch({ icon: v ? { size: Number(v), color: s.icon?.color ?? "White", shape: s.icon?.shape ?? "Circle" } : null })),
      s.icon ? select("Icon color", COLORS.map((c): [string, string] => [c, c]), s.icon.color, (v) => onPatch({ icon: { ...s.icon!, color: v } })) : null,
      s.icon ? select("Icon shape", SHAPES.map((c): [string, string] => [c, c.replace(/([a-z])([A-Z])/g, "$1 $2")]), s.icon.shape, (v) => onPatch({ icon: { ...s.icon!, shape: v } })) : null),
    h("label", { class: "ctl" }, h("span", { text: "Sound" }),
      // A game alert, one of our library's sounds (with a game alert under it for players without the file), or the player's own file.
      select("Alert sound", [["", "None"], ...SOUNDS.map((x): [string, string] => [x, `Sound ${x}`]),
        ...SOUND_LIBRARY.flatMap((p) => SOUND_SLOTS.map((sl): [string, string] => [`lib:${p.id}:${sl}`, `${p.name}: ${SLOT_NAMES[sl]}`])),
        ["file", "Your own sound file…"]],
        libValue(s.sound) ?? (s.sound?.file ? "file" : s.sound?.id ?? ""), (v) => {
          const vol = s.sound?.vol ?? 300;
          const pos = s.sound?.positional ? { positional: true } : {};
          const lib = /^lib:([a-z]+):([a-z]+)$/.exec(v);
          const alert = s.sound && /^\d+$/.test(s.sound.id) ? s.sound.id : "2";
          onPatch({ sound: lib ? { id: alert, vol, ...pos, file: libraryFile(lib[1], lib[2] as SoundSlot) }
            : v === "file" ? { id: "file", vol, file: s.sound?.file && !libValue(s.sound) ? s.sound.file : "drop.mp3" }
            : v ? { id: v, vol, ...pos } : null });
        }),
      s.sound?.file && !libValue(s.sound)
        ? h("input", {
            type: "text", value: s.sound.file, class: "sound-file", maxlength: "240", spellcheck: false,
            title: "A .mp3, .wav or .ogg file in your Path of Exile 2 folder, next to the filter. Several files split by ; play one at random. If it's missing, the filter still loads and just stays quiet.",
            onchange: (e: Event) => { const f = cleanSoundFile((e.target as HTMLInputElement).value); if (f) onPatch({ sound: { ...s.sound!, file: f } }); else (e.target as HTMLInputElement).value = s.sound!.file!; },
          })
        : null,
      s.sound
        ? h("input", { type: "range", min: "0", max: "300", value: String(s.sound.vol), title: `Volume ${s.sound.vol}`, class: "alpha", onchange: (e: Event) => onPatch({ sound: { ...s.sound!, vol: Number((e.target as HTMLInputElement).value) } }) })
        : null,
      s.sound && s.sound.id !== "file"
        ? h("label", { class: "tiny", title: "Played from where the item dropped, so you can hear which way it is" },
            h("input", { type: "checkbox", checked: !!s.sound.positional, onchange: (e: Event) => onPatch({ sound: { ...s.sound!, positional: (e.target as HTMLInputElement).checked } }) }), "from the drop")
        : null),
    h("label", { class: "ctl" }, h("span", { text: "Drop sound" }),
      select("The game's own sound when an item hits the ground", [["", "Game default"], ["on", "On"], ["off", "Off"]], s.dropSound === true ? "on" : s.dropSound === false ? "off" : "", (v) =>
        onPatch({ dropSound: v === "on" ? true : v === "off" ? false : null })),
      s.sound ? select("The game's own drop sound while this rule's alert plays", [["", "With an alert: game default"], ["on", "With an alert: on"], ["off", "With an alert: off"]],
        s.dropSoundIfAlert === true ? "on" : s.dropSoundIfAlert === false ? "off" : "", (v) => onPatch({ dropSoundIfAlert: v === "on" ? true : v === "off" ? false : null })) : null),
  );
}

let section = "";
let filterText = "";

function sections(): string[] {
  return [...new Set(S.groups.map((g) => g.section))];
}

/** another tool-style top-level categories over NeverSink's sections. */
const CATEGORIES: [string, string, RegExp][] = [
  ["Currency & Rewards", "catCurrency", /gold|currency|socketable|rune|gem|unique|jewel|relic|new league/i],
  ["Endgame (level 65+)", "catEndgame", /waystone|tablet|fragment|splinter|map|endgame|hide layer|exotic|exceptional|crafting|unidentified|decorator|rare|identified mods|hiding rules|flask|charm/i],
  ["Campaign (level 1-64)", "catCampaign", /leveling|levelling|campaign/i],
];
export function categoryOf(section: string): number {
  if (/leveling|levelling|campaign/i.test(section)) return 2; // "Leveling - ... flasks" is campaign, not endgame
  if (/endgame|hide layer|rare/i.test(section)) return 1; // "Endgame - Rare - Jewelry" is endgame, not currency
  const i = CATEGORIES.findIndex(([, , re]) => re.test(section));
  return i < 0 ? 3 : i;
}
const CATEGORY_NAMES = [...CATEGORIES.map(([n, ic]) => [n, ic]), ["Miscellaneous", "catMisc"]];

function changedIn(g: TypeGroup): number {
  return g.tiers.filter((t) => S.doc.recipe.styles?.[`${g.type}|${t.tier}`]).length;
}

function bulk(scope: TypeGroup[], fn: (key: string, s: Style) => Style | null) {
  change((r) => {
    r.styles ??= {};
    for (const g of scope) {
      for (const t of g.tiers) {
        const key = `${g.type}|${t.tier}`;
        const p = fn(key, t.style);
        if (p) r.styles[key] = { ...(r.styles[key] ?? {}), ...p };
      }
    }
  });
}

export function renderLooks(root: HTMLElement): void {
  const all = sections();
  if (!all.includes(section)) section = all.find((s) => !/^start$/i.test(s)) ?? all[0] ?? "";
  const q = filterText.toLowerCase();
  const groups = S.groups.filter((g) => (q ? `${niceType(g)} ${g.type} ${g.section}`.toLowerCase().includes(q) : g.section === section));

  const side = h("nav", { class: "chips-nav" },
    h("input", { type: "search", placeholder: "Find a rule…", value: filterText, oninput: (e: Event) => { filterText = (e.target as HTMLInputElement).value; renderLooks(root); refocus(root, ".side input"); } }),
    ...CATEGORY_NAMES.flatMap(([cat, ic], ci) => {
      const secs = all.filter((sec) => categoryOf(sec) === ci);
      if (!secs.length) return [];
      return [
        h("div", { class: "side-cat" }, icon(ic, 18), h("span", { text: cat })),
        ...secs.map((sec) => {
          const n = S.groups.filter((g) => g.section === sec).reduce((a, g) => a + changedIn(g), 0);
          return h("button", { class: `side-item${sec === section && !q ? " on" : ""}`, onclick: () => { section = sec; filterText = ""; renderLooks(root); window.scrollTo(0, 0); } },
            h("span", { text: sec.replace(/^\[\[\d+\]\]\s*/, "") }), n ? h("b", { class: "badge", text: String(n) }) : null);
        }),
      ];
    }));

  const scopeAll = h("select", {}, h("option", { value: "section", text: "this section" }), h("option", { value: "all", text: "the whole filter" }));
  const scope = () => ((scopeAll as HTMLSelectElement).value === "all" ? S.groups : groups);
  const tools = h("div", { class: "bulk" },
    h("span", { class: "muted", text: "Quick changes for" }), scopeAll,
    h("button", { text: "Labels smaller", onclick: () => bulk(scope(), (_k, s) => ({ size: Math.max(18, (s.size ?? 32) - 3) })) }),
    h("button", { text: "Labels bigger", onclick: () => bulk(scope(), (_k, s) => ({ size: Math.min(45, (s.size ?? 32) + 3) })) }),
    h("button", { text: "No sounds", onclick: () => bulk(scope(), (_k, s) => (s.sound ? { sound: null } : null)) }),
    h("button", { text: "No beams", onclick: () => bulk(scope(), (_k, s) => (s.effect ? { effect: null } : null)) }),
    h("button", { text: "No map icons", onclick: () => bulk(scope(), (_k, s) => (s.icon ? { icon: null } : null)) }),
    h("button", {
      class: "danger", text: "Reset looks",
      onclick: () => change((r) => { for (const g of scope()) for (const t of g.tiers) delete r.styles?.[`${g.type}|${t.tier}`]; }),
    }));

  const body = h("div", { class: "looks" },
    explainer("rules", "Rules", "Every rule of the filter, section by section, with its label as it looks in game. Uncheck a rule to hide what it shows (or check it to show what it hides). Change colors, size, beam, map icon and sound right here. Ctrl+click a label to see the rule in the Filter Output. Your changes stay when NeverSink updates the filter."),
    tools,
    groups.length ? null : h("p", { class: "muted", text: "No rules match." }),
    ...groups.map((g) =>
      h("section", { class: "rule-group" },
        h("div", { class: "group-head" },
          h("div", { class: "group-title" }, h("span", { class: "group-medal" }, groupIcon(`${niceType(g)} ${g.type} ${g.section}`)),
            h("h3", { text: niceType(g) }, h("small", { class: "muted", text: `  ${g.type}` }))),
          changedIn(g)
            ? h("button", { class: "reset-group", text: "Reset", title: `Put every rule of ${niceType(g)} back to NeverSink's look`, onclick: () => change((r) => { for (const t of g.tiers) delete r.styles?.[`${g.type}|${t.tier}`]; }) })
            : null),
        ...g.tiers.map((t) => {
          const key = `${g.type}|${t.tier}`;
          const changed = !!S.doc.recipe.styles?.[key];
          const hidden = t.action === "Hide";
          return h("div", { class: `rule-row${changed ? " changed" : ""}${hidden ? " off" : ""}` },
            h("label", { class: "vis", title: hidden ? "Hidden: click to show" : "Shown: click to hide" },
              h("input", { type: "checkbox", checked: !hidden, onchange: (e: Event) => setStyle(key, { hide: !(e.target as HTMLInputElement).checked }) }),
              h("span", { text: hidden ? "Hidden" : "Shown" })),
            h("div", { class: "rule-sample", title: "Ctrl+click: show this rule in the Filter Output", onclick: (e: MouseEvent) => (e.ctrlKey || e.metaKey) && showRuleOf(g.type, t.tier) }, withCard(labelEl(t.sample, { ...t.style, hide: false }, { beam: true, scale: 0.85 }), { title: t.sample, sub: `${niceType(g)} · ${niceTier(t.tier)}`, nodeIndex: t.blocks[0], block: S.out.nodes[t.blocks[0]] as Block, style: t.style }), h("div", { class: "tier-name", text: niceTier(t.tier) })),
            styleControls(t.style, (p) => setStyle(key, p)),
            changed ? h("button", { class: "reset", text: "↺", title: "Back to NeverSink's look", onclick: () => resetStyle(key) }) : h("span", { class: "reset-space" }),
          );
        }),
      )),
  );
  clear(root, h("div", { class: "rules-tab" }, side, body));
}

export function refocus(root: HTMLElement, sel: string): void {
  const el = root.querySelector(sel) as HTMLInputElement | null;
  if (el) {
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }
}

export function openLooks(type: string): void {
  const g = S.groups.find((x) => x.type === type);
  if (g) {
    section = g.section;
    filterText = "";
  }
}
