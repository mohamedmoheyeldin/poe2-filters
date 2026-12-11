/**
 * Tier Lists: one page per kind of item (Currency, Uniques, ...), columns S..F with colored
 * headers, items grouped by category. Drag an item to another column (or tap it, then tap a
 * column). Ctrl+click an item to see its rule in the Filter Output.
 */
import { readStyle } from "../../filter/style";
import { listOf, type Block } from "../../filter/parse";
import { clear, h } from "../dom";
import { labelEl } from "../label";
import { displayOrder, pageItems, RANK_INFO, RANKS, tierForRank, type Rank, type RankedItem } from "../ranks";
import { change, moveItem, niceTier, S } from "../state";
import { explainer } from "../ui";
import { withCard } from "../hovercard";
import { showRuleOf } from "./output";
import { dismissTierChanges, tierChanges, when } from "../tierchanges";
import { itemLinks } from "../find";
import { byText } from "../../filter/order";

let pageId = "currency";
let category = "";
let search = "";
let picked: RankedItem | null = null;

export function openTier(type: string): void {
  const p = displayOrder().find((x) => x.test(type) && pageItems(x).some((g) => g.type === type));
  if (p) pageId = p.id;
  category = type;
}

function moved(it: RankedItem): string | null {
  if (S.doc.recipe.tiers?.[it.type]?.[it.item] === undefined) return null;
  return S.baseItemTiers.get(it.type)?.get(it.item) ?? "new";
}

function dropOn(rank: Rank, it: RankedItem) {
  const tiers = S.out.lists.get(it.type);
  if (!tiers) return;
  moveItem(it.type, it.item, tierForRank(tiers, rank));
}

const MOD_NAMES: Record<string, string> = { boots: "Boots", amulets: "Amulets", casterweapons: "Caster weapons", sceptres: "Sceptres", ranged: "Ranged weapons", spears: "Spears", "2handed": "Two-handed weapons" };

/** Mods: the base's mod-based rules (identified items worth showing for their mods). Editable lists. */
function renderMods(root: HTMLElement, tabs: HTMLElement): void {
  const rules = S.out.nodes
    .map((n, i) => ({ n, i }))
    .filter((x): x is { n: Block; i: number } => x.n.kind === "block" && !!x.n.type && !!x.n.tier && x.n.lines.some((l) => l.startsWith("HasExplicitMod")))
    .filter(({ n }) => !listOf(n.lines.find((l) => l.startsWith("HasExplicitMod"))!).values.every((v) => v.length === 1));
  const all = new Set<string>();
  for (const n of S.baseNodes) if (n.kind === "block") for (const l of n.lines) if (l.startsWith("HasExplicitMod")) listOf(l).values.forEach((v) => v.length > 1 && all.add(v));
  const cards = rules.map(({ n, i }) => {
    const key = `${n.type}|${n.tier}`;
    const mods = listOf(n.lines.find((l) => l.startsWith("HasExplicitMod"))!).values;
    const name = MOD_NAMES[n.tier!.replace(/^cm/, "")] ?? niceTier(n.tier!);
    const changed = !!S.doc.recipe.mods?.[key];
    const setMods = (list: string[]) => change((r) => { (r.mods ??= {})[key] = list; });
    const input = h("input", { placeholder: "Add a mod (e.g. Merciless)", attrs: { list: "dl-mods" } }) as HTMLInputElement;
    const add = () => { const v = input.value.trim().replaceAll('"', ""); if (v && !mods.includes(v)) setMods([...mods, v]); };
    input.addEventListener("keydown", (e) => e.key === "Enter" && add());
    return h("section", { class: `mod-card${changed ? " changed" : ""}` },
      h("div", { class: "mod-head" },
        withCard(labelEl(name, { ...readStyle(n), hide: false }, { scale: 0.8 }), { title: `Identified ${name.toLowerCase()} with these mods`, sub: "Shown when an identified item has at least one of the mods", nodeIndex: i, block: n, style: readStyle(n) }),
        changed ? h("button", { class: "small-btn", text: "↺ Default list", onclick: () => change((r) => { if (r.mods) delete r.mods[key]; }) }) : null),
      h("div", { class: "mod-chips" }, ...mods.map((m) => h("span", { class: "mod-chip" }, m, h("button", { class: "x", text: "×", title: `Remove ${m}`, onclick: () => setMods(mods.filter((x) => x !== m)) }))),
        mods.length ? null : h("span", { class: "muted", text: "No mods: this rule is off." })),
      h("div", { class: "row" }, input, h("button", { text: "Add", onclick: add })));
  });
  clear(root, h("div", { class: "tiers" },
    h("div", { class: "page-intro" }, h("p", { text: "Identified items with certain mods are highlighted. Add or remove mods to match your build. Your lists stay when the filter updates." })),
    tabs,
    explainer("tiers-mods", "Mods", "Each card is one kind of item. An identified item of that kind is highlighted when it has at least one of these mods (prefix or suffix names, as shown in game). Hover the label to see the rule; Ctrl+click it to see it in the Filter Output."),
    h("datalist", { id: "dl-mods" }, ...[...all].sort(byText).map((m) => h("option", { value: m }))),
    cards.length ? h("div", { class: "mod-grid" }, ...cards) : h("p", { class: "muted", text: "This filter has no mod-based rules." })));
}

