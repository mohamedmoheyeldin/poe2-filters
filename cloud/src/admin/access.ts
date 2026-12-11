/**
 * Cloudflare Access for the admin panel (master plan section 2). When ACCESS_TEAM_DOMAIN and
 * ACCESS_AUD are set, /admin and /api/admin/* need the token Cloudflare Access adds after its own
 * login (header Cf-Access-Jwt-Assertion), checked here: RS256 signature against the team's public
 * keys, issuer, audience (the application's AUD tag) and expiry. ACCESS_ADMINS (emails) narrows it
 * further. Until they're set, the tester-code check in routes.ts is used instead.
 */
import type { Env } from "../types";

export const accessOn = (env: Env) => !!(env.ACCESS_TEAM_DOMAIN && env.ACCESS_AUD);

type Jwk = JsonWebKey & { kid?: string };
let certCache: { url: string; at: number; keys: Jwk[] } | null = null;
const CERT_TTL_MS = 60 * 60 * 1000;

function b64url(s: string): Uint8Array {
  const b = atob(s.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(s.length / 4) * 4, "="));
  return Uint8Array.from(b, (c) => c.codePointAt(0) ?? 0);
}
const jsonPart = (s: string) => JSON.parse(new TextDecoder().decode(b64url(s)));

async function teamKeys(team: string, fetcher: typeof fetch, now: number, refresh = false): Promise<Jwk[]> {
  const url = `${team.replace(/\/$/, "")}/cdn-cgi/access/certs`;
  if (!refresh && certCache && certCache.url === url && now - certCache.at < CERT_TTL_MS) return certCache.keys;
  const r = await fetcher(url);
  if (!r.ok) throw new Error(`access certs ${r.status}`);
  const keys = ((await r.json()) as { keys?: Jwk[] }).keys ?? [];
  certCache = { url, at: now, keys };
  return keys;
}

/** Test hook: forget cached keys. */
export const resetAccessCache = () => { certCache = null; };

/** The verified email from a Cloudflare Access token, or null. */
export async function accessEmail(req: Request, env: Env, fetcher: typeof fetch = fetch, nowMs = Date.now()): Promise<string | null> {
  const token = req.headers.get("cf-access-jwt-assertion");
  if (!token || !accessOn(env)) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const head = jsonPart(parts[0]) as { alg?: string; kid?: string };
    const claims = jsonPart(parts[1]) as { iss?: string; aud?: string | string[]; exp?: number; nbf?: number; email?: string };
    if (head.alg !== "RS256") return null;
    const team = env.ACCESS_TEAM_DOMAIN!.replace(/\/$/, "");
    if (claims.iss !== team) return null;
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!aud.includes(env.ACCESS_AUD)) return null;
    const now = nowMs / 1000;
    if (!claims.exp || claims.exp < now - 30 || (claims.nbf && claims.nbf > now + 30)) return null;

    let keys = await teamKeys(team, fetcher, nowMs);
    let jwk = keys.find((k) => k.kid === head.kid);
    if (!jwk) { keys = await teamKeys(team, fetcher, nowMs, true); jwk = keys.find((k) => k.kid === head.kid); }
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!ok || !claims.email) return null;
    const email = claims.email.toLowerCase();
    const allowed = (env.ACCESS_ADMINS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    return allowed.length && !allowed.includes(email) ? null : email;
  } catch {
    return null;
  }
}
