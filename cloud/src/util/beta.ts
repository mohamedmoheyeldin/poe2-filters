/**
 * Closed beta: while BETA_GATE is on, only testers can use the website, the API and sign-in.
 *
 * Testers are listed in the BETA_TESTERS secret as `name:code,name:code` (codes are 12+
 * characters). A tester enters their code once (on the website, or in the desktop app) and
 * gets a pass: `name.HMAC(SESSION_PEPPER, name|code)`. The pass, not the code, is what's
 * stored (HttpOnly cookie on the web, keychain in the app). Removing a tester from the secret
 * revokes their pass at once. The gate is checked on the server, so nothing in the public
 * app or pages unlocks anything by itself.
 */
import { safeEqual } from "../crypto/tokens";
import { hex } from "../crypto/encoding";
import { cookieValue } from "../db/sessions";
import type { Env } from "../types";

export const BETA_COOKIE = "poe2fu_beta";
export const BETA_HEADER = "x-beta-pass";
const PASS_MAX_AGE_S = 180 * 24 * 3600;
const NAME_RE = /^[A-Za-z0-9_-]{1,32}$/;

/** On unless explicitly "off" (fail closed). */
export const betaOn = (env: Env) => (env.BETA_GATE ?? "on").trim().toLowerCase() !== "off";

function testers(env: Env): Map<string, string> {
  const map = new Map<string, string>();
  for (const item of (env.BETA_TESTERS || "").split(",")) {
    const i = item.indexOf(":");
    if (i < 0) continue;
    const name = item.slice(0, i).trim();
    const code = item.slice(i + 1).trim();
    if (NAME_RE.test(name) && code.length >= 12) map.set(name, code);
  }
  return map;
}

async function sign(env: Env, name: string, code: string): Promise<string | null> {
  if (!env.SESSION_PEPPER) return null;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`beta:${env.SESSION_PEPPER}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${name}|${code}`));
  return `${name}.${hex(mac)}`;
}

/** The pass for a tester code, or null if the code isn't on the list. */
export async function passForCode(env: Env, code: string): Promise<{ name: string; pass: string } | null> {
  const given = code.trim();
  let found: { name: string; pass: string } | null = null;
  for (const [name, c] of testers(env)) {
    // Check every entry (no early exit) so timing doesn't hint at list position.
    if (safeEqual(given, c)) {
      const pass = await sign(env, name, c);
      if (pass) found = { name, pass };
    }
  }
  return found;
}

/** The tester's name if the pass is valid now, else null. */
export async function checkPass(env: Env, pass: string | null | undefined): Promise<string | null> {
  if (!pass) return null;
  const dot = pass.indexOf(".");
  if (dot < 1) return null;
  const name = pass.slice(0, dot);
  const code = testers(env).get(name);
  if (!code) return null;
  const expected = await sign(env, name, code);
  return expected && safeEqual(pass, expected) ? name : null;
}

/** A pass sent by the app (header), the browser (cookie) or the desktop sign-in link (?beta=). */
export function passFromRequest(req: Request, url: URL): string | null {
  return (
    req.headers.get(BETA_HEADER) ||
    cookieValue(req, BETA_COOKIE) ||
    (url.pathname === "/oauth/start" ? url.searchParams.get("beta") : null)
  );
}

export const betaCookie = (pass: string) =>
  `${BETA_COOKIE}=${pass}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${PASS_MAX_AGE_S}`;

export function gatePage(wrong = false, status = 401): Response {
  const body =
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="robots" content="noindex"><title>Private beta</title><link rel="stylesheet" href="/site.css"></head>` +
    `<body><main class="narrow"><h1>Private beta</h1>` +
    `<p>This site is open to testers only for now. Local filter updates in the desktop app work for everyone.</p>` +
    `<form method="post" action="/beta" class="beta-form">` +
    `<label for="code">Tester code</label>` +
    `<input id="code" name="code" type="password" autocomplete="off" required maxlength="128">` +
    `<button class="btn" type="submit">Enter</button></form>` +
    (wrong ? `<p class="err">That code isn't valid.</p>` : "") +
    `<p class="notice"><b>Third-Party Notice:</b> This product isn&#39;t affiliated with or endorsed by Grinding Gear Games in any way.</p>` +
    `</main></body></html>`;
  return new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
