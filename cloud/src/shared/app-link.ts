/**
 * "Install with the app": a poe2filters://install link that opens the desktop app with a filter,
 * ready to install after the player confirms there. The app checks every part of the link again
 * (src-tauri/src/deeplink.rs); keep the two in step.
 *
 * - { filter: id }: one of the site's filters (/f/<id>).
 * - { code, auto?, cls?, level? }: the editor's share code; with Adaptive Filtering, cls is ""
 *   (read from the game), "all" (any class) or a class name, and level a fixed strictness 0-6.
 *
 * Shared by the React pages and the editor. No DOM types here: the Worker's type check reads it too.
 */
export const APP_SCHEME = "poe2filters";
/** The app takes links up to this long (Windows hands them over on the command line). */
export const APP_LINK_MAX = 30_000;

export type AppLinkParts = { filter: string } | { code: string; auto?: boolean; cls?: string; level?: number };

const ID = /^[A-Za-z0-9_-]+$/;

/** The link, or null when the app couldn't take it (too long, or a part it would refuse). */
export function appInstallLink(p: AppLinkParts): string | null {
  const url = "filter" in p ? filterLink(p.filter) : codeLink(p.code, p.auto, p.cls, p.level);
  return url && url.length <= APP_LINK_MAX ? url : null;
}

function filterLink(id: string): string | null {
  return id && id.length <= 80 && ID.test(id) ? `${APP_SCHEME}://install?filter=${id}` : null;
}

function codeLink(code: string, auto = false, cls = "", level?: number): string | null {
  if (code.length < 16 || !ID.test(code)) return null;
  const url = `${APP_SCHEME}://install?f=${code}`;
  if (!auto) return url;
  if (cls.length > 20 || !/^[A-Za-z]*$/.test(cls)) return null;
  if (level === undefined || level === null) return `${url}&auto=1&cls=${cls}`;
  return Number.isInteger(level) && level >= 0 && level <= 6 ? `${url}&auto=1&cls=${cls}&level=${level}` : null;
}

/**
 * A share code's link: with Adaptive Filtering (`sync`) it carries the class and, unless the
 * strictness is Auto, the fixed level. The same choice the editor's Share link carries.
 */
export function shareAppLink(code: string, sync: boolean, cls: string, level?: number): string | null {
  return appInstallLink(sync ? { code, auto: true, cls, level } : { code });
}

interface Nav { userAgent: string; maxTouchPoints?: number }
const nav = (): Nav | undefined => (globalThis as { navigator?: Nav }).navigator;

/**
 * The app runs on Windows, Mac and Linux computers only. Phones, tablets, consoles and
 * Chromebooks never see the button (console players download or sync to their account instead).
 */
export function canInstallWithApp(ua = nav()?.userAgent ?? "", touchPoints = nav()?.maxTouchPoints ?? 0): boolean {
  if (/Android|iPhone|iPad|iPod|Mobile|CrOS|PlayStation|Xbox|Nintendo|SMART-TV|SmartTV|Tizen|Web0S/i.test(ua)) return false;
  // iPadOS asks for desktop pages as a Mac: a Mac has no touch screen.
  if (/Macintosh/.test(ua)) return touchPoints <= 1;
  return /Windows NT|Linux|X11/.test(ua);
}

interface Events { addEventListener(type: string, fn: () => void): void; removeEventListener(type: string, fn: () => void): void }
/** The page's window and document, as far as openInApp uses them. */
export interface Page {
  win: Events & { location: { href: string } };
  doc: Events & { hidden: boolean };
}
const page = (): Page => {
  const g = globalThis as unknown as { window: Page["win"]; document: Page["doc"] };
  return { win: g.window, doc: g.document };
};

/**
 * Open the link. The browser may ask first ("Open PoE2-Filter?"). There's no way to know for sure
 * that the app opened, so `done` is told "opened" when the page lost focus soon after (the app
 * came to the front), else "unsure" after a few seconds: then point to the download.
 */
export function openInApp(url: string, done: (result: "opened" | "unsure") => void, wait = 4000, { win, doc }: Page = page()): void {
  let settled = false;
  const finish = (r: "opened" | "unsure") => {
    if (settled) return;
    settled = true;
    win.removeEventListener("blur", onBlur);
    doc.removeEventListener("visibilitychange", onHide);
    clearTimeout(timer);
    done(r);
  };
  const onBlur = () => finish("opened");
  const onHide = () => { if (doc.hidden) finish("opened"); };
  win.addEventListener("blur", onBlur);
  doc.addEventListener("visibilitychange", onHide);
  const timer = setTimeout(() => finish("unsure"), wait);
  win.location.href = url;
}

/** What the page tells the player around a press of the button (the editor and the React pages). */
export const INSTALL_WORDS = {
  tooBig: "This filter has too many changes for a link. Copy its link instead and paste it in the app.",
  opening: "Opening the desktop app… If your browser asks, choose Open.",
  opened: "Check the desktop app: it asks before it installs anything.",
} as const;

/**
 * Press of an "Install with the app" button: say what happens, open the link, and call `unsure`
 * when the app didn't seem to open (to point to the download).
 */
export function installWithApp(url: string | null, say: (text: string, bad?: boolean) => void, unsure: () => void, open = openInApp): void {
  if (!url) {
    say(INSTALL_WORDS.tooBig, true);
    return;
  }
  say(INSTALL_WORDS.opening);
  open(url, (r) => (r === "opened" ? say(INSTALL_WORDS.opened) : unsure()));
}
