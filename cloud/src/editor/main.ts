/** The filter editor at /editor: shell (top bar, tabs, action bar, output dock) and routing. */
import { $, clear, download, h, modal, toast } from "./dom";
import { folderSupported, pickFolder, saveToFolder, savedFolder } from "./folder";
import { icon } from "./icons";
import { openSelector } from "./selector";
import { maybeOnboard } from "./onboarding";

import { api, blankRecipe, change, changeCount, commit, currentLocal, decodeRecipe, encodeRecipe, newId, onChange, redo, S, snapshot, undo, type Catalog, type Me } from "./state";
import { renderChangelog } from "./views/changelog";
import { renderCosmetic } from "./views/cosmetic";
import { renderThemes } from "./views/themes";
import { renderAdvanced } from "./views/advanced";
import { checkFollowUpdate, openFork, publishDialog } from "./views/gallery";
import { openLooks, renderLooks } from "./views/looks";
import { renderOutput } from "./views/output";
import { renderPresets } from "./views/presets";
import { renderPreview, testPasted } from "./views/preview";
import { renderRules } from "./views/rules";
import { renderSettings } from "./views/settings";
import { accountFilters, importDialog, loadAccountFilters } from "./views/start";
import { openTier, renderTiers } from "./views/tiers";

const LEFT: [string, string, string, string][] = [
  ["presets", "Presets", "presets", "p"],
  ["rules", "Rules", "rules", "r"],
  ["tiers", "Tier Lists", "tiers", "t"],
  ["custom", "Custom Rules", "custom", "c"],
  ["cosmetic", "Cosmetic", "cosmetic", "o"],
  ["themes", "Themes", "themes", "h"],
  ["preview", "Preview", "preview", "v"],
];
const RIGHT: [string, string, string][] = [
  ["advanced", "Advanced", "advanced"],
  ["changelog", "Changelog", "changelog"],
  ["settings", "Settings", "settings"],
];
const ALIAS: Record<string, string> = { start: "presets", looks: "rules", changes: "changelog" };

