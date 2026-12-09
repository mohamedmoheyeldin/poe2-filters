/**
 * Browser side of error logging: sends what broke on a page to /api/client-error, so the admin
 * page can list the errors players actually hit. No third-party service, no cookies, and nothing
 * about the player beyond the page address and the browser's name. Used by the React pages and
 * the editor. Nothing here runs in the Worker.
 */

/** At most this many reports per page view, so a loop can't flood anything. */
const MAX_PER_VIEW = 5;
let sent = 0;
const seen = new Set<string>();

export interface ClientError { message: string; stack?: string; source?: string }

function clean(e: unknown): ClientError {
  if (e instanceof Error) return { message: `${e.name}: ${e.message}`, stack: e.stack };
  return { message: typeof e === "string" ? e : (() => { try { return JSON.stringify(e); } catch { return String(e); } })() };
}

/** Sends one error. Never throws, never waits. */
export function reportError(e: unknown, app: "site" | "editor", source?: string): void {
  try {
    const err = clean(e);
    const key = `${err.message}|${source ?? ""}`;
    if (sent >= MAX_PER_VIEW || seen.has(key) || !err.message) return;
    seen.add(key);
    sent++;
    const body = JSON.stringify({
      app,
      message: err.message.slice(0, 500),
      stack: (err.stack ?? "").slice(0, 2000),
      source: (source ?? "").slice(0, 200),
      page: location.pathname.slice(0, 200),
    });
    void fetch("/api/client-error", { method: "POST", body, headers: { "content-type": "application/json" }, credentials: "omit", keepalive: true }).catch(() => {});
  } catch {
    // Reporting must never break the page.
  }
}

/** Errors that nothing on the page caught. Extensions' own errors are left out. */
export function installErrorReporting(app: "site" | "editor"): void {
  window.addEventListener("error", (ev) => {
    const file = ev.filename || "";
    if (file && !file.startsWith(location.origin)) return;
    reportError(ev.error ?? ev.message, app, file ? `${file.replace(location.origin, "")}:${ev.lineno}:${ev.colno}` : undefined);
  });
  window.addEventListener("unhandledrejection", (ev) => reportError(ev.reason, app, "promise"));
}
