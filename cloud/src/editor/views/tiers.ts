/**
 * Tier Lists: one page per kind of item (Currency, Uniques, ...), columns S..F with coloured
 * headers, items grouped by category. Drag an item to another column (or tap it, then tap a
 * column). Ctrl+click an item to see its rule in the Filter Output.
 */
import { readStyle } from "../../filter/style";
import { clear, h } from "../dom";
import { labelEl } from "../label";
import { displayOrder, pageItems, RANK_INFO, RANKS, tierForRank, type Rank, type RankedItem } from "../ranks";
import { change, moveItem, niceTier, S } from "../state";
import { explainer } from "../ui";
import { showRuleOf } from "./output";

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

export function renderTiers(root: HTMLElement): void {
  const pages = displayOrder();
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
              title: `${it.item} · ${niceTier(it.tier)}${from ? ` (NeverSink: ${niceTier(from)})` : ""}\nDrag to another tier · Ctrl+click: show its rule`,
              ondragstart: (e: DragEvent) => e.dataTransfer?.setData("text/x-item", JSON.stringify(it)),
              onclick: (e: MouseEvent) => {
                if (e.ctrlKey || e.metaKey) return showRuleOf(it.type, it.tier);
                picked = picked?.item === it.item && picked?.type === it.type ? null : it;
                renderTiers(root);
              },
            },
              labelEl(it.item, look, { scale: 0.62, icon: false }),
              from ? h("button", { class: "undo-move", text: "↺", title: "Back to NeverSink's tier", onclick: (e: MouseEvent) => { e.stopPropagation(); change((r) => { delete r.tiers?.[it.type]?.[it.item]; }); } }) : null);
          }))),
      count ? null : h("div", { class: "rank-empty", text: picked ? "Tap to move here" : "Nothing here" }));
  };

  clear(root, h("div", { class: "tiers" },
    h("div", { class: "page-intro" },
      h("p", { text: "Drag & drop items to the tier you want. Items keep the tier you give them when NeverSink updates; ↺ puts one back. Ctrl+click an item to see its rule." }),
      h("div", { class: "intro-btns" },
        h("button", { text: `Reset changed ${page.name} tiers`, disabled: !changedHere, onclick: () => change((r) => { for (const t of pageTypes) delete r.tiers?.[t]; }) }),
        h("button", { text: "Reset all changed tiers", disabled: !changedAll, onclick: () => change((r) => { delete r.tiers; }) }))),
    h("div", { class: "subtabs" }, ...pages.map((p) =>
      h("button", { class: p.id === page.id ? "on" : "", text: p.name, onclick: () => { pageId = p.id; category = ""; picked = null; renderTiers(root); } }))),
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
