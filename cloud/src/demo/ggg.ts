/**
 * Demo mode (GGG_DEMO = "on", staging only): the full cloud-sync flow without GGG.
 *
 * GGG isn't registering new applications yet, so the real "Connect Path of Exile" can't work.
 * In demo mode:
 * - "Connect" goes to /demo/authorize, a clearly labeled practice sign-in on this site (it
 *   never asks for a real password and doesn't look like pathofexile.com).
 * - All server-side calls to "GGG" go to a simulated API at https://ggg-demo.invalid, answered
 *   in-process from D1, following GGG's documented behavior: OAuth 2.1 code + PKCE S256,
 *   30-second codes, 28-day access / 90-day refresh tokens with rotation, /profile, and the
 *   item-filter endpoints (list, create, partial update by POST, 404 for unknown IDs,
 *   rate-limit headers).
 * - /demo/account shows the filters on the practice account, i.e. what a player would see in game.
 *
 * Everything else (throttle, reconcile, queue, crons, sealing) is the real production code.
 * Production keeps GGG_DEMO off.
 */
import { hashToken, pkceChallenge, randomToken, safeEqual } from "../crypto/tokens";
import { hex } from "../crypto/encoding";
import { authenticate } from "../db/sessions";
import { nowSec, type Deps, type Env } from "../types";
import { publicOrigin } from "../util/http";

export const DEMO_BASE = "https://ggg-demo.invalid";
const DEMO_CLIENT_ID = "poe2filters-demo";
const DEMO_CLIENT_SECRET = "demo-secret-not-real";
const CODE_TTL_S = 30;
const ACCESS_S = 28 * 24 * 3600;
const REFRESH_S = 90 * 24 * 3600;
const NAME_RE = /^[A-Za-z0-9_#-]{3,30}$/;

export const demoOn = (env: Env) => (env.GGG_DEMO || "").trim().toLowerCase() === "on";

/** The Worker's env with "GGG" pointed at the simulated API. */
export function demoEnv(env: Env): Env {
  return {
    ...env,
    GGG_CLIENT_ID: DEMO_CLIENT_ID,
    GGG_CLIENT_SECRET: DEMO_CLIENT_SECRET,
    GGG_CONTACT: env.GGG_CONTACT || "demo@poe2filters.com",
    GGG_API_BASE: DEMO_BASE,
    GGG_OAUTH_BASE: `${DEMO_BASE}/oauth`,
    GGG_MIN_GAP_MS: "250",
  };
}

/** Deps whose fetch answers ggg-demo.invalid in-process. */
export function demoDeps(env: Env, deps: Deps): Deps {
  return {
    ...deps,
    fetch: (input, init) => {
      const req = new Request(input, init);
      if (new URL(req.url).origin === DEMO_BASE) return mockGgg(req, env, deps);
      return deps.fetch(req);
    },
  };
}

/** The browser-facing authorize URL: our practice sign-in page instead of GGG's. */
export function demoAuthorizeUrl(gggUrl: string, origin: string): string {
  return gggUrl.replace(`${DEMO_BASE}/oauth/authorize`, `${origin}/demo/authorize`);
}

const demoUuid = async (name: string) =>
  hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`demo:${name.toLowerCase()}`))).slice(0, 32);

// ---------------------------------------------------------------- simulated GGG API

const RATE_HEADERS = {
  "x-rate-limit-policy": "demo-item-filter",
  "x-rate-limit-rules": "client",
  "x-rate-limit-client": "30:60:60",
  "x-rate-limit-client-state": "1:60:0",
};

function gggJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...RATE_HEADERS } });
}
const gggError = (status: number, code: number, message: string) => gggJson({ error: { code, message } }, status);
const oauthError = (error: string, status = 400) => gggJson({ error }, status);