let changesOpen = false;

/** Items that changed tier since the last visit (rule updates and price moves). */
function changesPanel(rerender: () => void): HTMLElement | null {
  const c = tierChanges();
  if (!c) return null;
  const up = c.list.filter((x) => x.dir > 0).length;
  const down = c.list.filter((x) => x.dir < 0).length;
  const shown = changesOpen ? c.list : c.list.slice(0, 8);
  return h("section", { class: "panel tier-changes" },
    h("div", { class: "tc-head" },
      h("h3", { text: `${c.list.length} item${c.list.length === 1 ? "" : "s"} changed tier since ${when(c.since)}` }),
      h("span", { class: "muted small", text: `${up} up · ${down} down · from the filter's updates (your own moves aren't counted)` }),
      h("button", { class: "link", text: "Dismiss", onclick: () => { dismissTierChanges(); rerender(); } })),
    h("ul", { class: "tc-list" }, ...shown.map((x) => h("li", { class: x.dir > 0 ? "up" : x.dir < 0 ? "down" : "" },
      h("span", { class: "tc-dir", "aria-label": x.dir > 0 ? "Up" : x.dir < 0 ? "Down" : "Moved", text: x.dir > 0 ? "▲" : x.dir < 0 ? "▼" : "↔" }),
      h("button", { class: "link tc-item", text: x.item, title: "Open its tier list", onclick: () => { openTier(x.type); search = x.item; rerender(); } }),
      h("span", { class: "muted", text: `${x.section}: ${x.from} → ${x.to}` }),
      itemLinks(x.item)))),
    c.list.length > 8 ? h("button", { class: "link", text: changesOpen ? "Show fewer" : `Show all ${c.list.length}`, onclick: () => { changesOpen = !changesOpen; rerender(); } }) : null);
}

