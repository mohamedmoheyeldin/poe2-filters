/** The filter editor at /editor: shell (top bar, tabs, action bar, output dock) and routing. */
import { $, clear, h, modal, toast } from "./dom";
import { exportBackup, exportFilterFile, exportFilterSettings, filterFileName, pickBackup } from "./backup";
import { folderSupported, saveToFolder, savedFolder } from "./folder";
import { chooseGameFolder, consoleDialog, savedDialog } from "./gamefolder";
import { icon } from "./icons";
import { openSelector } from "./selector";
import { maybeOnboard } from "./onboarding";
import { installForgedSelects } from "../shared/forged-select";
import { installErrorReporting, reportError } from "../shared/client-errors";
import { canInstallWithApp, installWithApp, shareAppLink } from "../shared/app-link";

import { api, blankRecipe, change, changeCount, commit, currentLocal, decodeRecipe, encodeRecipe, newId, onChange, redo, S, snapshot, undo, type Catalog, type Me } from "./state";
import { renderChangelog } from "./views/changelog";
import { renderCosmetic } from "./views/cosmetic";
import { renderThemes } from "./views/themes";
import { renderSounds } from "./views/sounds";
import { openFind } from "./find";
import { trackTierChanges, tierChanges, when } from "./tierchanges";
import { renderAdvanced } from "./views/advanced";
import { openFork } from "./views/gallery";
import { openLooks, renderLooks } from "./views/looks";
import { renderOutput } from "./views/output";
import { classFromGame, renderPresets } from "./views/presets";
import { lookScene, renderPreview, testPasted } from "./views/preview";
import { renderRules } from "./views/rules";
import { renderSettings } from "./views/settings";
import { detailsDialog } from "./views/details";
import { accountFilters, importDialog, loadAccountFilters } from "./views/start";
import { recipeProblem } from "../filter/recipe";
import { openTier, renderTiers } from "./views/tiers";
import { publicFetch, siteJson } from "../shared/public-fetch";

const LEFT: [string, string, string, string][] = [
  ["presets", "Setup", "presets", "p"],
  ["rules", "Rules", "rules", "r"],
  ["tiers", "Tier Lists", "tiers", "t"],
  ["custom", "Custom Rules", "custom", "c"],
  ["cosmetic", "Cosmetic", "cosmetic", "o"],
  ["themes", "Themes", "themes", "h"],
  ["sounds", "Sounds", "sounds", "s"],
  ["preview", "Preview", "preview", "v"],
];
const RIGHT: [string, string, string][] = [
  ["advanced", "Advanced", "advanced"],
  ["changelog", "Changelog", "changelog"],
  ["settings", "Settings", "settings"],
];
/** Simple mode: the tabs a player needs for a good filter fast. Advanced shows every tab. */
/** "Could not load..." -> "Could not load": the sentence around it adds its own full stop. */
function withoutEndDots(s: string): string {
  let end = s.length;
  while (end > 0 && s[end - 1] === ".") end--;
  return s.slice(0, end);
}

const SIMPLE = new Set(["presets", "sounds", "preview", "settings"]);
type Mode = "simple" | "advanced";
const LS_MODE = "poe2f.editor.mode";
let mode: Mode = (localStorage.getItem(LS_MODE) as Mode | null) ?? (localStorage.getItem("poe2f.editor.current") ? "advanced" : "simple");
function setMode(m: Mode): void {
  mode = m;
  localStorage.setItem(LS_MODE, m);
  applyMode();
}
function applyMode(): void {
  document.body.classList.toggle("mode-simple", mode === "simple");
  for (const b of document.querySelectorAll<HTMLButtonElement>(".mode-seg button")) {
    const on = b.dataset.mode === mode;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  }
  for (const a of document.querySelectorAll<HTMLAnchorElement>(".ed-nav a[data-tab]")) a.hidden = mode === "simple" && !SIMPLE.has(a.dataset.tab ?? "");
}

const ALIAS: Record<string, string> = { start: "presets", looks: "rules", changes: "changelog" };