async function issueTokens(env: Env, deps: Deps, uuid: string, name: string, refreshExpiresAt?: number) {
  const now = nowSec(deps);
  const access = randomToken(32);
  const refresh = randomToken(32);
  const refreshExp = refreshExpiresAt ?? now + REFRESH_S; // a refreshed token keeps the original expiry
  await env.DB.batch([
    env.DB.prepare("INSERT INTO demo_tokens (token_hash, kind, uuid, name, expires_at) VALUES (?, 'access', ?, ?, ?)").bind(
      await hashToken(env, access), uuid, name, now + ACCESS_S),
    env.DB.prepare("INSERT INTO demo_tokens (token_hash, kind, uuid, name, expires_at) VALUES (?, 'refresh', ?, ?, ?)").bind(
      await hashToken(env, refresh), uuid, name, refreshExp),
  ]);
  return gggJson({
    access_token: access,
    expires_in: ACCESS_S,
    token_type: "bearer",
    scope: "account:profile account:item_filter",
    username: name,
    sub: uuid,
    refresh_token: refresh,
  });
}

async function tokenEndpoint(req: Request, env: Env, deps: Deps): Promise<Response> {
  const form = new URLSearchParams(await req.text());
  if (form.get("client_id") !== DEMO_CLIENT_ID || form.get("client_secret") !== DEMO_CLIENT_SECRET) {
    return oauthError("invalid_client", 401);
  }
  const now = nowSec(deps);
  if (form.get("grant_type") === "authorization_code") {
    const row = await env.DB.prepare(
      "DELETE FROM demo_codes WHERE code_hash = ? RETURNING challenge, redirect_uri, uuid, name, created_at",
    )
      .bind(await hashToken(env, form.get("code") || ""))
      .first<{ challenge: string; redirect_uri: string; uuid: string; name: string; created_at: number }>();
    if (!row || now - row.created_at > CODE_TTL_S) return oauthError("invalid_grant");
    if (row.redirect_uri !== form.get("redirect_uri")) return oauthError("invalid_grant");
    if (!safeEqual(await pkceChallenge(form.get("code_verifier") || ""), row.challenge)) return oauthError("invalid_grant");
    return issueTokens(env, deps, row.uuid, row.name);
  }
  if (form.get("grant_type") === "refresh_token") {
    // Rotation: the used refresh token dies at once; the new one inherits its expiry.
    const row = await env.DB.prepare(
      "DELETE FROM demo_tokens WHERE token_hash = ? AND kind = 'refresh' RETURNING uuid, name, expires_at",
    )
      .bind(await hashToken(env, form.get("refresh_token") || ""))
      .first<{ uuid: string; name: string; expires_at: number }>();
    if (!row || row.expires_at <= now) return oauthError("invalid_grant");
    return issueTokens(env, deps, row.uuid, row.name, row.expires_at);
  }
  return oauthError("unsupported_grant_type");
}

interface FilterRow {
  id: string;
  filter_name: string;
  realm: string;
  description: string | null;
  version: string | null;
  type: string;
  size: number;
  updated_at: number;
}

const filterOut = (f: FilterRow, withValidation: boolean) => ({
  id: f.id,
  filter_name: f.filter_name,
  realm: f.realm,
  description: f.description,
  version: f.version,
  type: f.type,
  ...(withValidation ? { validation: { valid: true, version: f.version, validated: new Date(f.updated_at * 1000).toISOString() } } : {}),
});

