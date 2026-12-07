/** Changelog: what NeverSink changed in its releases, and everything you changed. */
import { ago, clear, h } from "../dom";
import { S } from "../state";
import { sectionTitle } from "../ui";
import { renderChanges } from "./changes";

export function renderChangelog(root: HTMLElement): void {
  const rel = S.catalog?.release;
  const mine = h("div");
  renderChanges(mine);
  clear(root, h("div", { class: "changelog" },
    sectionTitle("Your changes", "Your filter is NeverSink's filter plus these changes, applied again to every new NeverSink release."),
    mine,
    sectionTitle("NeverSink's changes", rel?.committed_at ? `Version ${rel.version ?? "?"}, released ${ago(rel.committed_at)}. Your filter already uses it.` : "From NeverSink's repository."),
    ...(rel?.changes ?? []).map((c) => h("section", { class: "panel" }, h("h3", { text: c.title }), h("ul", {}, ...c.lines.map((l) => h("li", { text: l }))))),
    rel ? h("p", { class: "center" }, h("a", { href: rel.source, text: "NeverSink's filter repository" })) : null,
  ));
}
