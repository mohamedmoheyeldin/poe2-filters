import { ICON_HOST, itemIcons } from "../art/icons";
import { latestPrices, priceHistory, priceStatus } from "../prices/ninja";
import { staleAfter } from "../filter/prices";
import { handleAdmin } from "../admin/routes";
import { clientError } from "../ops/client-errors";
/** JSON API (spec §8). Auth: web cookie (+ CSRF for changes) or desktop bearer token. */
import { filterCap, getMeta, setMeta } from "../db/meta";
import { authenticate, checkCsrf, clearCookie, createSession, csrfToken, type Auth } from "../db/sessions";
import { hashToken, safeEqual } from "../crypto/tokens";
import { fillReleaseInfo, latestCatalog } from "../github/release";
import { tierMoves } from "../github/moved";
import { renameLegacyDefaults } from "../github/catalog";
import { changesSummary, ensureChanges } from "../github/changes";
import { deleteAccount, releaseCheck, sendAll } from "../sync/scheduler";
import { nowSec, type Deps, type Env } from "../types";
import { apiError, clientIp, json, publicOrigin } from "../util/http";
import { log } from "../util/log";
import { demoInfo } from "../demo/ggg";
import { baseOf, CUSTOM_PREFIX, entriesFor, MAX_CUSTOM_FILTERS } from "../sync/custom";
import { applyRecipe, recipeHash, recipeProblem, type Recipe } from "../filter/recipe";
import { isOriginalLook } from "../filter/template";
import { OWN_BASE_VERSION } from "../filter/own/rules";
import type { Catalog, CatalogEntry } from "../github/catalog";
import { browse, changes, charts, detail, doPublish, filterText, filterVersions, listedRecipe, mine, publisherPage, rate, removeOwn, report } from "../community/routes";
import { createPublisher, publisherAuth, rotateKey, selfRoute } from "../community/publishers";
import { block, decide, restore, settings, suggestionText } from "../community/updates";
import { poeSyncOn } from "../index";
import { classRules, mainName, mainRecipe } from "../filter/mains";
import { applyClassRule } from "../filter/presets";
import { NEVERSINK_LOOK, TEMPLATES, templateById } from "../filter/template";
import { CLASS_WEAPONS } from "../shared/lists";

const SYNC_NOW_GAP_S = 600;
const DEVICE_CODE_TTL_S = 60;
const NAME_RE = /^[\x20-\x7E]{1,64}$/; // printable ASCII, up to 64 chars

