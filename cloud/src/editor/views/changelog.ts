/** Changelog: saved versions and everything you changed. */
import { clear, h } from "../dom";
import { changeCount, restoreSnapshot, S, snapshot, versions } from "../state";
import { sectionTitle } from "../ui";
import { OWN_BASE_VERSION } from "../../filter/own/rules";
import { renderChanges } from "./changes";


export function renderChangelog(root: HTMLElement): void {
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
    sectionTitle("Item tier updates", `This filter uses poe2filters.com's own item tiers (version ${OWN_BASE_VERSION}). When they change, your filter picks them up and keeps your changes.`),
  ));
}