function route(): { tab: string; arg: string } {
  const [raw, ...rest] = location.hash.replace(/^#/, "").split("/");
  const tab = ALIAS[raw] ?? raw;
  const known = [...LEFT, ...RIGHT].some(([t]) => t === tab);
  return { tab: known ? tab : "presets", arg: decodeURIComponent(rest.join("/")) };
}

/** Set once the filters have loaded: until then the tab bar and filter card are drawn but idle. */
let booted = false;

function render(): void {
  if (!booted) return;
  const { tab, arg } = route();
  if (location.hash.startsWith("#output")) {
    openDock(Number(arg) || 0);
    history.replaceState(null, "", "#presets");
  }
  // The old gallery of players' filters: the site's own filters are on /filters.
  if (location.hash.startsWith("#gallery")) {
    location.href = arg ? `/f/${encodeURIComponent(arg)}` : "/filters";
    return;
  }
  if (mode === "simple" && !SIMPLE.has(tab)) {
    setMode("advanced");
    toast("Switched to Advanced mode to show every tool");
  }
  for (const a of document.querySelectorAll<HTMLAnchorElement>(".ed-nav a[data-tab]")) a.classList.toggle("on", a.dataset.tab === tab);
  const root = studio(tab);
  switch (tab) {
    case "presets": renderPresets(root, arg); break;
    case "rules": if (arg) openLooks(arg); renderLooks(root); break;
    case "tiers": if (arg) openTier(arg); renderTiers(root); break;
    case "custom": renderRules(root); break;
    case "cosmetic": renderCosmetic(root); break;
    case "themes": renderThemes(root); break;
    case "sounds": renderSounds(root); break;
    case "advanced": renderAdvanced(root); break;
    case "preview": renderPreview(root); break;
    case "changelog": renderChangelog(root); break;
    case "settings": renderSettings(root); break;
  }
  if (dockOpen) renderOutput($("#dock-body"), 0);
  if (root !== $("#view") && livePaneOpen(tab)) lookScene();
}

// ---------- studio: controls beside a live preview ----------

/** Tabs whose controls sit beside the live drop (Eldin: see every change as you make it). */
const STUDIO = new Set(["presets", "themes", "sounds"]);
/** Full-width tabs with a mini preview that can be hidden. */
const STUDIO_WIDE = new Set(["rules", "tiers", "custom", "cosmetic"]);
const LS_LIVE = "poe2f.editor.livePreview";
const livePaneOpen = (tab: string) => STUDIO.has(tab) || (STUDIO_WIDE.has(tab) && localStorage.getItem(LS_LIVE) !== "0");

/**
 * The element a tab renders into. Studio tabs get #view > .studio > [.studio-panel, .studio-live];
 * the live pane (and its frame) is made once and kept, so the drop never reloads between tabs.
 */
function studio(tab: string): HTMLElement {
  const view = $("#view");
  if (!STUDIO.has(tab) && !STUDIO_WIDE.has(tab)) {
    if (view.querySelector(":scope > .studio")) view.replaceChildren();
    return view;
  }
  let box = view.querySelector<HTMLElement>(":scope > .studio");
  if (!box) {
    box = h("div", { class: "studio" },
      h("div", { class: "studio-panel", id: "studio-panel" }),
      h("aside", { class: "studio-live", attrs: { "aria-label": "Live preview", tabindex: "0" } },
        h("div", { class: "live-head" },
          h("div", { class: "live-title" }, h("b", { text: "Live preview" }), h("span", { text: "Every change shows here. Hover a label for its rule, click to hear its alert, hold Alt for hidden items." })),
          h("div", { class: "live-acts" },
            h("button", { class: "live-hide", title: "Hide the preview", "aria-label": "Hide the preview", onclick: () => { localStorage.setItem(LS_LIVE, "0"); render(); } }, icon("close", 16)))),
        h("div", { class: "live-slot" })),
      h("button", { class: "live-show", onclick: () => { localStorage.setItem(LS_LIVE, "1"); render(); } }, icon("preview"), h("span", { text: "Show live preview" })));
    view.replaceChildren(box);
    box.querySelector(".live-slot")!.append(lookScene());
  }
  box.classList.toggle("wide", STUDIO_WIDE.has(tab));
  box.classList.toggle("live-off", !livePaneOpen(tab));
  box.dataset.tab = tab;
  return box.querySelector<HTMLElement>(".studio-panel")!;
}

// ---------- top bar ----------

function topBar(): void {
  const n = changeCount(S.doc.recipe);
  const acct = accountFilters()?.find((f) => f.id === S.doc.id);
  clear($("#ed-left"),
    S.me
      ? h("div", { class: "who" }, h("span", { text: `Logged in as ${S.me.account_name}` }), S.me.demo ? h("span", { class: "muted", text: " (practice account)" }) : null)
      : S.poeSync ? h("a", { class: "login", href: "/oauth/start?flow=web", text: "Log in on pathofexile.com" }) : null);
  clear($("#ed-right"),
    h("div", { class: "fcard" },
      h("div", { class: "fcard-top" },
        h("span", { class: "fcard-kicker", text: "Active filter" }),
        h("button", { class: "link", text: "Change", title: "Open another filter or start a new one", onclick: () => openSelector("mine") })),
      h("div", { class: "fcard-name" }, icon("filter", 18), h("b", { text: S.doc.name }),
        h("button", { class: "link", text: "Rename", title: "Change the name, version, your name and description", onclick: () => detailsDialog() })),
      h("div", { class: "fcard-meta", text: `${n} change${n === 1 ? "" : "s"} · saved in this browser${acct ? (acct.synced ? " · on your PoE account" : " · saved to account") : ""}` }),
      (() => { const c = tierChanges(); return c ? h("a", { class: "fcard-news", href: "#tiers", text: `${c.list.length} item${c.list.length === 1 ? "" : "s"} changed tier since ${when(c.since)}` }) : null; })(),
      h("div", { class: "fcard-acts" },
        h("button", { title: "See the finished .filter file", onclick: () => openDock(0) }, icon("output"), h("span", { text: "Filter Output" })))));
}

// ---------- bottom bar ----------

/** Save into the game folder, asking for it (with the guide) the first time. */
async function saveToGame(): Promise<void> {
  const first = !(await savedFolder());
  if (first && !(await chooseGameFolder())) return;
  await saveFile(first);
}

async function saveFile(explain = false): Promise<void> {
  snapshot("Saved to file");
  if (!folderSupported()) {
    exportFilterFile();
    return;
  }
  try {
    const where = await saveToFolder(filterFileName(), S.out.text);
    if (explain) savedDialog(filterFileName(), where);
    else toast(`Saved ${filterFileName()} in ${where}. In game: Options › Game › Item Filter, then Refresh.`);
    void bottomBar();
  } catch (e) {
    if ((e as Error).name !== "AbortError") toast((e as Error).message, true);
  }
}

/** The share code and the Adaptive Filtering parts of this filter's links (Share link, Install with the app). */
async function linkParts() {
  const code = await encodeRecipe({ name: S.doc.name, recipe: S.doc.recipe });
  // Auto strictness: "&auto=1" tells the desktop app to keep the strictness matched to the character.
  const auto = S.doc.recipe.prefs?.auto === true;
  const prefs = S.doc.recipe.prefs ?? {};
  // "cls": the class Adaptive Filtering uses ("" = from the game, "all" = Any class).
  const game = classFromGame(prefs);
  const cls = game ? "" : typeof prefs.cls === "string" && prefs.cls ? prefs.cls : "all";
  // A fixed strictness with the class from the game is still a Adaptive Filtering link: "&level=N" holds it.
  const sync = auto || game;
  return { code, auto, game, cls, sync, level: auto ? undefined : S.doc.recipe.base.level };
}

/** Opens the desktop app with this filter (poe2filters://install), where the player confirms. */
async function installInApp(): Promise<void> {
  const p = await linkParts();
  installWithApp(shareAppLink(p.code, p.sync, p.cls, p.level), toast, () => {
    const m = modal("Didn't the app open?", h("div", {},
      h("p", { text: "Install with the app needs the free PoE2 Filter desktop app for Windows, Mac or Linux. Get it, open it once, then press Install with the app again." }),
      h("p", { class: "muted small", text: "Already have it? Your browser may have blocked the link: look for a prompt near the address bar." })),
      [h("button", { class: "primary", text: "Get the desktop app", onclick: () => { m.close(); window.open("/desktop", "_blank", "noopener"); } })]);
  });
}

async function shareLink(): Promise<void> {
  const { code, auto, game, cls, sync } = await linkParts();
  const url = `${location.origin}/editor#f=${code}${sync ? `&auto=1&cls=${encodeURIComponent(cls)}${auto ? "" : `&level=${S.doc.recipe.base.level}`}` : ""}`;
  modal("Share link", h("div", {},
    h("p", { text: "Anyone with this link opens a copy of your filter: your look, choices and changes." }),
    sync ? h("p", { text: (auto ? "Strictness is Auto: paste this link in the desktop app and Adaptive Filtering changes the strictness as your character levels." : "Paste this link in the desktop app and Adaptive Filtering keeps this strictness.") + (game ? " The filter switches to your character's class after its first level-up." : "") }) : null,
    h("textarea", { rows: 3, readOnly: true, value: url, onfocus: (e: Event) => (e.target as HTMLTextAreaElement).select() })),
    [h("button", { class: "primary", text: "Copy link", onclick: () => navigator.clipboard?.writeText(url).then(() => toast("Link copied")) })]);
}

function openConsole(): void {
  consoleDialog(filterFileName(), S.out.text, S.poeSync ? { label: S.me ? "Sync to my account" : "Log in with Path of Exile", run: syncDialog } : undefined);
}

function syncDialog(): void {
  if (!S.me) {
    location.href = "/oauth/start?flow=web";
    return;
  }
  const acct = accountFilters()?.find((f) => f.id === S.doc.id);
  const sync = h("input", { type: "checkbox", checked: acct?.synced ?? true });
  const m = modal("Sync to your account", h("div", {},
    h("p", { text: `Save “${S.doc.name}” to your account.` }),
    h("label", { class: "chk" }, sync, h("span", { text: "Keep it on my Path of Exile account, updated automatically when the filter or I change it" })),
    h("p", { class: "muted small", text: "In game: Options › Game › Item filter, then pick it by name. Works on PC, Xbox and PlayStation." })),
    [h("button", { class: "primary", text: "Save", onclick: async () => {
      try {
        await api(`/api/custom-filters/${S.doc.id}`, { method: "PUT", body: { name: S.doc.name, recipe: S.doc.recipe, sync: (sync as HTMLInputElement).checked } });
        await loadAccountFilters();
        topBar();
        m.close();
        toast((sync as HTMLInputElement).checked ? "Saved. It's on its way to your Path of Exile account." : "Saved to your account.");
      } catch (e) {
        toast((e as Error).message, true);
      }
    } })]);
}

type MenuItem = [label: string, hint: string, ic: string, run: () => void];
let openMenu: HTMLElement | null = null;
document.addEventListener("click", () => { if (openMenu) openMenu.hidden = true; openMenu = null; });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && openMenu) { openMenu.hidden = true; openMenu = null; } });