export async function handleApi(req: Request, env: Env, deps: Deps): Promise<Response> {
  const url = new URL(req.url);
  const route = `${req.method} ${url.pathname}`;

  if (!(await env.API_LIMITER.limit({ key: `ip:${clientIp(req)}` })).success) {
    return apiError(429, "rate_limited", "Too many requests", { "retry-after": "60" });
  }

  // Public routes
  if (route === "GET /api/health") return json({ ok: true, latest_sha: await getMeta(env, "latest_sha"), prices: await priceStatus(env, deps) });
  if (route === "GET /api/prices") {
    // Today's trade prices (stored hourly, prices/ninja.ts): the editor and the website sort currency with them.
    const p = await latestPrices(env);
    if (p) {
      // How old they are, so every page can say "updated X min ago" and warn when they're stale.
      p.age = Math.max(0, nowSec(deps) - p.at);
      p.stale = p.age > staleAfter(p);
    }
    // Prices change at most every few hours: browsers keep them for an hour.
    return p ? json(p, 200, { "cache-control": "public, max-age=3600" }) : apiError(404, "no_prices", "Prices aren't loaded yet");
  }
  if (route === "GET /api/prices/history") {
    // One price per item per day, up to 14 days, oldest first.
    const h = await priceHistory(env);
    return h && h.days.length ? json(h, 200, { "cache-control": "public, max-age=1800" }) : apiError(404, "no_history", "No price history yet");
  }
  if (route === "GET /api/catalog") return catalogRoute(env, deps);
  if (route === "POST /api/client-error") return clientError(req, env, deps);
  if (route === "GET /api/filter-changes") {
    // Public NeverSink info (no account data): also read by the desktop app.
    if (deps.waitUntil) deps.waitUntil(ensureChanges(env, await latestCatalog(env)).catch(() => {}));
    return json(await changesSummary(env), 200, { "cache-control": "public, max-age=300" });
  }
  if (route === "POST /api/device/exchange") return deviceExchange(req, env, deps);
  if (route === "GET /api/editor/base") return editorBase(url, env);
  if (route === "GET /api/editor/moved") return editorMoved(url, env);
  if (route === "GET /api/icons") {
    // Item art for the website only (hover cards, lists, editor): paths on GGG's CDN, hotlinked from
    // there. Display only; a .filter can't carry images. Item art (c) Grinding Gear Games.
    const icons = await itemIcons(env);
    return icons && Object.keys(icons).length ? json({ host: ICON_HOST, items: icons }, 200, { "cache-control": "public, max-age=3600" }) : apiError(404, "no_icons", "No item art yet");
  }
  // Community (public reads).
  if (route === "GET /api/filters") return browse(req, url, env, deps);
  if (route === "GET /api/charts") return charts(req, env, deps);
  if (route === "GET /api/changes") return changes(url, env, deps);
  // The desktop app: current versions of the site filters it installed, and a share link's filter.
  if (route === "GET /api/filters/versions") return filterVersions(url, env);
  if (route === "GET /api/recipe-filter") return recipeFilter(url, env);
  // The desktop app's "Match my character": a main filter for one look, strictness and class.
  if (route === "GET /api/main-filter") return mainFilter(url, env);
  if (route === "GET /api/main-looks") return json(mainLooks(), 200, { "cache-control": "public, max-age=3600" });
  const one = /^\/api\/filters\/([\w-]{1,80})(\/text)?$/.exec(url.pathname);
  if (one && req.method === "GET") {
    if (one[2]) return filterText(env, one[1], url.searchParams.get("version"), req, deps);
    return detail(req, env, deps, one[1], await communityAuth(req, env, deps));
  }
  const sugText = /^\/api\/filters\/(flt_[a-z0-9]{6,40})\/suggestions\/(sug_[a-z0-9]{10})\/text$/.exec(url.pathname);
  if (sugText && req.method === "GET") return suggestionText(env, sugText[1], sugText[2]);
  const pubPage = /^\/api\/publishers\/(pub_[a-z0-9]{10})$/.exec(url.pathname);
  if (pubPage && req.method === "GET") return publisherPage(env, pubPage[1]);

  // Community writes: a publisher key (or, while it's on, the parked sign-in). Rating and
  // reporting need neither; they come from this site's pages (Origin check).
  const community = await communityWrite(req, url, env, deps);
  if (community) return community;

  if (url.pathname.startsWith("/api/admin/")) return handleAdmin(req, url, env, deps);

  const auth = await authenticate(req, env, deps);
  if (!auth) return apiError(401, "unauthorized", "Not signed in");
  if (!(await env.API_LIMITER.limit({ key: `acct:${auth.accountUuid}` })).success) {
    return apiError(429, "rate_limited", "Too many requests", { "retry-after": "60" });
  }
  if (req.method !== "GET" && !(await checkCsrf(req, env, auth, publicOrigin(env, req)))) {
    return apiError(403, "csrf", "Missing or wrong CSRF token");
  }

  switch (route) {
    case "GET /api/me":
      return me(env, auth);
    case "GET /api/selections":
      return getSelections(env, auth);
    case "GET /api/account-filters":
      return accountFilters(env, auth);
    case "PUT /api/selections":
      return putSelections(req, env, deps, auth);
    case "PATCH /api/settings":
      return patchSettings(req, env, auth);
    case "POST /api/sync-now":
      return syncNow(env, deps, auth);
    case "POST /api/disconnect":
      return disconnect(env, auth);
    case "GET /api/custom-filters":
      return listCustom(env, auth);
  }
  const custom = /^\/api\/custom-filters\/([\w-]{1,40})$/.exec(url.pathname);
  if (custom && req.method === "PUT") return putCustom(req, env, deps, auth, custom[1]);
  if (custom && req.method === "DELETE") return deleteCustom(env, auth, custom[1]);
  return apiError(404, "not_found", "Not found");
}

/** No release stored yet (fresh deploy): fetch it now instead of waiting for the cron. */
const KICK_GAP_S = 120;

async function catalogRoute(env: Env, deps: Deps): Promise<Response> {
  const c = await latestCatalog(env);
  if (!c) {
    const last = Number((await getMeta(env, "release_kick_at")) || 0);
    if (deps.waitUntil && nowSec(deps) - last > KICK_GAP_S) {
      await setMeta(env, "release_kick_at", String(nowSec(deps)));
      deps.waitUntil(releaseCheck(env, deps).catch((e) => log("release_kick_failed", { error: String(e) })));
    }
    return json({ sha: null, filters: [] });
  }
  const rel = await env.DB.prepare("SELECT detected_at, committed_at, version, changelog_json FROM releases WHERE sha = ?")
    .bind(c.sha)
    .first<{ detected_at: number; committed_at: number | null; version: string | null; changelog_json: string | null }>();
  if (rel && rel.changelog_json === null && deps.waitUntil) {
    // Stored before release info existed: fill it in once (at most every 2 minutes on failure).
    const last = Number((await getMeta(env, "info_kick_at")) || 0);
    if (nowSec(deps) - last > KICK_GAP_S) {
      await setMeta(env, "info_kick_at", String(nowSec(deps)));
      deps.waitUntil(fillReleaseInfo(env, deps, c.sha).catch((e) => log("release_info_failed", { error: String(e) })));
    }
  }
  return json({
    sha: c.sha,
    release: {
      version: rel?.version ?? null,
      committed_at: rel?.committed_at ?? null, // when NeverSink published it
      stored_at: rel?.detected_at ?? null, // when this service picked it up
      checked_at: Number((await getMeta(env, "github_checked_at")) || 0) || null, // last look at the repo
      changes: rel?.changelog_json ? JSON.parse(rel.changelog_json) : [],
      source: `https://github.com/${env.NEVERSINK_REPO}`,
    },
    filters: c.entries.map((e) => ({ key: e.key, strictness: e.strictness, level: e.level, style: e.style, default_name: e.default_name })),
  });
}

