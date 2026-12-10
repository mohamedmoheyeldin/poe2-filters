/**
 * Web cookies and desktop device tokens. Only SHA-256(pepper:token) is stored (spec §11).
 * Web requests that change state also need a CSRF token derived from the cookie.
 */
import { hashToken, randomToken, safeEqual } from "../crypto/tokens";
import { nowSec, type Deps, type Env } from "../types";

export const WEB_SESSION_S = 30 * 24 * 3600;
export const DEVICE_SESSION_S = 365 * 24 * 3600;

export interface Auth {
  accountUuid: string;
  /** publisher: an `X-Publisher-Key` header (retired with publishing on 2026-12-10; nothing makes one now). */
  kind: "web" | "desktop" | "publisher";
  rawToken: string;
}

export async function createSession(
  env: Env,
  deps: Deps,
  accountUuid: string,
  kind: "web" | "desktop",
  label: string | null,
): Promise<string> {
  const token = randomToken(32);
  const now = nowSec(deps);
  await env.DB.prepare(
    "INSERT INTO sessions (id_hash, account_uuid, kind, label, created_at, expires_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(await hashToken(env, token), accountUuid, kind, label, now, now + (kind === "web" ? WEB_SESSION_S : DEVICE_SESSION_S), now)
    .run();
  return token;
}

export function cookieValue(req: Request, name: string): string | null {
  const header = req.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

export function sessionCookie(token: string, maxAge = WEB_SESSION_S): string {
  return `sid=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

export const clearCookie = () => "sid=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0";

/** The signed-in account for a request (cookie or `Authorization: Bearer`), or null. */
export async function authenticate(req: Request, env: Env, deps: Deps): Promise<Auth | null> {
  const bearer = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") || "")?.[1];
  const raw = bearer ?? cookieValue(req, "sid");
  if (!raw || raw.length > 200) return null;
  const now = nowSec(deps);
  const row = await env.DB.prepare("SELECT account_uuid, kind, expires_at FROM sessions WHERE id_hash = ?")
    .bind(await hashToken(env, raw))
    .first<{ account_uuid: string; kind: "web" | "desktop"; expires_at: number }>();
  if (!row || row.expires_at <= now) return null;
  // A cookie can't be used as a device token and the other way round.
  if ((bearer && row.kind !== "desktop") || (!bearer && row.kind !== "web")) return null;
  await env.DB.batch([
    env.DB.prepare("UPDATE sessions SET last_used_at = ? WHERE id_hash = ?").bind(now, await hashToken(env, raw)),
    env.DB.prepare("UPDATE users SET last_seen_at = ? WHERE account_uuid = ?").bind(now, row.account_uuid),
  ]);
  return { accountUuid: row.account_uuid, kind: row.kind, rawToken: raw };
}

export async function csrfToken(env: Env, rawSessionToken: string): Promise<string> {
  return (await hashToken(env, `csrf:${rawSessionToken}`)).slice(0, 32);
}

/** Same-origin + CSRF header for cookie-authenticated requests that change state. */
export async function checkCsrf(req: Request, env: Env, auth: Auth, origin: string): Promise<boolean> {
  // Bearer tokens and publisher keys are never sent by browsers on their own.
  if (auth.kind === "desktop" || auth.kind === "publisher") return true;
  const reqOrigin = req.headers.get("origin");
  if (reqOrigin !== origin) return false;
  const header = req.headers.get("x-csrf-token") || "";
  return safeEqual(header, await csrfToken(env, auth.rawToken));
}