export function renderTiers(root: HTMLElement): void {
  const pages = displayOrder();
  const subtabs = h("div", { class: "subtabs" },
    ...pages.map((p) => h("button", { class: p.id === pageId ? "on" : "", text: p.name, onclick: () => { pageId = p.id; category = ""; picked = null; renderTiers(root); } })),
    h("button", { class: pageId === "mods" ? "on" : "", text: "Mods", onclick: () => { pageId = "mods"; renderTiers(root); } }));
  if (pageId === "mods") return renderMods(root, subtabs);
  const page = pages.find((p) => p.id === pageId) ?? pages[0];
  let groups = pageItems(page);
  const pageTypes = new Set(groups.map((g) => g.type));
  if (category && !pageTypes.has(category)) category = "";
  if (category) groups = groups.filter((g) => g.type === category);
  const q = search.trim().toLowerCase();
  const changedHere = [...pageTypes].reduce((n, t) => n + Object.keys(S.doc.recipe.tiers?.[t] ?? {}).length, 0);
  const changedAll = Object.values(S.doc.recipe.tiers ?? {}).reduce((n, m) => n + Object.keys(m).length, 0);

  // Find the example label look of each rank (first list of the page that has it).
  const rankStyle = new Map<Rank, ReturnType<typeof readStyle>>();
  for (const g of pageItems(page)) {
    const tiers = S.out.lists.get(g.type) ?? [];
    for (const it of g.items) {
      if (rankStyle.has(it.rank)) continue;
      const t = tiers.find((x) => x.tier === it.tier);
      if (t) rankStyle.set(it.rank, readStyle(t.blocks[0]));
    }
  }

  const rankBox = (rank: Rank) => {
    const info = RANK_INFO[rank];
    const cats = groups
      .map((g) => ({ ...g, items: g.items.filter((i) => i.rank === rank && (!q || i.item.toLowerCase().includes(q))).sort((a, b) => a.item.localeCompare(b.item)) }))
      .filter((g) => g.items.length);
    const count = cats.reduce((n, g) => n + g.items.length, 0);
    const style = rankStyle.get(rank);
    return h("div", {
      class: `rank rank-${rank.toLowerCase()}${picked ? " can-drop" : ""}`,
      ondragover: (e: DragEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).classList.add("over"); },
      ondragleave: (e: DragEvent) => (e.currentTarget as HTMLElement).classList.remove("over"),
      ondrop: (e: DragEvent) => {
        e.preventDefault();
        const raw = e.dataTransfer?.getData("text/x-item");
        if (raw) dropOn(rank, JSON.parse(raw));
      },
      onclick: (e: MouseEvent) => {
        if (picked && !(e.target as HTMLElement).closest(".ti")) {
          dropOn(rank, picked);
          picked = null;
        }
      },
    },
      h("div", { class: "rank-head" }, h("span", { text: `${info.name} - ${info.color === "visible" ? "Visible" : info.color === "hidden" ? "Hidden" : info.color.charAt(0).toUpperCase() + info.color.slice(1)}` }),
        h("i", { class: `dot dot-${rank.toLowerCase()}` })),
      h("div", { class: "rank-sub", text: `${count} item${count === 1 ? "" : "s"} · ${info.note}` }),
      ...cats.map((g) =>
        h("div", { class: "cat" },
          h("div", { class: "cat-title", text: g.title }),
          ...g.items.map((it) => {
            const from = moved(it);
            const tiers = S.out.lists.get(it.type) ?? [];
            const st = tiers.find((t) => t.tier === it.tier);
            const look = st ? { ...readStyle(st.blocks[0]), hide: false } : style ?? {};
            return h("div", {
              class: `ti${from ? " moved" : ""}${picked?.item === it.item && picked?.type === it.type ? " picked" : ""}`,
              draggable: true,
              title: `${it.item} · ${niceTier(it.tier)}${from ? ` (default: ${niceTier(from)})` : ""}\nDrag to another tier · Ctrl+click: show its rule`,
              ondragstart: (e: DragEvent) => e.dataTransfer?.setData("text/x-item", JSON.stringify(it)),
              onclick: (e: MouseEvent) => {
                if (e.ctrlKey || e.metaKey) return showRuleOf(it.type, it.tier);
                picked = picked?.item === it.item && picked?.type === it.type ? null : it;
                renderTiers(root);
              },
            },
              withCard(labelEl(it.item, look, { scale: 0.62, icon: false }), { title: it.item, sub: niceTier(it.tier), block: st?.blocks[0] ?? null, style: look, clickSound: false }),
              from ? h("button", { class: "undo-move", text: "↺", title: "Back to its default tier", onclick: (e: MouseEvent) => { e.stopPropagation(); change((r) => { delete r.tiers?.[it.type]?.[it.item]; }); } }) : null);
          }))),
      count ? null : h("div", { class: "rank-empty", text: picked ? "Tap to move here" : "Nothing here" }));
  };

  clear(root, h("div", { class: "tiers" },
    changesPanel(() => renderTiers(root)),
    h("div", { class: "page-intro" },
      h("p", { text: "Drag & drop items to the tier you want. Items keep the tier you give them when the filter updates; ↺ puts one back. Ctrl+click an item to see its rule." }),
      h("div", { class: "intro-btns" },
        h("button", { text: `Reset changed ${page.name} tiers`, disabled: !changedHere, onclick: () => change((r) => { for (const t of pageTypes) delete r.tiers?.[t]; }) }),
        h("button", { text: "Reset all changed tiers", disabled: !changedAll, onclick: () => change((r) => { delete r.tiers; }) }))),
    subtabs,
    explainer(`tiers-${page.id}`, `Tier list: ${page.name}`, page.explain),
    h("div", { class: "tier-tools" },
      h("label", { class: "inline" }, h("span", { text: "Category" }),
        h("select", { onchange: (e: Event) => { category = (e.target as HTMLSelectElement).value; renderTiers(root); } },
          h("option", { value: "", text: "All", selected: !category }),
          ...pageItems(page).map((g) => h("option", { value: g.type, text: g.title, selected: g.type === category })))),
      h("input", { type: "search", class: "search", placeholder: "Search by name…", value: search, oninput: (e: Event) => { search = (e.target as HTMLInputElement).value; renderTiers(root); const i = root.querySelector<HTMLInputElement>(".tier-tools .search"); i?.focus(); i?.setSelectionRange(search.length, search.length); } }),
      picked ? h("span", { class: "banner slim", text: `Moving “${picked.item}”: tap a tier column.` }) : null),
    h("div", { class: "rank-board" },
      ...RANKS.slice(0, 4).map((r) => h("div", { class: "rank-col" }, rankBox(r))),
      h("div", { class: "rank-col" }, rankBox("D"), rankBox("E"), rankBox("F"))),
  ));
}