async function me(env: Env, auth: Auth): Promise<Response> {
  const u = await env.DB.prepare(
    "SELECT account_name, status, signin_expires_at, auto_update, last_sync_at, last_sync_result FROM users WHERE account_uuid = ?",
  )
    .bind(auth.accountUuid)
    .first<Record<string, unknown>>();
  if (!u) return apiError(401, "unauthorized", "Not signed in");
  return json({
    ...u,
    auto_update: !!u.auto_update,
    filter_cap: await filterCap(env),
    session: auth.kind,
    ...demoInfo(env),
    ...(auth.kind === "web" ? { csrf: await csrfToken(env, auth.rawToken) } : {}),
  });
}

/** PoE2 filters on the account as of the last sync (no GGG call). `managed`: kept up to date by us. */
async function accountFilters(env: Env, auth: Auth): Promise<Response> {
  const rows = await env.DB.prepare(
    `SELECT a.id, a.filter_name, a.version, a.seen_at, s.uploaded_at, s.filter_key IS NOT NULL AS managed
     FROM account_filters a
     LEFT JOIN selections s ON s.account_uuid = a.account_uuid AND s.ggg_filter_id = a.id
     WHERE a.account_uuid = ? ORDER BY a.filter_name`,
  )
    .bind(auth.accountUuid)
    .all<{ id: string; filter_name: string; version: string | null; seen_at: number; uploaded_at: number | null; managed: number }>();
  return json({
    seen_at: rows.results.reduce((m, r) => Math.max(m, r.seen_at), 0) || null,
    filters: rows.results.map((r) => ({
      id: r.id,
      name: r.filter_name,
      version: r.version,
      managed: !!r.managed,
      updated_at: r.managed ? r.uploaded_at : null, // when we last uploaded it
    })),
  });
}

async function getSelections(env: Env, auth: Auth): Promise<Response> {
  const c = await latestCatalog(env);
  if (c) await renameLegacyDefaults(env.DB, auth.accountUuid, c);
  const all = c ? await entriesFor(env, c, auth.accountUuid) : new Map<string, CatalogEntry>();
  const blobs = new Map([...all.values()].map((e) => [e.key, e.blob]));
  const rows = await env.DB.prepare(
    "SELECT filter_key, display_name, ggg_filter_id, uploaded_sha, uploaded_at, uploaded_version, last_error FROM selections WHERE account_uuid = ? ORDER BY filter_key",
  )
    .bind(auth.accountUuid)
    .all<{ filter_key: string; display_name: string; ggg_filter_id: string | null; uploaded_sha: string | null; uploaded_at: number | null; uploaded_version: string | null; last_error: string | null }>();
  return json({
    sha: c?.sha ?? null,
    selections: rows.results.map((r) => {
      const current = !!r.ggg_filter_id && r.uploaded_sha != null && r.uploaded_sha === blobs.get(r.filter_key);
      const status = r.last_error && !r.last_error.startsWith("Warning:") ? "error" : current ? "up_to_date" : "pending";
      return {
        filter_key: r.filter_key,
        display_name: r.display_name,
        status,
        uploaded_at: r.uploaded_at,
        version: r.uploaded_version,
        message: r.last_error,
      };
    }),
  });
}