/** A button that opens a list of choices, each with one line on what it does. */
function menu(label: string, ic: string, items: MenuItem[], dir: "up" | "down", cls = ""): HTMLElement {
  const list = h("div", { class: `menu-list ${dir}`, role: "menu", hidden: true },
    ...items.map(([t, hint, i, fn]) => h("button", { role: "menuitem", class: "menu-item", onclick: () => { list.hidden = true; openMenu = null; fn(); } },
      icon(i, 18), h("span", { class: "menu-text" }, h("b", { text: t }), h("span", { text: hint })))));
  const btn = h("button", { class: `menu-btn ${cls}`.trim(), "aria-haspopup": "menu", "aria-label": label, "aria-expanded": "false", onclick: (e: MouseEvent) => {
    e.stopPropagation();
    const show = list.hidden;
    if (openMenu && openMenu !== list) openMenu.hidden = true;
    list.hidden = !show;
    openMenu = show ? list : null;
    btn.setAttribute("aria-expanded", String(show));
  } }, icon(ic), h("span", { text: label }), icon("chevron", 14));
  return h("div", { class: "menu" }, btn, list);
}

function importMenu(dir: "up" | "down"): HTMLElement {
  return menu("Import", "upload", [
    ["Open a filter", "A .filter file, share link or code, or a settings .json", "upload", () => importDialog()],
    ["Paste from clipboard", "A copied share link, code or whole filter", "copy", async () => { const t = await navigator.clipboard?.readText().catch(() => ""); if (t) importDialog(t); else toast("The clipboard is empty", true); }],
    ["Restore a backup", "Every filter and setting from a backup .json", "reset", pickBackup],
  ], dir);
}

