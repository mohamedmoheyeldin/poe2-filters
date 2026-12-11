/**
 * The editor's tab bar and "Active filter" card as plain HTML. The same strings are written into
 * public/editor.html when the site is built (scripts/build-editor.mjs) and drawn by main.ts on boot,
 * so the page is already its final height on the first paint: drawing them with the script
 * pushed the whole editor down (the page's worst layout shift). No DOM here: it runs in Node too.
 */
import { ICON_PATHS } from "./icon-paths";

/** Tabs on the left: [hash, label, icon, keyboard key]. */
export const LEFT: [string, string, string, string][] = [
  ["presets", "Setup", "presets", "p"],
  ["rules", "Rules", "rules", "r"],
  ["tiers", "Tier Lists", "tiers", "t"],
  ["custom", "Custom Rules", "custom", "c"],
  ["cosmetic", "Cosmetic", "cosmetic", "o"],
  ["themes", "Themes", "themes", "h"],
  ["sounds", "Sounds", "sounds", "s"],
  ["preview", "Preview", "preview", "v"],
];
/** Tabs on the right: [hash, label, icon]. */
export const RIGHT: [string, string, string][] = [
  ["advanced", "Advanced", "advanced"],
  ["changelog", "Changelog", "changelog"],
  ["settings", "Settings", "settings"],
];
/** Simple mode: the tabs a player needs for a good filter fast. Advanced shows every tab. */
export const SIMPLE = new Set(["presets", "sounds", "preview", "settings"]);
export type Mode = "simple" | "advanced";
/** Switching to `m` hides the open tab (Simple mode has fewer tabs): go back to Setup. */
export const leavesTab = (m: Mode, tab: string): boolean => m === "simple" && !SIMPLE.has(tab);

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Same markup as icons.ts icon(). */
export function iconHtml(name: string, size = 16): string {
  return `<svg viewBox="0 0 20 20" width="${size}" height="${size}" class="ico" aria-hidden="true"><path d="${ICON_PATHS[name] ?? ICON_PATHS.help}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"></path></svg>`;
}

/** The tab bar (#ed-nav), with `mode`'s tabs showing. */
export function navHtml(mode: Mode = "simple"): string {
  const modeBtn = (m: Mode, label: string, hint: string) =>
    `<button data-mode="${m}" title="${esc(hint)}" class="${m === mode ? "on" : ""}" aria-pressed="${m === mode}"><span>${label}</span></button>`;
  const tab = (t: string, label: string, ic: string, title?: string) => {
    const titled = title ? ' title="' + esc(title) + '"' : "";
    const hidden = mode === "simple" && !SIMPLE.has(t) ? " hidden" : "";
    return `<a href="#${t}" data-tab="${t}"${titled}${hidden}>${iconHtml(ic)}<span>${label}</span></a>`;
  };
  return `<div class="mode-seg" role="group" aria-label="Editor mode">`
    + modeBtn("simple", "Simple", "Three steps: pick a look, set strictness and class, save")
    + modeBtn("advanced", "Advanced", "Every tool: rules, tier lists, custom rules, cosmetics and more")
    + '</div><div class="nav-l">' + LEFT.map(([t, label, ic, key]) => tab(t, label, ic, `${label} (${key.toUpperCase()})`)).join("") + "</div>"
    + `<div class="nav-r"><button type="button" class="nav-find" title="Find an item or rule in the whole filter (Ctrl+K)">${iconHtml("search")}<span>Find</span></button>`
    + RIGHT.map(([t, label, ic]) => tab(t, label, ic)).join("")
    + `<a href="/contact" title="Help">${iconHtml("help")}</a></div>`;
}

/** The "Active filter" card (#ed-right) as a new visitor first sees it; main.ts topBar() draws the live one. */
export function cardHtml(name = "My filter", meta = "0 changes · saved in this browser"): string {
  return `<div class="fcard"><div class="fcard-top"><span class="fcard-kicker">Active filter</span>`
    + `<button class="link" title="Open another filter or start a new one">Change</button></div>`
    + `<div class="fcard-name">${iconHtml("filter", 18)}<b>${esc(name)}</b><button class="link" title="Change the name, version, your name and description">Rename</button></div>`
    + `<div class="fcard-meta">${esc(meta)}</div>`
    + `<div class="fcard-acts"><button title="See the finished .filter file">${iconHtml("output")}<span>Filter Output</span></button></div></div>`;
}

/** The bits of an element wireNav needs (an HTMLElement in the browser). */
interface Clickable { dataset?: Record<string, string | undefined>; addEventListener(type: "click", fn: () => void): void }
interface NavRoot { querySelectorAll(sel: string): Iterable<Clickable>; querySelector(sel: string): Clickable | null }

interface NavHandlers { mode(m: Mode): void; find(): void; ready(): boolean }

/** Hooks up the tab bar's buttons: the Simple/Advanced switch and Find. */
export function wireNav(nav: NavRoot, on: NavHandlers): void {
  for (const b of nav.querySelectorAll(".mode-seg button")) {
    const m = b.dataset?.mode as Mode;
    b.addEventListener("click", () => on.mode(m));
  }
  // Find waits until the filter has loaded.
  nav.querySelector(".nav-find")?.addEventListener("click", () => on.ready() && on.find());
}

/** Draws the tab bar into `nav` (the #ed-nav element) with `mode`'s tabs showing, and hooks it up. */
export function drawNav(nav: NavRoot & { innerHTML: string }, mode: Mode, on: NavHandlers): void {
  nav.innerHTML = navHtml(mode);
  wireNav(nav, on);
}

/** Writes the nav and card into the editor page between its <!--shell:...--> markers. */
export function fillShell(page: string): string {
  const put = (html: string, key: string, inner: string) => {
    const open = `<!--shell:${key}-->`, close = `<!--/shell:${key}-->`;
    const start = html.indexOf(open), end = html.indexOf(close, start);
    if (start < 0 || end < 0) throw new Error(`editor.html has no ${open} marker`);
    return html.slice(0, start + open.length) + inner + html.slice(end);
  };
  return put(put(page, "nav", navHtml()), "card", cardHtml());
}