function route(): { tab: string; arg: string } {
  const [raw, ...rest] = location.hash.replace(/^#/, "").split("/");
  const tab = ALIAS[raw] ?? raw;
  const known = [...LEFT, ...RIGHT].some(([t]) => t === tab);
  return { tab: known ? tab : "presets", arg: decodeURIComponent(rest.join("/")) };
}

function render(): void {
  const { tab, arg } = route();
  if (location.hash.startsWith("#output")) {
    openDock(Number(arg) || 0);
    history.replaceState(null, "", "#presets");
  }
  if (location.hash.startsWith("#gallery")) {
    openSelector("filters", arg || undefined);
    history.replaceState(null, "", "#presets");
  }
  for (const a of document.querySelectorAll<HTMLAnchorElement>(".ed-nav a[data-tab]")) a.classList.toggle("on", a.dataset.tab === tab);
  const root = $("#view");
  switch (tab) {
    case "presets": renderPresets(root); break;
    case "rules": if (arg) openLooks(arg); renderLooks(root); break;
    case "tiers": if (arg) openTier(arg); renderTiers(root); break;
    case "custom": renderRules(root); break;
    case "cosmetic": renderCosmetic(root); break;
    case "themes": renderThemes(root); break;
    case "advanced": renderAdvanced(root); break;
    case "preview": renderPreview(root); break;
    case "changelog": renderChangelog(root); break;
    case "settings": renderSettings(root); break;
  }
  if (dockOpen) renderOutput($("#dock-body"), 0);
}

// ---------- top bar ----------

function topBar(): void {
  const n = changeCount(S.doc.recipe);
  const acct = accountFilters?.find((f) => f.id === S.doc.id);
  clear($("#ed-left"),
    S.me
      ? h("div", { class: "who" }, h("span", { text: `Logged in as ${S.me.account_name}` }), S.me.demo ? h("span", { class: "muted", text: " (practice account)" }) : null)
      : S.poeSync ? h("a", { class: "login", href: "/oauth/start?flow=web", text: "Log in on pathofexile.com" }) : null,
    h("div", { class: "toplinks" },
      h("button", { class: "link", text: "Output", onclick: () => openDock(0) }), " · ",
      h("a", { href: "#preview", text: "Examples" }), " · ",
      h("a", { href: "/", text: "About" }), " · ",
      h("a", { href: "/contact", text: "Help" }), " · ",
      h("a", { href: "mailto:contact@poe2filters.com?subject=Editor%20feedback", text: "Feedback" })));
  clear($("#ed-right"),
    h("div", { class: "active" },
      h("span", { class: "muted", text: "Active filter: " }), icon("filter", 14),
      h("b", { text: ` ${S.doc.name} ` }),
      h("button", { class: "link", text: "(Change)", onclick: () => openSelector("mine") })),
    h("div", { class: "muted small", text: `${n} change${n === 1 ? "" : "s"} · saved in this browser${acct ? (acct.synced ? " · on your PoE account" : " · saved to account") : ""}` }));
}

// ---------- bottom bar ----------

const fileName = () => `${S.doc.name.replace(/[^\w .()-]/g, "_").trim() || "filter"}.filter`;

async function saveFile(): Promise<void> {
  snapshot("Saved to file");
  if (!folderSupported()) {
    download(fileName(), S.out.text);
    toast("Downloaded. Put it in Documents/My Games/Path of Exile 2");
    return;
  }
  try {
    const where = await saveToFolder(fileName(), S.out.text);
    toast(`Saved ${fileName()} in ${where}. In game: Options › Game › Item filter, Refresh.`);
    bottomBar();
  } catch (e) {
    if ((e as Error).name !== "AbortError") toast((e as Error).message, true);
  }
}

async function shareLink(): Promise<void> {
  const code = await encodeRecipe({ name: S.doc.name, recipe: S.doc.recipe });
  const url = `${location.origin}/editor#f=${code}`;
  modal("Share link", h("div", {},
    h("p", { text: "Anyone with this link opens a copy of your filter: your changes on top of NeverSink's newest version." }),
    h("textarea", { rows: 3, readOnly: true, value: url, onfocus: (e: Event) => (e.target as HTMLTextAreaElement).select() })),
    [h("button", { class: "primary", text: "Copy link", onclick: () => navigator.clipboard?.writeText(url).then(() => toast("Link copied")) })]);
}

function syncDialog(): void {
  if (!S.me) {
    location.href = "/oauth/start?flow=web";
    return;
  }
  const acct = accountFilters?.find((f) => f.id === S.doc.id);
  const sync = h("input", { type: "checkbox", checked: acct?.synced ?? true });
  const m = modal("Sync to your account", h("div", {},
    h("p", { text: `Save “${S.doc.name}” to your account.` }),
    h("label", { class: "chk" }, sync, h("span", { text: "Keep it on my Path of Exile account, updated automatically when NeverSink or I change it" })),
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

function menu(label: string, items: [string, () => void][]): HTMLElement {
  const list = h("div", { class: "menu-list", hidden: true }, ...items.map(([t, fn]) => h("button", { text: t, onclick: () => { list.hidden = true; fn(); } })));
  const btn = h("button", { class: "menu-btn", text: `${label} ▾`, onclick: (e: MouseEvent) => { e.stopPropagation(); list.hidden = !list.hidden; } });
  document.addEventListener("click", () => (list.hidden = true));
  return h("div", { class: "menu" }, btn, list);
}

async function bottomBar(): Promise<void> {
  const folder = folderSupported() ? await savedFolder() : null;
  clear($("#actionbar"),
    h("div", { class: "grp" },
      menu("Import", [
        ["Import a .filter, share code or file…", () => importDialog()],
        ["Import from clipboard", async () => { const t = await navigator.clipboard?.readText().catch(() => ""); if (t) importDialog(t); else toast("The clipboard is empty", true); }],
      ]),
      h("button", { text: "↶", title: "Undo (Ctrl+Z)", disabled: !S.history.length, onclick: undo }),
      h("button", { text: "↷", title: "Redo (Ctrl+Y)", disabled: !S.future.length, onclick: redo })),
    h("div", { class: "grp main" },
      folderSupported()
        ? h("button", { class: "blue", text: folder ? "Save to file" : "Select game folder", title: folder ? `Saves into ${folder.name} (Ctrl+S)` : "Pick Documents/My Games/Path of Exile 2 once", onclick: async () => { if (!folder) { try { await pickFolder(); } catch { return; } } await saveFile(); } })
        : h("button", { class: "blue", text: "Download", onclick: saveFile }),
      S.poeSync ? h("button", { text: S.me ? "Sync to account" : "Log in to sync", onclick: syncDialog }) : null,
      h("button", { text: "Copy to clipboard", onclick: () => navigator.clipboard?.writeText(S.out.text).then(() => toast("Filter copied")) }),
      menu("Share", [["Share link", () => shareLink()], ["Publish to the community", () => publishDialog()], ["Download .filter", () => { snapshot("Downloaded"); download(fileName(), S.out.text); }]])),
    h("div", { class: "grp" },
      h("button", { text: "↑", title: "Back to top", onclick: () => window.scrollTo({ top: 0, behavior: "smooth" }) }),
      h("button", { text: "Reset", title: "Undo every change", onclick: () => { if (confirm("Undo every change and go back to NeverSink's filter?")) change((r) => { for (const k of ["tiers", "styles", "mods", "rules", "top", "bottom", "fontShift", "prefs"] as const) delete r[k]; }); } })));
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

function shell(): void {
  clear($("#ed-nav"),
    h("div", { class: "nav-l" }, ...LEFT.map(([t, label, ic, key]) => h("a", { href: `#${t}`, data: { tab: t }, title: `${label} (${key.toUpperCase()})` }, icon(ic), h("span", { text: label })))),
    h("div", { class: "nav-r" },
      ...RIGHT.map(([t, label, ic]) => h("a", { href: `#${t}`, data: { tab: t } }, icon(ic), h("span", { text: label }))),
      h("a", { href: "/contact", title: "Help" }, icon("help"))));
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

  document.addEventListener("keydown", (e) => {
    const typing = (e.target as HTMLElement).matches("input, textarea, select");
    if (e.ctrlKey || e.metaKey) {
      if (typing) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
      else if (k === "s") { e.preventDefault(); saveFile(); }
      return;
    }
    if (typing || e.altKey) return;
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
  try {
    const features = await api<{ poeSync: boolean }>("/api/features").catch(() => ({ poeSync: false }));
    S.poeSync = features.poeSync;
    const [catalog, me] = await Promise.all([api<Catalog>("/api/catalog"), S.poeSync ? api<Me>("/api/me").catch(() => null) : Promise.resolve(null)]);
    S.catalog = catalog;
    S.me = me;
    if (!catalog.filters.length) throw new Error("NeverSink's filters are still loading on the server. Try again in a minute.");
    const f = /[#&]f=([\w-]+)/.exec(location.hash)?.[1];
    if (f) {
      const shared = await decodeRecipe(f);
      S.doc = { id: newId(), name: String(shared.name || "Shared filter").slice(0, 64), recipe: shared.recipe };
      history.replaceState(null, "", "#tiers");
      toast("Opened the shared filter as your own copy");
    } else {
      const saved = currentLocal();
      S.doc = saved ?? { id: newId(), name: "My filter", recipe: blankRecipe(1, "NORMAL") };
      if (!saved && !/fork=/.test(location.hash) && new URLSearchParams(location.search).get("tour") !== "0") setTimeout(maybeOnboard, 300);
    }
    shell();
    await commit(true);
    await loadAccountFilters();
    topBar();
    bottomBar();
    onChange(() => { topBar(); bottomBar(); render(); });
    window.addEventListener("hashchange", render);
    render();
    const fork = /[#&]fork=(flt_[a-z0-9]+)/.exec(location.hash)?.[1];
    if (fork && (await openFork(fork))) history.replaceState(null, "", "#tiers");
    checkFollowUpdate();
  } catch (e) {
    clear($("#view"), h("div", { class: "panel" },
      h("h2", { text: "The editor couldn't start" }),
      h("p", { text: `${(e as Error).message.replace(/\.+$/, "")}. Your filters are safe in this browser.` }),
      h("button", { class: "primary", text: "Try again", onclick: () => location.reload() })));
  }
}

boot();
