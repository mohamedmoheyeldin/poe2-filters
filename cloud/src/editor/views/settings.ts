/** Settings: filter name, game folder, account, import/export, help boxes, local data. */
import { clear, download, h, toast } from "../dom";
import { folderSupported, forgetFolder, pickFolder, savedFolder } from "../folder";
import { commit, S } from "../state";
import { resetExplainers, sectionTitle } from "../ui";
import { importDialog } from "./start";

export function renderSettings(root: HTMLElement): void {
  const folderLine = h("span", { class: "muted", text: "…" });
  savedFolder().then((d) => (folderLine.textContent = d ? `Saving into: ${d.name}` : "No folder selected yet"));
  clear(root, h("div", { class: "settings" },
    sectionTitle("Settings"),
    h("section", { class: "panel" },
      h("h3", { text: "Filter name" }),
      h("p", { class: "muted", text: "The name of the file and of the filter in game (letters, numbers and spaces)." }),
      h("input", { class: "wide-input", value: S.doc.name, maxLength: 64, onchange: (e: Event) => { S.doc.name = (e.target as HTMLInputElement).value.replace(/[^\x20-\x7E]/g, "").trim().slice(0, 64) || "My filter"; commit(); } })),
    h("section", { class: "panel" },
      h("h3", { text: "Game folder" }),
      folderSupported()
        ? h("div", {},
            h("p", { class: "muted", text: "Pick Documents › My Games › Path of Exile 2 once. Then “Save to file” writes the filter there directly; in game, press Refresh next to the filter." }),
            h("p", {}, folderLine),
            h("div", { class: "row" },
              h("button", { text: "Change game folder", onclick: async () => { try { const d = await pickFolder(); toast(`Saving into ${d.name}`); renderSettings(root); } catch { /* cancelled */ } } }),
              h("button", { text: "Forget folder", onclick: async () => { await forgetFolder(); renderSettings(root); } })))
        : h("p", { class: "muted", text: "Your browser can't write to folders. Use Download, then move the file to Documents › My Games › Path of Exile 2 (Chrome and Edge can save there directly)." })),
    !S.poeSync ? null : h("section", { class: "panel" },
      h("h3", { text: "Account" }),
      S.me
        ? h("p", {}, `Signed in as ${S.me.account_name}${S.me.demo ? " (practice account)" : ""}. `, h("a", { href: "/dashboard", text: "Manage on the dashboard" }))
        : h("p", {}, h("a", { href: "/oauth/start?flow=web", text: "Log in with Path of Exile" }), " to save filters online and keep them on your account (PC, Xbox, PlayStation).")),
    h("section", { class: "panel" },
      h("h3", { text: "Import and export" }),
      h("div", { class: "row" },
        h("button", { text: "Import (.filter, share code or file)", onclick: () => importDialog() }),
        h("button", { text: "Export my changes (.json)", onclick: () => download(`${S.doc.name}.poe2filters.json`, JSON.stringify({ name: S.doc.name, recipe: S.doc.recipe }, null, 2), "application/json") }))),
    h("section", { class: "panel" },
      h("h3", { text: "Help boxes" }),
      h("button", { text: "Show all explainers again", onclick: () => { resetExplainers(); toast("Explainers are back"); } })),
    h("section", { class: "panel" },
      h("h3", { text: "Data in this browser" }),
      h("p", { class: "muted", text: "Your filters are saved in this browser. Clearing removes them here (filters saved to your account stay there)." }),
      h("button", { class: "danger", text: "Clear everything in this browser", onclick: () => {
        if (!confirm("Remove all your filters and settings from this browser?")) return;
        Object.keys(localStorage).filter((k) => k.startsWith("poe2f.")).forEach((k) => localStorage.removeItem(k));
        location.reload();
      } })),
  ));
}