async function putSelections(req: Request, env: Env, _deps: Deps, auth: Auth): Promise<Response> {
  let body: { selections?: { filter_key?: unknown; display_name?: unknown }[] };
  try {
    body = await req.json();
  } catch {
    return apiError(400, "bad_json", "Body must be JSON");
  }
  const list = Array.isArray(body.selections) ? body.selections : null;
  if (!list) return apiError(400, "bad_request", "selections must be a list");
  const c = await latestCatalog(env);
  if (!c) return apiError(409, "no_catalog", "The filter list isn't available yet. Try again shortly.");
  const entries = await entriesFor(env, c, auth.accountUuid);
  const cap = await filterCap(env);
  if (list.length > cap) return apiError(400, "cap", `You can pick at most ${cap} filters.`);

  const wanted = new Map<string, string>();
  const names = new Set<string>();
  for (const s of list) {
    const key = typeof s.filter_key === "string" ? s.filter_key : "";
    const entry = entries.get(key);
    if (!entry) return apiError(400, "unknown_filter", "Unknown filter");
    const name = typeof s.display_name === "string" && s.display_name.trim() ? s.display_name.trim() : entry.default_name;
    if (!NAME_RE.test(name)) return apiError(400, "bad_name", "Names must be 1-64 printable characters");
    if (names.has(name)) return apiError(400, "duplicate_name", "Each filter needs its own name");
    if (wanted.has(key)) return apiError(400, "duplicate_filter", "A filter is listed twice");
    names.add(name);
    wanted.set(key, name);
  }

  const existing = await env.DB.prepare("SELECT filter_key, display_name FROM selections WHERE account_uuid = ?")
    .bind(auth.accountUuid)
    .all<{ filter_key: string; display_name: string }>();
  const stmts: D1PreparedStatement[] = [];
  const before = new Map(existing.results.map((r) => [r.filter_key, r.display_name]));
  for (const key of before.keys()) {
    // Unselected: forget it here. The filter stays on the PoE account (GGG has no delete).
    if (!wanted.has(key)) stmts.push(env.DB.prepare("DELETE FROM selections WHERE account_uuid = ? AND filter_key = ?").bind(auth.accountUuid, key));
  }
  for (const [key, name] of wanted) {
    if (!before.has(key)) {
      stmts.push(
        env.DB.prepare("INSERT INTO selections (account_uuid, filter_key, display_name) VALUES (?, ?, ?)").bind(auth.accountUuid, key, name),
      );
    } else if (before.get(key) !== name) {
      // Renamed: clear the upload marker so the next sync sends the new name.
      stmts.push(
        env.DB.prepare("UPDATE selections SET display_name = ?, uploaded_sha = NULL WHERE account_uuid = ? AND filter_key = ?").bind(
          name,
          auth.accountUuid,
          key,
        ),
      );
    }
  }
  const changed = stmts.length > 0;
  if (changed) await env.DB.batch(stmts);

  const user = await env.DB.prepare("SELECT auto_update, status FROM users WHERE account_uuid = ?")
    .bind(auth.accountUuid)
    .first<{ auto_update: number; status: string }>();
  const hasWork = [...wanted.keys()].some((k) => !before.has(k) || before.get(k) !== wanted.get(k));
  if (changed && hasWork && user?.auto_update && user.status !== "needs_reconnect") {
    await sendAll(env, [auth.accountUuid], "selection");
  }
  log("selections_saved", { account: auth.accountUuid, count: wanted.size });
  return getSelections(env, auth);
}

async function patchSettings(req: Request, env: Env, auth: Auth): Promise<Response> {
  let body: { auto_update?: unknown };
  try {
    body = await req.json();
  } catch {
    return apiError(400, "bad_json", "Body must be JSON");
  }
  if (typeof body.auto_update !== "boolean") return apiError(400, "bad_request", "auto_update must be true or false");
  await env.DB.prepare("UPDATE users SET auto_update = ? WHERE account_uuid = ?").bind(body.auto_update ? 1 : 0, auth.accountUuid).run();
  // Turned back on: catch up on anything that changed while it was off.
  if (body.auto_update) await sendAll(env, [auth.accountUuid], "settings");
  return me(env, auth);
}

async function syncNow(env: Env, deps: Deps, auth: Auth): Promise<Response> {
  const now = nowSec(deps);
  const u = await env.DB.prepare("SELECT status, sync_requested_at FROM users WHERE account_uuid = ?")
    .bind(auth.accountUuid)
    .first<{ status: string; sync_requested_at: number | null }>();
  if (!u) return apiError(401, "unauthorized", "Not signed in");
  if (u.status === "needs_reconnect") return apiError(409, "needs_reconnect", "Your sign-in expired. Reconnect first.");
  const wait = (u.sync_requested_at ?? 0) + SYNC_NOW_GAP_S - now;
  if (wait > 0) {
    return apiError(429, "too_soon", `You can sync again in ${Math.ceil(wait / 60)} minute(s).`, { "retry-after": String(wait) });
  }
  await env.DB.prepare("UPDATE users SET sync_requested_at = ? WHERE account_uuid = ?").bind(now, auth.accountUuid).run();
  await sendAll(env, [auth.accountUuid], "sync_now");
  return json({ queued: true });
}

async function disconnect(env: Env, auth: Auth): Promise<Response> {
  await deleteAccount(env, auth.accountUuid);
  log("disconnected", { account: auth.accountUuid });
  return json({ disconnected: true }, 200, auth.kind === "web" ? { "set-cookie": clearCookie() } : {});
}

