/**
 * "Select game folder", explained: what the browser's folder dialog is for, which folder to pick,
 * a check that it is the right one (walking down from Documents or My Games on its own), and
 * what to do in game once the file is there.
 */
import { findGameFolder, GAME_FOLDER, pickRaw, useFolder } from "./folder";
import { h, modal, toast } from "./dom";
import { icon } from "./icons";
import { consoleFilter, usesSoundFiles } from "../filter/console";

type Dir = Awaited<ReturnType<typeof pickRaw>>;

const steps = (...items: (string | Node)[][]) => h("ol", { class: "gf-steps" }, ...items.map((parts) => h("li", {}, ...parts)));
const path = (text: string) => h("b", { class: "gf-path", text });

/** The steps in game, after the file is in the folder. */
export function inGameSteps(fileName: string): HTMLElement {
  return steps(
    ["Start Path of Exile 2 (or go to the login screen if it is running)."],
    ["Open ", path("Options › Game › Item Filter"), "."],
    ["Pick ", path(fileName.replace(/\.filter$/, "")), " in the list. Already picked? Press the ", path("Refresh"), " button next to it."]);
}

/**
 * Explain, open the browser's folder dialog, check the folder and remember it.
 * Resolves to the folder, or null when the player cancels.
 */
export function chooseGameFolder(): Promise<Dir | null> {
  return new Promise((done) => {
    let settled = false;
    let handled = false; // The guide closed itself to move on, not to cancel.
    const finish = (d: Dir | null) => { if (!settled) { settled = true; done(d); } };
    const choose = async () => {
      let picked: Dir;
      try { picked = await pickRaw(); } catch { return; } // Canceled: leave the guide open.
      handled = true;
      const { dir, found } = await findGameFolder(picked);
      if (found) {
        m.close();
        finish(await useFolder(dir));
        return;
      }
      m.close();
      const warn = modal("Is this the game's folder?", h("div", { class: "gf" },
        h("p", {}, "You picked a folder called ", path(picked.name), `. The game only reads filters from a folder called “${GAME_FOLDER}”, and there isn't one inside it.`),
        h("p", { class: "muted", text: "If you moved your Documents folder or play on another drive, the folder can be somewhere else. You can still use this one if you are sure." })),
        [h("button", { class: "primary", text: "Pick again", onclick: () => { settled = true; warn.close(); void chooseGameFolder().then(done); } }),
         h("button", { text: `Use “${picked.name}” anyway`, onclick: async () => { settled = true; warn.close(); done(await useFolder(picked)); } })]);
      // Closing the warning any other way is a cancel.
      new MutationObserver((_, obs) => { if (!warn.el.isConnected) { obs.disconnect(); setTimeout(() => { if (!settled) finish(null); }, 0); } }).observe(document.body, { childList: true });
    };
    const m = modal("Save straight into your game folder", h("div", { class: "gf" },
      h("p", { text: "This browser can put the filter where the game looks for it, so you never move files by hand. You only do this once: after that, “Save to game folder” updates the file in one click." }),
      h("h3", { text: "What happens next" }),
      steps(
        ["Your browser opens a window called ", path("Select where this site can save changes"), "."],
        ["Go to ", path("Documents › My Games › Path of Exile 2"), ". It's the folder with the game's settings, such as poe2_production_Config.ini. Picking Documents or My Games works too: the site finds the right folder inside."],
        ["Click ", path("Select Folder"), ", then ", path("Edit files"), " (or Allow) when the browser asks."]),
      h("p", { class: "muted small", text: "The site can only see that one folder, and only writes your .filter file there. You can forget the folder any time in Settings." })),
      [h("button", { class: "primary", onclick: choose }, icon("folder"), h("span", { text: "Choose the folder" }))]);
    // Closing the guide (×, Close, Escape or a click outside) is a cancel.
    new MutationObserver((_, obs) => { if (!m.el.isConnected) { obs.disconnect(); if (!handled) finish(null); } }).observe(document.body, { childList: true });
  });
}

/** After a save: where the file went and how to switch to it in game. */
export function savedDialog(fileName: string, where: string): void {
  modal("Saved in your game folder", h("div", { class: "gf" },
    h("p", { class: "gf-ok" }, icon("download", 18), h("span", {}, path(fileName), " is in ", path(where), ".")),
    h("h3", { text: "Now, in game" }),
    inGameSteps(fileName),
    h("p", { class: "muted small", text: "Next time, “Save to game folder” (or Ctrl+S) overwrites the file. Press Refresh in game to load your changes." })));
}

/**
 * Xbox and PlayStation can't open files: the filter goes onto the player's pathofexile.com
 * account and the console reads it from there. `sync` is our one-click account sync, when on.
 */
export function consoleDialog(fileName: string, full: string, sync?: { label: string; run: () => void }): void {
  // Consoles can't use sound files, so the console copy plays the game's built-in sounds only.
  const hadFiles = usesSoundFiles(full);
  const text = consoleFilter(full);
  const copy = h("button", { class: "primary", onclick: () => navigator.clipboard?.writeText(text).then(() => { copy.lastChild!.textContent = "Copied"; toast("Filter text copied. Paste it on pathofexile.com."); }) },
    icon("copy"), h("span", { text: "Copy the filter text" }));
  const link = (href: string, label: string) => h("a", { href, target: "_blank", rel: "noopener", text: label });
  const m = modal("Use this filter on Xbox or PlayStation", h("div", { class: "gf" },
    h("p", { text: "Consoles can't open files. Instead, you put the filter on your Path of Exile account, and the game on your console loads it from there. You need a browser on a computer, tablet or phone." }),
    sync ? h("div", { class: "gf-sync" },
      h("p", {}, h("b", { text: "Quickest: " }), "the site can put it on your account for you and keep it updated."),
      h("button", { text: sync.label, onclick: () => { m.close(); sync.run(); } })) : null,
    h("p", { class: "muted small", text: hadFiles
      ? "Sounds: this filter uses an extra sound pack, which needs .mp3 files next to the filter on a PC. A console has no place for those files, so this console copy plays the game's built-in sounds instead. Nothing goes silent."
      : "Sounds: this filter plays the game's built-in sounds, so it sounds the same on console as on PC. (Extra sound packs need .mp3 files on a PC and can't be used on consoles.)" }),
    h("h3", { text: sync ? "Or do it yourself" : "Steps" }),
    steps(
      ["Only once: log in on ", link("https://www.pathofexile.com/my-account", "pathofexile.com"), ", open ", path("Manage Account › Secondary Login"), " and connect your Xbox or PlayStation account."],
      ["Copy the filter: ", copy, ` (${Math.round(text.length / 1024)} KB of text).`],
      ["On pathofexile.com, open your account's ", path("Item Filters"), " page and create a new filter. Pick ", path("Path of Exile 2"), ", name it ", path(fileName.replace(/\.filter$/, "")), ", paste the text into the filter box and save."],
      ["On your console, open ", path("Options › Game › Item Filter"), ", pick the filter and save."]),
    h("p", { class: "muted small" }, "Changed something? Copy the text again and paste it over the old one on the Item Filters page. The console picks it up the next time you load an area. More help, with pictures: ",
      h("a", { href: "/console", target: "_blank", text: "How to use it on PlayStation or Xbox" }), ".")),
    []);
}
