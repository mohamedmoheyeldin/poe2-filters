/**
 * Closed beta: while BETA_GATE is on, only testers can use the website, the API, sign-in and
 * the cloud panel in the desktop app.
 *
 * Tester codes are long random strings made by `npm run tester-code` (150 bits, e.g.
 * `P2F-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX`); they can't be guessed. The BETA_TESTERS secret
 * holds only their SHA-256 hashes, as `name:<sha256 hex>,name:<sha256 hex>`, so not even the
 * secret contains a usable code. Wrong guesses are limited per IP (BETA_LIMITER).
 *
 * A tester enters their code once and gets a pass: `name.HMAC(SESSION_PEPPER, name|hash)`.
 * The pass, not the code, is what's kept (HttpOnly cookie on the web, keychain in the app).
 * Removing a tester from the secret revokes their pass at once. Everything is checked on the
 * server, so nothing in the public app or pages unlocks anything by itself.
 */
import { safeEqual } from "../crypto/tokens";
import { hex } from "../crypto/encoding";
import { cookieValue } from "../db/sessions";
import type { Env } from "../types";

export const BETA_COOKIE = "poe2fu_beta";
export const BETA_HEADER = "x-beta-pass";
const PASS_MAX_AGE_S = 180 * 24 * 3600;
const NAME_RE = /^[A-Za-z0-9_-]{1,32}$/;
const HASH_RE = /^[0-9a-f]{64}$/;
/** Shortest code accepted at all (generated ones are 39 characters). */
export const MIN_CODE_LENGTH = 24;

/** On unless explicitly "off" (fail closed). */
export const betaOn = (env: Env) => (env.BETA_GATE ?? "on").trim().toLowerCase() !== "off";

/** name -> SHA-256 hex of the tester's code. Malformed entries are ignored. */
function testers(env: Env): Map<string, string> {
  const map = new Map<string, string>();
  for (const item of (env.BETA_TESTERS || "").split(",")) {
    const i = item.indexOf(":");
    if (i < 0) continue;
    const name = item.slice(0, i).trim();
    const hash = item.slice(i + 1).trim().toLowerCase();
    if (NAME_RE.test(name) && HASH_RE.test(hash)) map.set(name, hash);
  }
  return map;
}

/** Codes are compared in a normal form: no spaces, upper case (people retype them). */
export const normalizeCode = (code: string) => code.replace(/\s+/g, "").toUpperCase();

export async function codeHash(code: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalizeCode(code))));
}

async function sign(env: Env, name: string, hash: string): Promise<string | null> {
  if (!env.SESSION_PEPPER) return null;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`beta:${env.SESSION_PEPPER}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${name}|${hash}`));
  return `${name}.${hex(mac)}`;
}

/** The pass for a tester code, or null if the code isn't on the list. */
export async function passForCode(env: Env, code: string): Promise<{ name: string; pass: string } | null> {
  const given = normalizeCode(code);
  if (given.length < MIN_CODE_LENGTH || given.length > 128) return null;
  const h = await codeHash(given);
  let found: { name: string; pass: string } | null = null;
  for (const [name, stored] of testers(env)) {
    // Check every entry (no early exit) so timing doesn't hint at list position.
    if (safeEqual(h, stored)) {
      const pass = await sign(env, name, stored);
      if (pass) found = { name, pass };
    }
  }
  return found;
}

/** The tester's name if the pass is valid now, else null. */
export async function checkPass(env: Env, pass: string | null | undefined): Promise<string | null> {
  if (!pass || pass.length > 200) return null;
  const dot = pass.indexOf(".");
  if (dot < 1) return null;
  const name = pass.slice(0, dot);
  const hash = testers(env).get(name);
  if (!hash) return null;
  const expected = await sign(env, name, hash);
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

export function gatePage(wrong = false, status = 401, next: string | null = null): Response {
  const body =
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="robots" content="noindex"><title>Private beta</title><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/site.css"></head>` +
    `<body><main class="narrow"><h1>Private beta</h1>` +
    `<p>This site is open to testers only for now. Local filter updates in the desktop app work for everyone.</p>` +
    `<form method="post" action="/beta" class="beta-form">` +
    (next === "/admin" ? `<input type="hidden" name="next" value="/admin">` : "") +
    `<label for="code">Tester code</label>` +
    `<input id="code" name="code" type="password" autocomplete="off" required maxlength="128">` +
    `<button class="btn" type="submit">Enter</button></form>` +
    (wrong ? `<p class="err">That code isn't valid.</p>` : "") +
    `<p class="notice">This site is fan-made and not affiliated with Grinding Gear Games in any way.</p>` +
    `</main></body></html>`;
  return new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