async function deviceExchange(req: Request, env: Env, deps: Deps): Promise<Response> {
  let body: { code?: unknown; nonce?: unknown; label?: unknown };
  try {
    body = await req.json();
  } catch {
    return apiError(400, "bad_json", "Body must be JSON");
  }
  if (typeof body.code !== "string" || typeof body.nonce !== "string" || body.code.length > 200) {
    return apiError(400, "bad_request", "code and nonce are required");
  }
  // Single use: delete as we read.
  const row = await env.DB.prepare("DELETE FROM device_codes WHERE code_hash = ? RETURNING account_uuid, nonce, created_at")
    .bind(await hashToken(env, body.code))
    .first<{ account_uuid: string; nonce: string; created_at: number }>();
  if (!row || nowSec(deps) - row.created_at > DEVICE_CODE_TTL_S || !safeEqual(row.nonce, body.nonce)) {
    return apiError(400, "invalid_code", "This code is invalid or expired. Connect again.");
  }
  const label = typeof body.label === "string" ? body.label.replace(/[^\x20-\x7E]/g, "").slice(0, 64) : null;
  const token = await createSession(env, deps, row.account_uuid, "desktop", label);
  return json({ device_token: token });
}

/** A NeverSink filter file for the editor (public NeverSink data, served from our copy). */
async function editorBase(url: URL, env: Env): Promise<Response> {
  const c = await latestCatalog(env);
  if (!c) return apiError(409, "no_catalog", "The filter list isn't available yet. Try again shortly.");
  const level = Number(url.searchParams.get("level"));
  const style = (url.searchParams.get("style") || "NORMAL").toUpperCase();
  const entry = c.entries.find((e) => e.level === level && e.style === style);
  if (!entry) return apiError(404, "unknown_filter", "Unknown filter");
  const obj = await env.FILTERS.get(entry.r2_key);
  if (!obj) return apiError(503, "unavailable", "The filter isn't stored yet. Try again shortly.");
  return new Response(obj.body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300",
      "x-filter-sha": c.sha,
      "x-filter-key": entry.key,
    },
  });
}

/**
 * GET /api/recipe-filter?f=<share code>: the finished .filter for an editor share link or code
 * (the same build as the editor: the player's changes on top of NeverSink's newest file).
 * The desktop app installs and keeps it updated; x-filter-rev changes when NeverSink's file does.
 */
async function recipeFilter(url: URL, env: Env): Promise<Response> {
  const code = (url.searchParams.get("f") ?? "").trim();
  if (!code || code.length > 60_000 || !/^[\w-]+$/.test(code)) return apiError(400, "bad_code", "That isn't a share link or code from the editor");
  let doc: { name?: unknown; recipe?: unknown };
  try {
    doc = await decodeShareCode(code);
  } catch {
    return apiError(400, "bad_code", "That isn't a share link or code from the editor");
  }
  const problem = recipeProblem(doc.recipe);
  if (problem) return apiError(400, "bad_recipe", problem);
  const recipe = doc.recipe as Recipe;
  const name = typeof doc.name === "string" && NAME_RE.test(doc.name.trim()) ? doc.name.trim() : "My filter";
  return recipeResponse(env, recipe, name);
}

/** The looks the desktop app offers for "Match my character" (id and name, in the site's order). */
function mainLooks(): { looks: { id: string; name: string; description: string; swatch: string[] }[]; classes: string[] } {
  // The description and swatch let the desktop app show each look as a card to pick from.
  return { looks: TEMPLATES.map((t) => ({ id: t.id, name: t.name, description: t.description, swatch: t.swatch })), classes: Object.keys(CLASS_WEAPONS) };
}

/**
 * GET /api/main-filter: the finished .filter for "Match my character" in the desktop app, at the
 * strictness the character needs now. The filter is one of:
 *   look=<id>&cls=<class>&style=<NeverSink style>  a main filter (any poe2filters.com look, or "neversink")
 *   filter=<id or slug>                              any listed filter with a recipe (players', starters, NeverSink's)
 *   f=<share code>                                   the player's own filter from the editor
 * and level=<0-6> is the strictness. Listed and share-code filters keep their own rules and only
 * change strictness; a class is applied to main filters only. Unknown choices are refused, not
 * guessed; an uploaded file with no recipe answers 409 "fixed" (it has one strictness only).
 */
