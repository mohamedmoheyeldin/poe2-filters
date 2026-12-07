/** Changelog: what NeverSink changed in its releases, and everything you changed. */
import { ago, clear, h } from "../dom";
import { restoreSnapshot, S, snapshot, versions } from "../state";
import { sectionTitle } from "../ui";
import { renderChanges } from "./changes";

export function renderChangelog(root: HTMLElement): void {
  const rel = S.catalog?.release;
  const mine = h("div");
  renderChanges(mine);
  const hist = versions();
  clear(root, h("div", { class: "changelog" },
    sectionTitle("Version history", "Saved in this browser when you download, save to file or publish, or when you save one yourself."),
    h("div", { class: "row" }, h("button", { text: "Save this version now", onclick: () => { snapshot("Saved by you"); renderChangelog(root); } })),
    hist.length
      ? h("table", { class: "list" }, ...hist.map((v) => h("tr", {},
          h("td", {}, h("b", { text: v.label }), h("div", { class: "muted small", text: `${new Date(v.at * 1000).toLocaleString()} · ${v.name}` })),
          h("td", {}, h("button", { text: "Restore", onclick: () => { if (confirm("Go back to this version? Your current filter is saved in the history first.")) restoreSnapshot(v); } })))))
      : h("p", { class: "muted", text: "No saved versions yet." }),
    sectionTitle("Your changes", "Your filter is NeverSink's filter plus these changes, applied again to every new NeverSink release."),
    mine,
    sectionTitle("NeverSink's changes", rel?.committed_at ? `Version ${rel.version ?? "?"}, released ${ago(rel.committed_at)}. Your filter already uses it.` : "From NeverSink's repository."),
    ...(rel?.changes ?? []).map((c) => h("section", { class: "panel" }, h("h3", { text: c.title }), h("ul", {}, ...c.lines.map((l) => h("li", { text: l }))))),
    rel ? h("p", { class: "center" }, h("a", { href: rel.source, text: "NeverSink's filter repository" })) : null,
  ));
}
