/** Tier lists: every item NeverSink tiers, in columns per tier. Drag (or tap, then tap a column) to move. */
import { itemTiers, USER_HIDDEN_TIER } from "../../filter/recipe";
import { readStyle, type Style } from "../../filter/style";
import { clear, h } from "../dom";
import { labelEl } from "../label";
import { moveItem, niceTier, niceType, S, change } from "../state";
import { refocus } from "./looks";

let current = "";
let search = "";
let picked: { type: string; item: string } | null = null;

interface Col {
  tier: string;
  style: Style;
  hidden: boolean;
  items: string[];
}

function typesWithLists(): { type: string; title: string; section: string }[] {
  const out: { type: string; title: string; section: string }[] = [];
  for (const type of S.out.lists.keys()) {
    const g = S.groups.find((x) => x.type === type);
    out.push({ type, title: g ? niceType(g) : type, section: (g?.section ?? "Other").replace(/^\[\[\d+\]\]\s*/, "") });
  }
  // Same name twice in a section (or same as the section): add what NeverSink calls the list.
  const dup = out.map((t) => out.filter((x) => x.section === t.section && x.title === t.title).length > 1 || t.title === t.section);
  out.forEach((t, i) => {
    if (dup[i]) t.title = `${t.title} · ${t.type.split("->").slice(-1)[0]}`;
  });
  return out;
}

function columns(type: string): Col[] {
  const tiers = S.out.lists.get(type) ?? [];
  const where = itemTiers(tiers);
  const cols: Col[] = tiers
    .filter((t) => t.tier !== USER_HIDDEN_TIER)
    .map((t) => ({ tier: t.tier, style: readStyle(t.blocks[0]), hidden: t.blocks[0].action === "Hide", items: [] }));
  const hiddenCol: Col = { tier: USER_HIDDEN_TIER, style: { hide: true, text: [150, 150, 150, 255], bg: [20, 20, 20, 200] }, hidden: true, items: [] };
  cols.push(hiddenCol);
  for (const [item, tier] of where) (cols.find((c) => c.tier === tier) ?? hiddenCol).items.push(item);
  for (const c of cols) c.items.sort((a, b) => a.localeCompare(b));
  return cols;
}

function moved(type: string, item: string): string | null {
  const r = S.doc.recipe.tiers?.[type]?.[item];
  if (r === undefined) return null;
  return S.baseItemTiers.get(type)?.get(item) ?? "new";
}

export function renderTiers(root: HTMLElement): void {
  const types = typesWithLists();
  if (!types.some((t) => t.type === current)) current = (types.find((t) => t.type === "currency") ?? types[0])?.type ?? "";
  const q = search.trim().toLowerCase();

  // Find any item across all lists.
  const hits: { type: string; item: string; tier: string }[] = [];
  if (q.length >= 2) {
    for (const [type, tiers] of S.out.lists) for (const [item, tier] of itemTiers(tiers)) if (item.toLowerCase().includes(q)) hits.push({ type, item, tier });
  }

  const bySection = new Map<string, typeof types>();
  for (const t of types) bySection.set(t.section, [...(bySection.get(t.section) ?? []), t]);
  const changedCount = (type: string) => Object.keys(S.doc.recipe.tiers?.[type] ?? {}).length;

  const side = h("nav", { class: "side" },
    h("input", { type: "search", placeholder: "Find an item (e.g. Divine)…", value: search, oninput: (e: Event) => { search = (e.target as HTMLInputElement).value; renderTiers(root); refocus(root, ".side input"); } }),
    q.length >= 2
      ? h("div", { class: "hits" }, hits.length ? null : h("p", { class: "muted small", text: "Nothing found." }),
          ...hits.slice(0, 40).map((x) => h("button", { class: "side-item", onclick: () => { current = x.type; search = ""; renderTiers(root); } },
            h("span", { text: x.item }), h("small", { class: "muted", text: ` ${types.find((t) => t.type === x.type)?.title ?? x.type} · ${niceTier(x.tier)}` }))))
      : null,
    ...[...bySection].map(([sec, list]) =>
      h("div", { class: "side-group" }, h("div", { class: "side-head", text: sec }),
        ...list.map((t) => h("button", { class: `side-item${t.type === current ? " on" : ""}`, onclick: () => { current = t.type; picked = null; renderTiers(root); window.scrollTo(0, 0); } },
          h("span", { text: t.title }), changedCount(t.type) ? h("b", { class: "badge", text: String(changedCount(t.type)) }) : null)))),
  );

  const info = types.find((t) => t.type === current);
  const cols = columns(current);
  const drop = (tier: string) => (e: DragEvent) => {
    e.preventDefault();
    const item = e.dataTransfer?.getData("text/x-item");
    if (item) moveItem(current, item, tier);
  };

  const board = h("div", { class: "tier-board" },
    ...cols.map((c) =>
      h("div", {
        class: `tier-col${c.hidden ? " hidden-col" : ""}${picked ? " can-drop" : ""}`,
        ondragover: (e: DragEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).classList.add("over"); },
        ondragleave: (e: DragEvent) => (e.currentTarget as HTMLElement).classList.remove("over"),
        ondrop: drop(c.tier),
        onclick: (e: MouseEvent) => {
          if (picked && !(e.target as HTMLElement).closest(".tier-item")) {
            moveItem(picked.type, picked.item, c.tier);
            picked = null;
          }
        },
      },
        h("div", { class: "tier-head" }, labelEl(niceTier(c.tier), { ...c.style, hide: false }, { scale: 0.8, icon: true }),
          c.hidden ? h("span", { class: "eye-off", title: "Items here are hidden", text: "hidden" }) : null,
          h("small", { class: "muted", text: `${c.items.length}` })),
        h("div", { class: "tier-items" },
          ...c.items.map((item) => {
            const from = moved(current, item);
            return h("div", {
              class: `tier-item${from ? " moved" : ""}${picked?.item === item ? " picked" : ""}`,
              draggable: true,
              title: from ? `Moved by you (NeverSink: ${niceTier(from)})` : "Drag to another tier, or tap and then tap a tier",
              ondragstart: (e: DragEvent) => e.dataTransfer?.setData("text/x-item", item),
              onclick: () => { picked = picked?.item === item ? null : { type: current, item }; renderTiers(root); },
            },
              labelEl(item, { ...c.style, hide: false }, { scale: 0.72, icon: false }),
              from ? h("button", { class: "undo-move", text: "↺", title: "Back to NeverSink's tier", onclick: (e: MouseEvent) => { e.stopPropagation(); change((r) => { delete r.tiers?.[current]?.[item]; }); } }) : null);
          })),
      )),
  );

  const body = h("div", { class: "tiers" },
    h("div", { class: "tiers-head" },
      h("h2", { text: info?.title ?? "Tier lists" }),
      h("p", { class: "explain", text: "NeverSink sorts these items into tiers by value. Drag an item to another tier to change how it looks and sounds, or to Hidden by you to hide it. Your moves stay when NeverSink updates the filter." }),
      picked ? h("p", { class: "banner", text: `Moving “${picked.item}”: tap the tier to put it in.` }) : null,
      changedCount(current)
        ? h("button", { class: "danger small-btn", text: `Undo my ${changedCount(current)} move(s) here`, onclick: () => change((r) => { if (r.tiers) delete r.tiers[current]; }) })
        : null),
    board);
  clear(root, h("div", { class: "split" }, side, body));
}

export function openTier(type: string): void {
  current = type;
  search = "";
}