async function mainFilter(url: URL, env: Env): Promise<Response> {
  const q = url.searchParams;
  const level = Number(q.get("level"));
  if (!Number.isInteger(level) || level < 0 || level > 6) return apiError(400, "bad_level", "Strictness must be 0 to 6");
  // LootSync with class Auto: the class the app saw in the game goes on top of the filter's own
  // rules, replacing any class rules it already had. Without "cls" the filter stays as it is.
  // "all" and "auto" are the site's words for no fixed class: the same as leaving it out.
  const asked = q.get("cls") ?? "";
  const forClass = asked === "all" || asked === "auto" ? "" : asked;
  if (forClass && !CLASS_WEAPONS[forClass]) return apiError(400, "bad_class", "Unknown class");
  const at = (r: Recipe): Recipe => {
    const x: Recipe = { ...structuredClone(r), base: { ...r.base, level } };
    // NeverSink's own filter is never changed.
    if (forClass && x.look?.id !== NEVERSINK_LOOK) {
      classRules(x, forClass);
      applyClassRule(x, forClass);
    }
    return x;
  };
  const id = q.get("filter");
  if (id) {
    if (!/^[\w-]{1,80}$/.test(id)) return apiError(400, "bad_filter", "Unknown filter");
    const found = await listedRecipe(env, id);
    if (!found) return apiError(404, "not_found", "Filter not found");
    if (found === "fixed") return apiError(409, "fixed", "This filter was uploaded as a file, so it has one strictness only");
    const problem = recipeProblem(found.recipe);
    if (problem) return apiError(400, "bad_recipe", problem);
    return recipeResponse(env, at(found.recipe), found.name);
  }
  const code = q.get("f");
  if (code) {
    if (code.length > 60_000 || !/^[\w-]+$/.test(code)) return apiError(400, "bad_code", "That isn't a share link or code from the editor");
    let doc: { name?: unknown; recipe?: unknown };
    try {
      doc = await decodeShareCode(code);
    } catch {
      return apiError(400, "bad_code", "That isn't a share link or code from the editor");
    }
    const problem = recipeProblem(doc.recipe);
    if (problem) return apiError(400, "bad_recipe", problem);
    const name = typeof doc.name === "string" && NAME_RE.test(doc.name.trim()) ? doc.name.trim() : "My filter";
    return recipeResponse(env, at(doc.recipe as Recipe), name);
  }
  const look = q.get("look") ?? "";
  const cls = q.get("cls") ?? "";
  const style = (q.get("style") ?? "").toUpperCase();
  if (look !== NEVERSINK_LOOK && !TEMPLATES.some((t) => t.id === look)) return apiError(400, "bad_look", "Unknown look");
  if (style && !/^[A-Z0-9-]{1,30}$/.test(style)) return apiError(400, "bad_style", "Unknown style");
  const choice = { look, level, cls, style };
  return recipeResponse(env, mainRecipe(choice), look === NEVERSINK_LOOK ? mainName(choice) : mainName({ ...choice, look: templateById(look)!.id }));
}

/** Build a recipe on the newest base and answer with the .filter (shared by share codes and main filters). */
async function recipeResponse(env: Env, recipe: Recipe, name: string): Promise<Response> {
  if (isOriginalLook(recipe.look)) {
    // A poe2filters.com look is built on the site's own rules: no NeverSink file involved.
    return new Response(applyRecipe("", recipe, name).text, {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "public, max-age=300",
        "x-filter-name": encodeURIComponent(name),
        "x-filter-rev": `own-${OWN_BASE_VERSION}:${await recipeHash(recipe)}`,
      },
    });
  }
  const c = await latestCatalog(env);
  if (!c) return apiError(409, "no_catalog", "The filter list isn't available yet. Try again shortly.");
  const entry = c.entries.find((e) => e.level === recipe.base.level && e.style === String(recipe.base.style).toUpperCase());
  if (!entry) return apiError(404, "unknown_filter", "This filter's NeverSink base no longer exists");
  const obj = await env.FILTERS.get(entry.r2_key);
  if (!obj) return apiError(503, "unavailable", "The filter isn't stored yet. Try again shortly.");
  const text = applyRecipe(await obj.text(), recipe, name).text;
  return new Response(text, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300",
      "x-filter-name": encodeURIComponent(name),
      "x-filter-rev": `${c.sha}:${await recipeHash(recipe)}`,
    },
  });
}

/** The editor's share code: base64url of the deflate-raw JSON { name, recipe } (editor/state.ts encodeRecipe). */
async function decodeShareCode(code: string): Promise<{ name?: unknown; recipe?: unknown }> {
  const b = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(b, (ch) => ch.charCodeAt(0));
  const out = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const buf = await new Response(out).arrayBuffer();
  if (buf.byteLength > 400_000) throw new Error("too big");
  return JSON.parse(new TextDecoder().decode(buf));
}