function exportMenu(dir: "up" | "down"): HTMLElement {
  return menu("Export", "download", [
    ["Name and details", "The filter's name, version, your name and description", "filter", detailsDialog],
    ["Download .filter file", "The finished filter, ready for your game folder", "download", exportFilterFile],
    ["Export this filter's settings", "Your choices and changes (.json), to import anywhere", "output", exportFilterSettings],
    ["Back up everything", "Every filter and editor setting in this browser (.json)", "folder", exportBackup],
    ["For Xbox or PlayStation", "Put it on your pathofexile.com account, step by step", "share", openConsole],
    ["Copy the filter text", "The whole .filter file, to paste somewhere else", "copy", () => { void navigator.clipboard?.writeText(S.out.text).then(() => toast("Filter text copied")); }],
  ], dir);
}

async function bottomBar(): Promise<void> {
  const folder = folderSupported() ? await savedFolder() : null;
  clear($("#actionbar"),
    h("div", { class: "grp" },
      importMenu("up"),
      exportMenu("up"),
      h("span", { class: "bar-sep", "aria-hidden": "true" }),
      h("button", { class: "icon-btn", title: "Undo (Ctrl+Z)", "aria-label": "Undo", disabled: !S.history.length, onclick: undo }, icon("undo", 18)),
      h("button", { class: "icon-btn", title: "Redo (Ctrl+Y)", "aria-label": "Redo", disabled: !S.future.length, onclick: redo }, icon("redo", 18))),
    h("div", { class: "grp main" },
      folderSupported()
        ? h("button", { class: "primary", title: folder ? `Saves ${filterFileName()} into ${folder.name} (Ctrl+S)` : "Save the filter straight into Documents › My Games › Path of Exile 2", onclick: saveToGame },
            icon(folder ? "download" : "folder"), h("span", { text: folder ? "Save to game folder" : "Select game folder" }))
        : h("button", { class: "primary", title: "Download the .filter file, then put it in Documents › My Games › Path of Exile 2", onclick: () => saveFile() }, icon("download"), h("span", { text: "Download .filter" })),
      S.poeSync ? h("button", { text: S.me ? "Sync to account" : "Log in to sync", onclick: syncDialog }) : null,
      canInstallWithApp() ? h("button", { title: "Opens the free desktop app with this filter. It asks before it installs anything, then keeps it up to date.", onclick: () => void installInApp() }, icon("monitor"), h("span", { text: "Install with the app" })) : null,
      h("button", { title: "A link that opens a copy of your filter, for friends", onclick: () => shareLink() }, icon("share"), h("span", { text: "Share link" }))),
    h("div", { class: "grp" },
      h("button", { class: "icon-btn", title: "Back to top", "aria-label": "Back to top", onclick: () => window.scrollTo({ top: 0, behavior: "smooth" }) }, icon("up", 18)),
      h("button", { title: "Undo every change", onclick: () => { if (confirm("Undo every change and go back to the filter as it started?")) change((r) => { for (const k of ["tiers", "styles", "mods", "rules", "top", "bottom", "fontShift", "prefs"] as const) delete r[k]; }); } }, icon("reset"), h("span", { text: "Reset" }))));
}

