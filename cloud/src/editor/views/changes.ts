/** Everything the player changed, in one list, each with its own undo. */
import type { Style } from "../../filter/style";
import { clear, h } from "../dom";
import { labelEl } from "../label";
import { change, changeCount, niceTier, resetStyle, S } from "../state";

const GLOBAL_NAMES: Record<string, string> = {
  noSizes: "All sizes removed", noBg: "All background colors removed", noBorder: "All border colors removed", noText: "All text colors removed",
  noSounds: "All sounds removed", noIcons: "All map icons removed", noBeams: "All beams removed", maxSize: "All labels at maximum size",
  sizeShift: "All sizes moved by", sizeMin: "Sizes squeezed, smallest", bgOpacity: "Background opacity %",
};
const WHAT: Record<keyof Style, string> = { text: "text color", border: "border", bg: "background", size: "size", sound: "sound", effect: "beam", icon: "map icon", hide: "visibility", dropSound: "drop sound", dropSoundIfAlert: "drop sound with an alert" };

export function renderChanges(root: HTMLElement, embedded = false): void {
  const r = S.doc.recipe;
  const groupTitle = (type: string) => S.groups.find((g) => g.type === type)?.title.replace(/^\[\d+\]\s*/, "") ?? type;
  const moves = Object.entries(r.tiers ?? {}).flatMap(([type, m]) => Object.entries(m).map(([item, tier]) => ({ type, item, tier })));
  const looks = Object.entries(r.styles ?? {});
  const total = changeCount(r);

  clear(root, h("div", { class: "changes" },
    embedded ? null : h("h2", { text: `My changes (${total})` }),
    embedded ? null : h("p", { class: "explain", text: "Your filter is the filter you picked plus these changes. When its item tiers are updated, the changes are applied again, so your filter stays current without redoing anything." }),
    total === 0 ? h("div", { class: "panel empty-state" }, h("p", { class: "muted", text: "No changes yet: this is the filter as you picked it. Everything you change on the other tabs shows up here, each with its own Undo." })) : null,
    S.out.report.skipped.length ? h("div", { class: "banner", text: `Left out (they don't fit the newest version of the filter): ${S.out.report.skipped.join("; ")}` }) : null,
    moves.length
      ? h("section", { class: "panel" }, h("h3", { text: `Tier moves (${moves.length})` }),
          h("table", { class: "list" }, ...moves.map((m) =>
            h("tr", {},
              h("td", { text: m.item }),
              h("td", { class: "muted", text: groupTitle(m.type) }),
              h("td", { text: `${niceTier(S.baseItemTiers.get(m.type)?.get(m.item) ?? "new")} → ${niceTier(m.tier)}` }),
              h("td", {}, h("button", { text: "Undo", onclick: () => change((x) => { delete x.tiers?.[m.type]?.[m.item]; }) }))))))
      : null,
    looks.length
      ? h("section", { class: "panel" }, h("h3", { text: `Look changes (${looks.length})` }),
          h("table", { class: "list" }, ...looks.map(([key, s]) => {
            const [type, tier] = key.split("|");
            const g = S.groups.find((x) => x.type === type);
            const t = g?.tiers.find((x) => x.tier === tier);
            return h("tr", {},
              h("td", {}, t ? labelEl(t.sample, { ...t.style, hide: false }, { scale: 0.75 }) : h("span", { text: tier })),
              h("td", { class: "muted", text: `${groupTitle(type)} · ${niceTier(tier)}` }),
              h("td", { text: (Object.keys(s) as (keyof Style)[]).map((k) => (k === "hide" ? (s.hide ? "hidden" : "shown") : WHAT[k])).join(", ") }),
              h("td", {}, h("button", { text: "Undo", onclick: () => resetStyle(key) })));
          })))
      : null,
    r.mods && Object.keys(r.mods).length
      ? h("section", { class: "panel" }, h("h3", { text: `Mod lists (${Object.keys(r.mods).length})` }),
          h("table", { class: "list" }, ...Object.entries(r.mods).map(([key, list]) =>
            h("tr", {}, h("td", { text: niceTier(key.split("|")[1]) }), h("td", { class: "muted", text: list.join(", ") }),
              h("td", {}, h("button", { text: "Undo", onclick: () => change((x) => { delete x.mods?.[key]; }) }))))))
      : null,
    r.global && Object.keys(r.global).length
      ? h("section", { class: "panel" }, h("h3", { text: `Global edits (${Object.keys(r.global).length})` }),
          h("table", { class: "list" }, ...Object.entries(r.global).map(([k, v]) =>
            h("tr", {}, h("td", { text: GLOBAL_NAMES[k] ?? k }), h("td", { class: "muted", text: typeof v === "number" ? String(v) : "" }),
              h("td", {}, h("button", { text: "Undo", onclick: () => change((x) => { if (x.global) { delete (x.global as Record<string, unknown>)[k]; if (!Object.keys(x.global).length) delete x.global; } }) }))))),
          h("a", { href: "#themes", text: "Open the Themes tab" }))
      : null,
    r.rules?.length
      ? h("section", { class: "panel" }, h("h3", { text: `Custom rules (${r.rules.length})` }),
          h("table", { class: "list" }, ...r.rules.map((rule) =>
            h("tr", {}, h("td", { text: rule.name || rule.conds.join(", ") }), h("td", { class: "muted", text: rule.on ? rule.action : "off" }),
              h("td", {}, h("button", { text: "Undo", onclick: () => change((x) => { x.rules = (x.rules ?? []).filter((y) => y.id !== rule.id); if (!x.rules.length) delete x.rules; }) }))))),
          h("a", { href: "#custom", text: "Edit custom rules" }))
      : null,
    r.top?.trim() || r.bottom?.trim() ? h("section", { class: "panel" }, h("h3", { text: "Free-text rules" }), h("a", { href: "#custom", text: "Edit free-text rules" })) : null,
    total ? h("button", { class: "danger", text: "Undo all changes", onclick: () => { if (confirm("Undo every change and go back to the filter as it started?")) change((x) => { delete x.tiers; delete x.styles; delete x.mods; delete x.fontShift; delete x.rules; delete x.top; delete x.bottom; delete x.global; if (x.prefs) { delete x.prefs.endgame; delete x.prefs.endgameHide; delete x.prefs.cls; delete x.prefs.asc; delete x.prefs.defense; delete x.prefs.defenseHide; } }); } }) : null,
  ));
}
