/** Changelog: what NeverSink changed in its releases, and everything you changed. */
import { ago, clear, h } from "../dom";
import { api, changeCount, niceTier, restoreSnapshot, S, snapshot, versions } from "../state";
import { sectionTitle } from "../ui";
import { isOriginalLook } from "../../filter/template";
import { OWN_BASE_VERSION } from "../../filter/own/rules";
import { renderChanges } from "./changes";

interface Move { type: string; item: string; from: string | null; to: string | null }
let moved: { key: string; from: string | null; moves: Move[] } | "loading" | null = null;

/** What NeverSink moved between tiers in its newest release, for the filter this one is built on. */
function movedPanel(root: HTMLElement): HTMLElement {
  const base = S.doc.recipe.base;
  const key = `${base.level}|${base.style}`;
  if (moved === null || (moved !== "loading" && moved.key !== key)) {
    moved = "loading";
    api<{ from: string | null; moves: Move[] }>(`/api/editor/moved?level=${base.level}&style=${encodeURIComponent(base.style)}`)
      .then((r) => { moved = { key, ...r }; })
      .catch(() => { moved = { key, from: null, moves: [] }; })
      .finally(() => { if (root.isConnected) renderChangelog(root); });
  }
  if (moved === "loading") return h("p", { class: "muted", text: "Looking up what moved…" });
  if (!moved.moves.length) return h("p", { class: "muted", text: moved.from === null ? "Nothing to compare with yet: only one NeverSink release is stored." : "No items changed tier in this release." });
  const mine = S.doc.recipe.tiers ?? {};
  const title = (type: string) => S.groups.find((g) => g.type === type)?.title.replace(/^\[\d+\]\s*/, "") ?? type;
  const byType = new Map<string, Move[]>();
  for (const m of moved.moves) byType.set(m.type, [...(byType.get(m.type) ?? []), m]);
  return h("div", {},
    h("p", { class: "explain", text: `${moved.moves.length} items changed tier since version ${moved.from ?? "?"}. Items you placed yourself stay where you put them (marked “yours”).` }),
    ...[...byType].map(([type, list]) => h("details", { class: "panel" },
      h("summary", { text: `${title(type)} (${list.length})` }),
      h("table", { class: "list" }, ...list.map((m) => h("tr", {},
        h("td", { text: m.item }),
        h("td", { text: `${m.from ? niceTier(m.from) : "new"} → ${m.to ? niceTier(m.to) : "removed"}` }),
        h("td", { class: "muted small", text: mine[type]?.[m.item] ? `yours: ${niceTier(mine[type][m.item])}` : "" })))))));
}

export function renderChangelog(root: HTMLElement): void {
  const rel = S.catalog?.release;
  const mine = h("div");
  renderChanges(mine, true);
  const hist = versions();
  clear(root, h("div", { class: "changelog" },
    sectionTitle("Version history", "Saved in this browser when you download, save to file or publish, or when you save one yourself."),
    h("div", { class: "panel" },
    h("div", { class: "row" }, h("button", { text: "Save this version now", onclick: () => { snapshot("Saved by you"); renderChangelog(root); } })),
    hist.length
      ? h("table", { class: "list" }, ...hist.map((v) => h("tr", {},
          h("td", {}, h("b", { text: v.label }), h("div", { class: "muted small", text: `${new Date(v.at * 1000).toLocaleString()} · ${v.name}` })),
          h("td", {}, h("button", { text: "Restore", onclick: () => { if (confirm("Go back to this version? Your current filter is saved in the history first.")) restoreSnapshot(v); } })))))
      : h("p", { class: "muted", text: "No saved versions yet. One is saved each time you download, save to file or publish." })),
    sectionTitle(`Your changes (${changeCount(S.doc.recipe)})`, "Your filter is the filter you picked plus these changes, applied again whenever its item tiers are updated."),
    mine,
    ...(isOriginalLook(S.doc.recipe.look)
      ? [sectionTitle("Item tier updates", `This filter uses poe2filters.com's own item tiers (version ${OWN_BASE_VERSION}). When they change, your filter picks them up and keeps your changes.`)]
      : [
          sectionTitle("NeverSink's changes", rel?.committed_at ? `Version ${rel.version ?? "?"}, released ${ago(rel.committed_at)}. Your filter already uses it.` : "From NeverSink's repository."),
          sectionTitle("What moved", "Items NeverSink put in a different tier in this release."),
          movedPanel(root),
          ...(rel?.changes ?? []).map((c) => h("section", { class: "panel" }, h("h3", { text: c.title }), h("ul", {}, ...c.lines.map((l) => h("li", { text: l }))))),
          rel ? h("p", { class: "center" }, h("a", { href: rel.source, text: "NeverSink's filter repository" })) : null,
        ]),
  ));
}