/** Tier moves in the newest NeverSink release of one filter, against the release before it (cached in R2). */
async function editorMoved(url: URL, env: Env): Promise<Response> {
  const c = await latestCatalog(env);
  if (!c) return apiError(409, "no_catalog", "The filter list isn't available yet. Try again shortly.");
  const level = Number(url.searchParams.get("level"));
  const style = (url.searchParams.get("style") || "NORMAL").toUpperCase();
  const entry = c.entries.find((e) => e.level === level && e.style === style);
  if (!entry) return apiError(404, "unknown_filter", "Unknown filter");
  const headers = { "content-type": "application/json", "cache-control": "public, max-age=600" };
  const cacheKey = `filters/${c.sha}/${entry.key}.moved.json`;
  const cached = await env.FILTERS.get(cacheKey);
  if (cached) return new Response(cached.body, { headers });
  const prev = await env.DB.prepare("SELECT sha, version, catalog_json FROM releases WHERE sha != ? ORDER BY detected_at DESC LIMIT 1")
    .bind(c.sha)
    .first<{ sha: string; version: string | null; catalog_json: string }>();
  const old = prev ? (JSON.parse(prev.catalog_json) as Catalog).entries.find((e) => e.key === entry.key) : undefined;
  const [a, b] = await Promise.all([old ? env.FILTERS.get(old.r2_key) : null, env.FILTERS.get(entry.r2_key)]);
  if (!b) return apiError(503, "unavailable", "The filter isn't stored yet. Try again shortly.");
  const body = JSON.stringify(
    a ? { from: prev!.version, moves: tierMoves(await a.text(), await b.text()) } : { from: null, moves: [] },
  );
  if (a) await env.FILTERS.put(cacheKey, body, { httpMetadata: { contentType: "application/json" } });
  return new Response(body, { headers });
}

async function listCustom(env: Env, auth: Auth): Promise<Response> {
  const rows = await env.DB.prepare(
    `SELECT c.id, c.name, c.recipe_json, c.updated_at, s.filter_key IS NOT NULL AS synced
     FROM custom_filters c LEFT JOIN selections s ON s.account_uuid = c.account_uuid AND s.filter_key = 'custom:' || c.id
     WHERE c.account_uuid = ? ORDER BY c.updated_at DESC`,
  )
    .bind(auth.accountUuid)
    .all<{ id: string; name: string; recipe_json: string; updated_at: number; synced: number }>();
  return json({
    max: MAX_CUSTOM_FILTERS,
    filters: rows.results.map((r) => ({ id: r.id, name: r.name, recipe: JSON.parse(r.recipe_json), updated_at: r.updated_at, synced: !!r.synced })),
  });
}

async function putCustom(req: Request, env: Env, deps: Deps, auth: Auth, id: string): Promise<Response> {
  let body: { name?: unknown; recipe?: unknown; sync?: unknown };
  try {
    body = await req.json();
  } catch {
    return apiError(400, "bad_json", "Body must be JSON");
  }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!NAME_RE.test(name)) return apiError(400, "bad_name", "Names must be 1-64 printable characters");
  const problem = recipeProblem(body.recipe);
  if (problem) return apiError(400, "bad_recipe", problem);
  const recipe = body.recipe as Recipe;
  const c = await latestCatalog(env);
  if (!c) return apiError(409, "no_catalog", "The filter list isn't available yet. Try again shortly.");
  if (!baseOf(c, recipe)) return apiError(400, "unknown_filter", "That NeverSink filter doesn't exist");

  const uuid = auth.accountUuid;
  const before = await env.DB.prepare("SELECT name, recipe_hash FROM custom_filters WHERE account_uuid = ? AND id = ?")
    .bind(uuid, id)
    .first<{ name: string; recipe_hash: string }>();
  if (!before) {
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM custom_filters WHERE account_uuid = ?").bind(uuid).first<{ n: number }>();
    if ((n?.n ?? 0) >= MAX_CUSTOM_FILTERS) return apiError(400, "cap", `You can keep up to ${MAX_CUSTOM_FILTERS} custom filters. Delete one first.`);
  }
  const clash = await env.DB.prepare("SELECT 1 FROM selections WHERE account_uuid = ? AND display_name = ? AND filter_key != ?")
    .bind(uuid, name, CUSTOM_PREFIX + id)
    .first();
  if (clash) return apiError(400, "duplicate_name", "One of your other filters already has this name");

  const hash = await recipeHash(recipe);
  const now = nowSec(deps);
  const key = CUSTOM_PREFIX + id;
  const stmts: D1PreparedStatement[] = [
    env.DB.prepare(
      `INSERT INTO custom_filters (account_uuid, id, name, recipe_json, recipe_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(account_uuid, id) DO UPDATE SET name = excluded.name, recipe_json = excluded.recipe_json,
         recipe_hash = excluded.recipe_hash, updated_at = excluded.updated_at`,
    ).bind(uuid, id, name, JSON.stringify(recipe), hash, now, now),
    env.DB.prepare("UPDATE selections SET display_name = ? WHERE account_uuid = ? AND filter_key = ?").bind(name, uuid, key),
  ];
  const selected = await env.DB.prepare("SELECT 1 FROM selections WHERE account_uuid = ? AND filter_key = ?").bind(uuid, key).first();
  let wantSync = !!selected;
  if (body.sync === true && !selected) {
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM selections WHERE account_uuid = ?").bind(uuid).first<{ n: number }>();
    const cap = await filterCap(env);
    if ((n?.n ?? 0) >= cap) return apiError(400, "cap", `Your account can hold ${cap} filters from PoE2 Filters. Unselect one on the dashboard first.`);
    stmts.push(env.DB.prepare("INSERT INTO selections (account_uuid, filter_key, display_name) VALUES (?, ?, ?)").bind(uuid, key, name));
    wantSync = true;
  } else if (body.sync === false && selected) {
    stmts.push(env.DB.prepare("DELETE FROM selections WHERE account_uuid = ? AND filter_key = ?").bind(uuid, key));
    wantSync = false;
  }
  await env.DB.batch(stmts);

  const changed = !before || before.recipe_hash !== hash || before.name !== name || (wantSync && !selected);
  if (wantSync && changed) {
    const user = await env.DB.prepare("SELECT auto_update, status FROM users WHERE account_uuid = ?").bind(uuid).first<{ auto_update: number; status: string }>();
    if (user?.auto_update && user.status !== "needs_reconnect") await sendAll(env, [uuid], "selection");
  }
  log("custom_saved", { account: uuid, synced: wantSync });
  return listCustom(env, auth);
}