async function mockGgg(req: Request, env: Env, deps: Deps): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  if (path === "/oauth/token" && req.method === "POST") return tokenEndpoint(req, env, deps);

  const bearer = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") || "")?.[1];
  const tok = bearer
    ? await env.DB.prepare("SELECT uuid, name, expires_at FROM demo_tokens WHERE token_hash = ? AND kind = 'access'")
        .bind(await hashToken(env, bearer))
        .first<{ uuid: string; name: string; expires_at: number }>()
    : null;
  if (!tok || tok.expires_at <= nowSec(deps)) return gggError(401, 8, "Unauthorized");

  if (req.method === "GET" && path === "/profile") return gggJson({ uuid: tok.uuid, name: tok.name });

  if (path === "/item-filter" && req.method === "GET") {
    const rows = await env.DB.prepare("SELECT * FROM demo_filters WHERE uuid = ? ORDER BY created_at").bind(tok.uuid).all<FilterRow>();
    return gggJson({ filters: rows.results.map((f) => filterOut(f, false)) });
  }

  const now = nowSec(deps);
  if (path === "/item-filter" && req.method === "POST") {
    const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!b || typeof b.filter_name !== "string" || typeof b.filter !== "string" || b.realm !== "poe2") {
      return gggError(400, 2, "Invalid query");
    }
    if (b.public === true) return gggError(400, 2, "Demo: public filters are not simulated");
    const id = randomToken(9);
    await env.DB.prepare(
      `INSERT INTO demo_filters (id, uuid, filter_name, realm, description, version, type, size, created_at, updated_at)
       VALUES (?, ?, ?, 'poe2', ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, tok.uuid, b.filter_name, (b.description as string) ?? null, (b.version as string) ?? null,
        (b.type as string) || "Normal", b.filter.length, now, now)
      .run();
    const row = await env.DB.prepare("SELECT * FROM demo_filters WHERE id = ?").bind(id).first<FilterRow>();
    return gggJson({ filter: filterOut(row!, true) });
  }

  const m = /^\/item-filter\/([^/]+)$/.exec(path);
  if (m && req.method === "POST") {
    const id = decodeURIComponent(m[1]);
    const row = await env.DB.prepare("SELECT * FROM demo_filters WHERE id = ? AND uuid = ?").bind(id, tok.uuid).first<FilterRow>();
    if (!row) return gggError(404, 1, "Resource not found");
    const b = ((await req.json().catch(() => null)) as Record<string, unknown> | null) ?? {};
    if ("public" in b && b.public !== true) return gggError(400, 2, "public must be true if present");
    await env.DB.prepare(
      `UPDATE demo_filters SET filter_name = COALESCE(?, filter_name), description = COALESCE(?, description),
         version = COALESCE(?, version), size = COALESCE(?, size), updated_at = ? WHERE id = ?`,
    )
      .bind((b.filter_name as string) ?? null, (b.description as string) ?? null, (b.version as string) ?? null,
        typeof b.filter === "string" ? b.filter.length : null, now, id)
      .run();
    const updated = await env.DB.prepare("SELECT * FROM demo_filters WHERE id = ?").bind(id).first<FilterRow>();
    return gggJson({ filter: filterOut(updated!, true) });
  }
  return gggError(404, 1, "Resource not found");
}

// ---------------------------------------------------------------- pages

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.codePointAt(0)};`);