// ---------- output dock ----------

let dockOpen = localStorage.getItem("poe2f.editor.dock") === "1";
type DockSide = "bottom" | "left" | "right";
let dockSide: DockSide = (localStorage.getItem("poe2f.editor.dockSide") as DockSide) || "bottom";
function applyDockSide(): void {
  document.body.classList.remove("dock-left", "dock-right");
  if (dockOpen && dockSide !== "bottom") document.body.classList.add(`dock-${dockSide}`);
  for (const b of document.querySelectorAll<HTMLButtonElement>(".dock-pos[data-side]")) { b.classList.toggle("on", b.dataset.side === dockSide); b.setAttribute("aria-pressed", String(b.dataset.side === dockSide)); }
  document.querySelector("#dock-head")?.setAttribute("aria-expanded", String(dockOpen));
}
function openDock(line: number): void {
  dockOpen = true;
  applyDockSide();
  localStorage.setItem("poe2f.editor.dock", "1");
  $("#dock").classList.add("open");
  renderOutput($("#dock-body"), line);
  $("#dock").scrollIntoView({ behavior: "smooth", block: "start" });
}
function toggleDock(): void {
  dockOpen = !dockOpen;
  localStorage.setItem("poe2f.editor.dock", dockOpen ? "1" : "0");
  $("#dock").classList.toggle("open", dockOpen);
  if (dockOpen) renderOutput($("#dock-body"), 0);
  else clear($("#dock-body"));
  applyDockSide();
}