async function deleteCustom(env: Env, auth: Auth, id: string): Promise<Response> {
  // Forget it here; a copy already on the PoE account stays there (GGG has no delete).
  await env.DB.batch([
    env.DB.prepare("DELETE FROM custom_filters WHERE account_uuid = ? AND id = ?").bind(auth.accountUuid, id),
    env.DB.prepare("DELETE FROM selections WHERE account_uuid = ? AND filter_key = ?").bind(auth.accountUuid, CUSTOM_PREFIX + id),
  ]);
  return listCustom(env, auth);
}

/** Who's acting on the community: the publisher key first, else the parked sign-in when it's on. */
async function communityAuth(req: Request, env: Env, deps: Deps): Promise<Auth | null> {
  return (await publisherAuth(req, env, deps)) ?? (poeSyncOn(env) ? await authenticate(req, env, deps) : null);
}

/** Publisher and community routes; null when the path is something else. */
async function communityWrite(req: Request, url: URL, env: Env, deps: Deps): Promise<Response | null> {
  const route = `${req.method} ${url.pathname}`;
  const act = /^\/api\/filters\/(flt_[a-z0-9]{6,40})(\/rate|\/report|\/settings|\/restore|\/blocks|\/suggestions\/sug_[a-z0-9]{10})?$/.exec(url.pathname);
  const mineRoute = url.pathname === "/api/publish" || url.pathname === "/api/my-filters" || url.pathname.startsWith("/api/publishers/me");
  if (!(route === "POST /api/publishers" || mineRoute || (act && req.method !== "GET"))) return null;

  // Browsers send Origin on every cross-site POST/DELETE: only this site's pages (and the
  // desktop app, which sends a key and no browser Origin) may change things.
  const origin = req.headers.get("origin");
  if (origin && origin.replace(/\/$/, "") !== publicOrigin(env, req) && !origin.startsWith("tauri:") && origin !== "http://tauri.localhost") {
    return apiError(403, "origin", "Changes must come from poe2filters.com");
  }
  if (route === "POST /api/publishers") return createPublisher(req, env, deps);

  const auth = await communityAuth(req, env, deps);
  if (auth && auth.kind === "web" && req.method !== "GET" && !(await checkCsrf(req, env, auth, publicOrigin(env, req)))) return apiError(403, "csrf", "Missing or wrong CSRF token");
  if (!(await env.API_LIMITER.limit({ key: auth ? `acct:${auth.accountUuid}` : `ip:${clientIp(req)}` })).success) {
    return apiError(429, "rate_limited", "Too many requests", { "retry-after": "60" });
  }
  if (act && act[2] === "/rate" && req.method === "POST") return rate(req, env, deps, auth, act[1]);
  if (act && act[2] === "/report" && req.method === "POST") return report(req, env, deps, auth, act[1]);
  if (!auth) return apiError(401, "unauthorized", "This needs your publisher key. Make a publisher profile on the Publish page, or import your key.");
  if (act && !act[2] && req.method === "DELETE") return removeOwn(env, deps, auth, act[1]);
  if (act && act[2] === "/settings" && req.method === "PATCH") return settings(req, env, deps, auth, act[1]);
  if (act && act[2] === "/restore" && req.method === "POST") return restore(req, env, deps, auth, act[1]);
  if (act && act[2] === "/blocks" && req.method === "POST") return block(req, env, deps, auth, act[1]);
  if (act && act[2]?.startsWith("/suggestions/") && req.method === "POST") return decide(req, env, deps, auth, act[1], act[2].slice(13));
  if (route === "POST /api/publish") return doPublish(req, env, deps, auth);
  if (route === "GET /api/my-filters") return mine(env, auth);
  if (route === "POST /api/publishers/me/rotate") return rotateKey(env, auth);
  if (url.pathname === "/api/publishers/me") return selfRoute(req, env, deps, auth);
  return apiError(404, "not_found", "Not found");
}
