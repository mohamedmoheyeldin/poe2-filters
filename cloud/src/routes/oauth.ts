/**
 * /oauth/start and /oauth/callback (spec §8).
 * state is single-use with a 10-minute TTL; PKCE S256 on every flow.
 * Desktop flow: the callback hands a one-time 60-second code to the app's loopback port;
 * the app swaps it for a device token at /api/device/exchange.
 */
import { createSession, sessionCookie } from "../db/sessions";
import { hashToken, pkceChallenge, randomToken } from "../crypto/tokens";
import { GggError } from "../ggg/client";
import { authorizeUrl, exchangeCode, getProfile, REFRESH_LIFETIME_S, sealPair, storeTokensStatements } from "../ggg/oauth";
import { sendAll } from "../sync/scheduler";
import { nowSec, type Deps, type Env } from "../types";
import { apiError, clientIp, publicOrigin } from "../util/http";
import { log } from "../util/log";
import { demoAuthorizeUrl, demoOn } from "../demo/ggg";

const STATE_TTL_S = 600;
const NONCE_RE = /^[A-Za-z0-9_-]{16,128}$/;

function page(title: string, message: string, status = 200): Response {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.codePointAt(0)};`);
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
      `<title>${esc(title)}</title><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/site.css"></head><body><main class="narrow">` +
      `<h1>${esc(title)}</h1><p>${esc(message)}</p><p><a class="btn" href="/">Back to the start page</a></p></main></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}

export async function handleOAuth(req: Request, env: Env, deps: Deps): Promise<Response> {
  const url = new URL(req.url);
  if (req.method !== "GET") return apiError(405, "method", "Method not allowed");
  const limited = await env.API_LIMITER.limit({ key: `oauth:${clientIp(req)}` });
  if (!limited.success) return page("Slow down", "Too many sign-in attempts. Try again in a minute.", 429);

  if (url.pathname === "/oauth/start") return start(url, req, env, deps);
  if (url.pathname === "/oauth/callback") return callback(url, req, env, deps);
  return apiError(404, "not_found", "Not found");
}

async function start(url: URL, req: Request, env: Env, deps: Deps): Promise<Response> {
  if (!env.GGG_CLIENT_ID || !env.GGG_CLIENT_SECRET) {
    return page(
      "Cloud sync isn't open yet",
      "Account sync is coming: it needs Grinding Gear Games to approve this app first. Local filter updates in the desktop app work already.",
      503,
    );
  }
  const flow = url.searchParams.get("flow") === "desktop" ? "desktop" : "web";
  let port: number | null = null;
  let nonce: string | null = null;
  if (flow === "desktop") {
    port = Number(url.searchParams.get("port"));
    nonce = url.searchParams.get("nonce");
    if (!Number.isInteger(port) || port < 1024 || port > 65535) return page("Invalid request", "Bad port.", 400);
    if (!nonce || !NONCE_RE.test(nonce)) return page("Invalid request", "Bad nonce.", 400);
  }
  const state = randomToken(24);
  const verifier = randomToken(48);
  await env.DB.prepare(
    "INSERT INTO oauth_states (state, verifier, flow, desktop_port, desktop_nonce, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(state, verifier, flow, port, nonce, nowSec(deps))
    .run();
  const origin = publicOrigin(env, req);
  const redirectUri = `${origin}/oauth/callback`;
  const target = authorizeUrl(env, { state, challenge: await pkceChallenge(verifier), redirectUri });
  return Response.redirect(demoOn(env) ? demoAuthorizeUrl(target, origin) : target, 302);
}

async function callback(url: URL, req: Request, env: Env, deps: Deps): Promise<Response> {
  const state = url.searchParams.get("state") || "";
  const code = url.searchParams.get("code") || "";
  // Single use: take the state out before anything else.
  const row = state
    ? await env.DB.prepare("DELETE FROM oauth_states WHERE state = ? RETURNING verifier, flow, desktop_port, desktop_nonce, created_at")
        .bind(state)
        .first<{ verifier: string; flow: string; desktop_port: number | null; desktop_nonce: string | null; created_at: number }>()
    : null;
  if (!row || nowSec(deps) - row.created_at > STATE_TTL_S) {
    return page("Sign-in expired", "That sign-in link is no longer valid. Start again.", 400);
  }
  if (url.searchParams.get("error") || !code) {
    return page("Not connected", "Path of Exile sign-in was canceled or refused. Nothing was changed.", 400);
  }

  const redirectUri = `${publicOrigin(env, req)}/oauth/callback`;
  let profile: { uuid: string; name: string };
  let tokens;
  try {
    tokens = await exchangeCode(env, deps, code, row.verifier, redirectUri);
    profile = await getProfile(env, deps, tokens.access_token);
  } catch (e) {
    log("oauth_failed", { status: e instanceof GggError ? e.status : 0, code: e instanceof GggError ? e.code : String(e) });
    return page("Sign-in failed", "Path of Exile didn't accept the sign-in. Please try again in a moment.", 502);
  }

  const now = nowSec(deps);
  const sealed = await sealPair(env, tokens.access_token, tokens.refresh_token);
  const existing = await env.DB.prepare("SELECT account_uuid FROM users WHERE account_uuid = ?").bind(profile.uuid).first();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO users (account_uuid, account_name, status, signin_expires_at, created_at, last_seen_at)
       VALUES (?, ?, 'active', ?, ?, ?)
       ON CONFLICT(account_uuid) DO UPDATE SET account_name = excluded.account_name, status = 'active',
         signin_expires_at = excluded.signin_expires_at, last_seen_at = excluded.last_seen_at`,
    ).bind(profile.uuid, profile.name, now + REFRESH_LIFETIME_S, now, now),
    storeTokensStatements(env, deps, profile.uuid, sealed, now + tokens.expires_in, now + REFRESH_LIFETIME_S),
  ]);
  log("connected", { account: profile.uuid, flow: row.flow, returning: !!existing });
  // A returning user may have selections that went stale while signed out.
  if (existing) await sendAll(env, [profile.uuid], "settings");

  if (row.flow === "desktop") {
    const deviceCode = randomToken(32);
    await env.DB.prepare("INSERT INTO device_codes (code_hash, account_uuid, nonce, created_at) VALUES (?, ?, ?, ?)")
      .bind(await hashToken(env, deviceCode), profile.uuid, row.desktop_nonce, now)
      .run();
    const q = new URLSearchParams({ code: deviceCode, nonce: row.desktop_nonce || "" });
    return Response.redirect(`http://127.0.0.1:${row.desktop_port}/callback?${q}`, 302);
  }

  const sid = await createSession(env, deps, profile.uuid, "web", null);
  return new Response(null, { status: 302, headers: { location: "/dashboard", "set-cookie": sessionCookie(sid) } });
}