function htmlPage(title: string, body: string, status = 200): Response {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
      `<meta name="robots" content="noindex"><title>${esc(title)}</title><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/site.css"></head>` +
      `<body><main class="narrow">${body}` +
      `<p class="notice">This site is fan-made and not affiliated with Grinding Gear Games in any way.</p>` +
      `</main></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}

const DEMO_BADGE =
  `<p class="banner">Demo mode. This is a <b>practice sign-in</b> on poe2filters.com, not pathofexile.com. ` +
  `No real Path of Exile account is used, and nothing changes in the game. It shows how cloud sync works ` +
  `until Grinding Gear Games approves the app.</p>`;

export async function handleDemo(req: Request, env: Env, deps: Deps): Promise<Response> {
  const url = new URL(req.url);
  const origin = publicOrigin(env, req);
  if (url.pathname === "/demo/authorize" && req.method === "GET") return authorizePage(url, origin);
  if (url.pathname === "/demo/authorize" && req.method === "POST") return authorizeSubmit(req, env, deps, origin);
  if (url.pathname === "/demo/account" && req.method === "GET") return accountPage(req, env, deps);
  return htmlPage("Not found", "<h1>Not found</h1>", 404);
}

function authorizePage(url: URL, origin: string, error = ""): Response {
  const q = url.searchParams;
  const keep = ["client_id", "state", "redirect_uri", "code_challenge", "code_challenge_method", "scope"];
  const hidden = keep.map((k) => `<input type="hidden" name="${k}" value="${esc(q.get(k) || "")}">`).join("");
  if (q.get("redirect_uri") !== `${origin}/oauth/callback` || q.get("code_challenge_method") !== "S256" || !q.get("state")) {
    return htmlPage("Invalid request", "<h1>Invalid request</h1><p>Start again from the dashboard or the app.</p>", 400);
  }
  return htmlPage(
    "Practice sign-in",
    `<h1>Practice sign-in</h1>${DEMO_BADGE}` +
      `<p><b>PoE2 Filters</b> would like to:</p>` +
      `<ul><li>see your account name</li><li>manage your item filters</li></ul>` +
      `<form method="post" action="/demo/authorize" class="beta-form">${hidden}` +
      `<label for="name">Practice account name</label>` +
      `<input id="name" name="name" value="DemoExile" required maxlength="30" pattern="[A-Za-z0-9_#-]{3,30}">` +
      `<button class="btn primary" type="submit" name="decision" value="allow">Allow</button>` +
      `<button class="btn" type="submit" name="decision" value="deny">Deny</button></form>` +
      (error ? `<p class="err">${esc(error)}</p>` : "") +
      `<p class="muted small">Use the same name again to come back to the same practice account.</p>`,
  );
}

async function authorizeSubmit(req: Request, env: Env, deps: Deps, origin: string): Promise<Response> {
  const f = await req.formData();
  const get = (k: string) => String(f.get(k) ?? "");
  const redirect = get("redirect_uri");
  if (redirect !== `${origin}/oauth/callback` || get("code_challenge_method") !== "S256" || !get("state")) {
    return htmlPage("Invalid request", "<h1>Invalid request</h1>", 400);
  }
  const back = new URL(redirect);
  back.searchParams.set("state", get("state"));
  if (get("decision") !== "allow") {
    back.searchParams.set("error", "access_denied");
    return Response.redirect(back.toString(), 302);
  }
  const name = get("name").trim();
  if (!NAME_RE.test(name)) {
    const u = new URL(`${origin}/demo/authorize`);
    for (const k of ["client_id", "state", "redirect_uri", "code_challenge", "code_challenge_method", "scope"]) u.searchParams.set(k, get(k));
    return authorizePage(u, origin, "Use 3 to 30 letters, digits, _, - or #.");
  }
  const code = randomToken(24);
  await env.DB.prepare(
    "INSERT INTO demo_codes (code_hash, challenge, redirect_uri, uuid, name, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(await hashToken(env, code), get("code_challenge"), redirect, await demoUuid(name), name, nowSec(deps))
    .run();
  back.searchParams.set("code", code);
  return Response.redirect(back.toString(), 302);
}

async function accountPage(req: Request, env: Env, deps: Deps): Promise<Response> {
  const auth = await authenticate(req, env, deps);
  if (!auth) {
    return htmlPage("Practice account", `<h1>Practice account</h1>${DEMO_BADGE}<p><a class="btn" href="/dashboard">Sign in first</a></p>`, 401);
  }
  const user = await env.DB.prepare("SELECT account_name FROM users WHERE account_uuid = ?").bind(auth.accountUuid)
    .first<{ account_name: string }>();
  const rows = await env.DB.prepare("SELECT * FROM demo_filters WHERE uuid = ? ORDER BY filter_name").bind(auth.accountUuid).all<FilterRow>();
  const list = rows.results.length
    ? `<ul class="selected">${rows.results
        .map((r) =>
          `<li><div><b>${esc(r.filter_name)}</b><br><span class="muted small">${esc(r.version || "")} · ` +
          `${Math.round(r.size / 1024)} KB · updated ${new Date(r.updated_at * 1000).toUTCString()}</span></div></li>`)
        .join("")}</ul>`
    : `<p class="muted">No filters yet. Pick some on the dashboard and Save; they appear here within a minute.</p>`;
  return htmlPage(
    "Practice account",
    `<h1>${esc(user?.account_name || "Practice account")}</h1>${DEMO_BADGE}` +
      `<p>These are the item filters on this practice account: what a player would find in game under ` +
      `<i>Options → Game → Item Filter</i>.</p>${list}` +
      `<p><a class="btn" href="/dashboard">Back to the dashboard</a></p>`,
  );
}

/** For /api/me: tell the dashboard it's a demo. */
export const demoInfo = (env: Env) => (demoOn(env) ? { demo: true } : {});