// ---------- boot ----------

/** The tab bar. Drawn before the filters load (boot), so the page doesn't jump when they arrive. */
function shellNav(): void {
  const modeBtn = (m: Mode, label: string, hint: string) =>
    h("button", { data: { mode: m }, title: hint, onclick: () => {
      setMode(m);
      if (m === "simple" && !SIMPLE.has(route().tab)) location.hash = "#presets";
      else render(); // the Setup steps differ between the modes
    } }, h("span", { text: label }));
  clear($("#ed-nav"),
    h("div", { class: "mode-seg", role: "group", "aria-label": "Editor mode" },
      modeBtn("simple", "Simple", "Three steps: pick a look, set strictness and class, save"),
      modeBtn("advanced", "Advanced", "Every tool: rules, tier lists, custom rules, cosmetics and more")),
    h("div", { class: "nav-l" }, ...LEFT.map(([t, label, ic, key]) => h("a", { href: `#${t}`, data: { tab: t }, title: `${label} (${key.toUpperCase()})` }, icon(ic), h("span", { text: label })))),
    h("div", { class: "nav-r" },
      h("button", { type: "button", class: "nav-find", title: "Find an item or rule in the whole filter (Ctrl+K)", onclick: () => booted && openFind() }, icon("search"), h("span", { text: "Find" })),
      ...RIGHT.map(([t, label, ic]) => h("a", { href: `#${t}`, data: { tab: t } }, icon(ic), h("span", { text: label }))),
      h("a", { href: "/contact", title: "Help" }, icon("help"))));
  applyMode();
}

function shell(): void {
  $("#dock-head").addEventListener("click", toggleDock);
  // Where the Filter Output sits (left, right, bottom) and close: one segmented control of icons.
  const SIDE_ICON: Record<DockSide, string> = {
    left: "M3 4h14v12H3zM8 4v12", right: "M3 4h14v12H3zM12 4v12", bottom: "M3 4h14v12H3zM3 11h14",
  };
  const SIDE_NAME: Record<DockSide, string> = { left: "Show on the left", right: "Show on the right", bottom: "Show at the bottom" };
  const svg = (d: string): SVGSVGElement => {
    const NS = "http://www.w3.org/2000/svg";
    const el = document.createElementNS(NS, "svg");
    el.setAttribute("viewBox", "0 0 20 20"); el.setAttribute("width", "16"); el.setAttribute("height", "16"); el.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d); p.setAttribute("fill", "none"); p.setAttribute("stroke", "currentColor"); p.setAttribute("stroke-width", "1.6"); p.setAttribute("stroke-linejoin", "round"); p.setAttribute("stroke-linecap", "round");
    el.append(p);
    return el;
  };
  const pos = h("div", { class: "dock-tools" },
    h("div", { class: "dock-seg", role: "group", "aria-label": "Where to show the filter output" },
      ...(["left", "bottom", "right"] as DockSide[]).map((side) => {
        const b = h("button", { class: "dock-pos", data: { side }, title: SIDE_NAME[side], "aria-label": SIDE_NAME[side],
          onclick: (e: MouseEvent) => { e.stopPropagation(); dockSide = side; localStorage.setItem("poe2f.editor.dockSide", side); if (!dockOpen) openDock(0); else applyDockSide(); } });
        b.append(svg(SIDE_ICON[side]));
        return b;
      })),
    (() => { const b = h("button", { class: "dock-pos dock-close", title: "Close the filter output", "aria-label": "Close the filter output", onclick: (e: MouseEvent) => { e.stopPropagation(); if (dockOpen) toggleDock(); } }); b.append(svg("M5 5l10 10M15 5L5 15")); return b; })());
  $("#dock .dock-top").append(pos);
  applyDockSide();
  $("#dock").classList.toggle("open", dockOpen);
  window.addEventListener("poe2f:output", (e) => openDock((e as CustomEvent<number>).detail));
  // The Presets "Save" step's buttons.
  window.addEventListener("poe2f:save", () => (folderSupported() ? saveToGame() : saveFile()));
  window.addEventListener("poe2f:export", () => exportFilterSettings());

  document.addEventListener("keydown", (e) => {
    const typing = (e.target as HTMLElement).matches("input, textarea, select");
    if (e.ctrlKey || e.metaKey) {
      if (typing) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
      else if (k === "s") { e.preventDefault(); void (folderSupported() ? saveToGame() : saveFile()); }
      else if (k === "k") { e.preventDefault(); openFind(); }
      return;
    }
    if (typing || e.altKey) return;
    if (e.key === "/") { e.preventDefault(); openFind(); return; }
    const tab = LEFT.find(([, , , key]) => key === e.key.toLowerCase());
    if (tab) location.hash = `#${tab[0]}`;
  });
  document.addEventListener("paste", (e) => {
    if ((e.target as HTMLElement).matches("input, textarea")) return;
    const text = e.clipboardData?.getData("text") ?? "";
    if (testPasted(text)) {
      location.hash = "#preview";
      render();
      toast("Item added to your Item Library: hover it on the ground to see which rule shows it");
    }
  });
}

