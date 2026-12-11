import type { Env } from "../types";
import { b64urlEncode, hex } from "./encoding";

/** Random URL-safe token (default 32 bytes). */
export function randomToken(bytes = 32): string {
  return b64urlEncode(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** What the DB stores for session/device tokens and one-time codes: SHA-256(pepper:token). */
export async function hashToken(env: Env, token: string): Promise<string> {
  const pepper = env.SESSION_PEPPER;
  if (!pepper) throw new Error("SESSION_PEPPER is not configured");
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${pepper}:${token}`));
  return hex(d);
}

/** PKCE S256 challenge for a verifier. */
export async function pkceChallenge(verifier: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return b64urlEncode(new Uint8Array(d));
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a.codePointAt(i) ?? 0) ^ (b.codePointAt(i) ?? 0);
  return diff === 0;
}
