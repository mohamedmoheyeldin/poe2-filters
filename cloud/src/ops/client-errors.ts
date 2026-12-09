/**
 * Errors players hit in their browser (shared/client-errors.ts sends them). Kept in D1, one row
 * per distinct error with a count, and listed on the admin page. Only from this site's own pages,
 * small, and capped in number, so it can't be used to fill the database.
 */
import { nowSec, type Deps, type Env } from "../types";
import { json, publicOrigin } from "../util/http";

/** Distinct errors kept; the oldest are dropped past this. */
const KEEP = 300;
const MAX_BODY = 4096;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\x00-\x08\x0b-\x1f]/g, "").trim().slice(0, max) : "");

/** The browser's family and major version only (no full user agent string). */
export function browserName(ua: string): string {
  const m = /(Edg|OPR)\/(\d+)/.exec(ua) ?? /(Firefox|Chrome|Version)\/(\d+)/.exec(ua);
  const name = !m ? "Other" : m[1] === "Edg" ? "Edge" : m[1] === "OPR" ? "Opera" : m[1] === "Version" ? "Safari" : m[1];
  const os = /Windows/.test(ua) ? "Windows" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "Mac" : /Android/.test(ua) ? "Android" : /Linux/.test(ua) ? "Linux" : "";
  return `${name}${m ? ` ${m[2]}` : ""}${os ? ` on ${os}` : ""}`;
}

async function sha(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** POST /api/client-error. Always answers 204 unless the request isn't from this site. */
export async function clientError(req: Request, env: Env, deps: Deps): Promise<Response> {
  const origin = (req.headers.get("origin") || "").replace(/\/$/, "");
  if (origin !== publicOrigin(env, req)) return new Response(null, { status: 403 });
  const raw = await req.text().catch(() => "");
  if (raw.length > MAX_BODY) return new Response(null, { status: 413 });
  let b: Record<string, unknown> = {};
  try { b = JSON.parse(raw) as Record<string, unknown>; } catch { return new Response(null, { status: 400 }); }
  const app = b.app === "editor" ? "editor" : "site";
  const message = text(b.message, 500);
  if (!message) return new Response(null, { status: 204 });
  const source = text(b.source, 200);
  const page = text(b.page, 200).replace(/[?#].*$/, "");
  const stack = text(b.stack, 2000);
  const now = nowSec(deps);
  const hash = await sha(`${app}|${message}|${source}`);
  await env.DB.prepare(
    `INSERT INTO client_errors (hash, app, message, stack, source, page, browser, count, first_seen, last_seen)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
     ON CONFLICT(hash) DO UPDATE SET count = count + 1, last_seen = excluded.last_seen, page = excluded.page, browser = excluded.browser`,
  ).bind(hash, app, message, stack, source, page, browserName(req.headers.get("user-agent") || ""), now, now).run();
  // Now and then, drop the oldest past the cap.
  if (Math.random() < 0.05) {
    await env.DB.prepare(`DELETE FROM client_errors WHERE hash NOT IN (SELECT hash FROM client_errors ORDER BY last_seen DESC LIMIT ${KEEP})`).run();
  }
  return new Response(null, { status: 204 });
}

/** For the admin page: the most recent distinct errors. */
export async function listClientErrors(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    "SELECT hash, app, message, stack, source, page, browser, count, first_seen, last_seen FROM client_errors ORDER BY last_seen DESC LIMIT 100",
  ).all();
  return json({ errors: results });
}