async function boot(): Promise<void> {
  // Draw the tab bar and the filter card right away, before anything loads: filling them in later
  // pushed the whole editor down (the worst layout shift on the site). They stay idle until loaded.
  S.doc = currentLocal() ?? { id: newId(), name: "My filter", recipe: blankRecipe(1, "NORMAL") };
  shellNav();
  topBar();
  try {
    // Written when the site is built, served without the Worker; the API if the file isn't there.
    const features = (await siteJson())?.features ?? (await api<{ poeSync: boolean }>("/api/features").catch(() => ({ poeSync: false })));
    S.poeSync = features.poeSync;
    const [catalog, me] = await Promise.all([publicFetch("/api/catalog").then((r) => (r.ok ? (r.json() as Promise<Catalog>) : api<Catalog>("/api/catalog"))), S.poeSync ? api<Me>("/api/me").catch(() => null) : Promise.resolve(null)]);
    S.catalog = catalog;
    S.me = me;
    if (!catalog.filters.length) throw new Error("The filters are still loading on the server. Try again in a minute.");
    const f = /[#&]f=([\w-]+)/.exec(location.hash)?.[1];
    if (f) {
      const shared = await decodeRecipe(f);
      // A link can come from anyone: only a well-formed recipe becomes a filter saved in this browser.
      if (recipeProblem(shared?.recipe)) throw new Error("That shared link doesn't hold a filter this editor can open");
      S.doc = { id: newId(), name: String(shared.name || "Shared filter").slice(0, 64), recipe: shared.recipe };
      history.replaceState(null, "", "#presets");
      toast("Opened the shared filter as your own copy");
    } else {
      const saved = currentLocal();
      S.doc = saved ?? { id: newId(), name: "My filter", recipe: blankRecipe(1, "NORMAL") };
      if (!saved && !/(fork|update)=/.test(location.hash) && new URLSearchParams(location.search).get("tour") !== "0") setTimeout(maybeOnboard, 300);
    }
    shell();
    booted = true;
    document.body.classList.remove("ed-booting");
    await commit(true);
    await loadAccountFilters();
    topBar();
    void bottomBar();
    onChange(() => { topBar(); void bottomBar(); render(); });
    window.addEventListener("hashchange", render);
    render();
    trackTierChanges();
    topBar();
    const fork = /[#&]fork=(flt_[a-z0-9]+)/.exec(location.hash)?.[1];
    if (fork && (await openFork(fork))) history.replaceState(null, "", "#tiers");
    // Old "update this filter" links (community updates were retired): open a copy instead.
    const upd = /[#&]update=(flt_[a-z0-9]+)/.exec(location.hash)?.[1];
    if (upd && (await openFork(upd))) history.replaceState(null, "", "#tiers");
  } catch (e) {
    reportError(e, "editor", "boot");
    clear($("#view"), h("div", { class: "panel" },
      h("h2", { text: "The editor couldn't start" }),
      h("p", { text: `${withoutEndDots((e as Error).message)}. Your filters are safe in this browser.` }),
      h("button", { class: "primary", text: "Try again", onclick: () => location.reload() })));
  }
}

installForgedSelects(); // every <select> opens the site's own dark gold list
installErrorReporting("editor"); // uncaught errors go to the site's own log (admin page)
void boot();
