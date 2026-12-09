/** Settings: export/import with the filter's name and details, game folder, account, import/export, help boxes, local data. */
import { clear, h, toast } from "../dom";
import { exportBackup, exportFilterFile, exportFilterSettings, pickBackup } from "../backup";
import { folderSupported, forgetFolder, savedFolder } from "../folder";
import { chooseGameFolder } from "../gamefolder";
import { S, savedPublisher } from "../state";
import { filterDetails } from "./details";

import { resetExplainers, sectionTitle } from "../ui";
import { importDialog } from "./start";

export function renderSettings(root: HTMLElement): void {
  const folderLine = h("span", { class: "muted", text: "…" });
  savedFolder().then((d) => (folderLine.textContent = d ? `Saving into: ${d.name}` : "No folder selected yet"));
  clear(root, h("div", { class: "settings" },
    sectionTitle("Settings", "Your filter's name, export and import, where it's saved, your publisher profile, and data kept in this browser."),
    ioPanel(),
    h("section", { class: "panel" },
      h("h3", { text: "Game folder" }),
      folderSupported()
        ? h("div", {},
            h("p", { class: "muted", text: "Pick Documents › My Games › Path of Exile 2 once. Then “Save to game folder” writes the filter there directly. In game, open Options › Game › Item Filter, pick it, and press Refresh after each save." }),
            h("p", {}, folderLine),
            h("div", { class: "row" },
              h("button", { text: "Change game folder", onclick: async () => { const d = await chooseGameFolder(); if (d) { toast(`Saving into ${d.name}`); renderSettings(root); } } }),
              h("button", { text: "Forget folder", onclick: async () => { await forgetFolder(); renderSettings(root); } })))
        : h("p", { class: "muted", text: "Your browser can't write to folders. Use Download, then move the file to Documents › My Games › Path of Exile 2 (Chrome and Edge can save there directly)." })),
    publisherPanel(),
    !S.poeSync ? null : h("section", { class: "panel" },
      h("h3", { text: "Account" }),
      S.me
        ? h("p", {}, `Signed in as ${S.me.account_name}${S.me.demo ? " (practice account)" : ""}. `, h("a", { href: "/dashboard", text: "Manage on the dashboard" }))
        : h("p", {}, h("a", { href: "/oauth/start?flow=web", text: "Log in with Path of Exile" }), " to save filters online and keep them on your account (PC, Xbox, PlayStation).")),
    h("section", { class: "panel" },
      h("h3", { text: "Help boxes" }),
      h("button", { text: "Show all explainers again", onclick: () => { resetExplainers(); toast("Explainers are back"); } })),
    h("section", { class: "panel" },
      h("h3", { text: "Data in this browser" }),
      h("p", { class: "muted", text: "Your filters are saved in this browser. Clearing removes them here. Your publisher key stays (remove it on your publisher profile page)." }),
      h("button", { class: "danger", text: "Clear everything in this browser", onclick: () => {
        if (!confirm("Remove all your filters and settings from this browser?")) return;
        Object.keys(localStorage).filter((k) => k.startsWith("poe2f.") && k !== "poe2f.publisher").forEach((k) => localStorage.removeItem(k));
        location.reload();
      } })),
  ));
}

/** Publisher profile (made and managed on /publisher; the key is shared with the website). */
function publisherPanel(): HTMLElement {
  const p = savedPublisher();
  return h("section", { class: "panel" },
    h("h3", { text: "Publisher profile" }),
    p
      ? h("div", {},
          h("p", {}, "Publishing as ", h("b", { text: `${p.publisher.displayName} #${p.publisher.tag}` }), p.backedUp ? "." : ". Your key isn't backed up yet: without it you can't update your filters later."),
          h("div", { class: "row" },
            h("a", { class: "btn", href: "/publisher", text: p.backedUp ? "Manage profile and key" : "Back up my key" }),
            h("a", { class: "btn", href: `/p/${p.publisher.id}`, text: "My public page" })))
      : h("div", {},
          h("p", { class: "muted", text: "To share filters with everyone you need a publisher profile: a name, an avatar and a private key. No account, email or password." }),
          h("div", { class: "row" },
            h("a", { class: "btn", href: "/publisher", text: "Make a profile or use my key" }))));
}

/** Export and import, in one place: each choice with one line on what it's for. */
export function ioPanel(): HTMLElement {
  const row = (title: string, text: string, btn: HTMLElement) =>
    h("div", { class: "io-row" }, h("div", { class: "io-text" }, h("b", { text: title }), h("span", { text })), btn);
  return h("section", { class: "panel io-panel", id: "export" },
    h("h3", { text: "Export and import" }),
    h("p", { class: "muted", text: "Your filters are saved in this browser. Export them to keep a copy, or to move them to another browser or computer." }),
    h("div", { class: "io-col io-details" },
      h("h4", { text: "Name and details" }),
      h("p", { class: "muted", text: "Shown at the top of your filter file. PoE2 Filters is the author and you're the co-author." }),
      filterDetails()),
    h("div", { class: "io-grid" },
      h("div", { class: "io-col" },
        h("h4", { text: "Export" }),
        row("Filter file (.filter)", "The finished filter, ready to put in your game folder.", h("button", { class: "primary", text: "Download .filter", onclick: exportFilterFile })),
        row("This filter's settings (.json)", "Your choices and changes for this filter. Import it anywhere to keep editing.", h("button", { text: "Export settings", onclick: exportFilterSettings })),
        row("Everything in this browser (.json)", "Every filter, followed filters, saved versions and editor preferences, in one backup.", h("button", { text: "Back up everything", onclick: exportBackup }))),
      h("div", { class: "io-col" },
        h("h4", { text: "Import" }),
        row("A filter", "A .filter file, a share link or code, or a settings .json. It opens as a new filter.", h("button", { class: "primary", text: "Import a filter", onclick: () => importDialog() })),
        row("A backup (.json)", "Brings back every filter and setting from a backup. Filters already here stay.", h("button", { text: "Restore a backup", onclick: pickBackup })))));
}
