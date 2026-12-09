/**
 * Community API. Public: browse, filter pages, filter text, charts, changes feed, downloads,
 * publisher pages, rating and reporting (no account needed: one rating per person).
 * Publisher key (or the parked sign-in): publish, remove your own, list your own.
 * Lists and charts are cached at the edge for a minute; charts are computed by the cron.
 */
import type { Recipe } from "../filter/recipe";
import type { Auth } from "../db/sessions";
import { CLASS_NAMES, PURPOSES, STRICTNESS } from "../shared/lists";
import { nowSec, type Deps, type Env } from "../types";
import { apiError, clientIp, json } from "../util/http";
import { publish, type PublishInput } from "./publish";
import { getPublisher, raterOf, turnstileOk } from "./publishers";
import { addChange, changesSince, filterKey } from "./store";
import { communityPart } from "./updates";
import { cardFacets, facetWhere } from "./facets";
import { featuredIds } from "./listed";

/** Filter rows with their author's name and, for publishers, tag and avatar. */
export const FILTER_SELECT = "f.*, u.account_name AS author, p.tag AS author_tag, p.avatar AS author_avatar, p.verified AS author_verified";
export const FILTER_FROM = "FROM filters f JOIN users u ON u.account_uuid = f.owner_uuid LEFT JOIN publishers p ON p.id = f.owner_uuid";

const PAGE = 24;
const SORTS: Record<string, string> = {
  top: "score DESC, downloads DESC",
  new: "created_at DESC",
  updated: "updated_at DESC",
  downloads: "downloads DESC",
  rating: "(rating_sum * 1.0 + 3.5 * 5) / (rating_count + 5) DESC, rating_count DESC",
  trending: "downloads_week DESC, score DESC",
};

type Row = Record<string, string | number | null>;
const unlist = (s: unknown) => String(s ?? "").split(",").filter(Boolean);

export function card(r: Row) {
  return {
    id: r.id,
    slug: r.slug,
    kind: r.kind,
    /** community: published by a player · neversink: NeverSink's own filter · poe2filters: a starter made by this site. */
    source: r.source ?? "community",
    name: r.name,
    description: r.description,
    author: r.author,
    authorTag: r.author_tag ?? null,
    authorAvatar: r.author_avatar ?? null,
    authorId: String(r.owner_uuid ?? "").startsWith("pub_") ? r.owner_uuid : null,
    authorVerified: !!r.author_verified,
    purpose: unlist(r.purpose),
    classes: unlist(r.classes),
    ascendancies: unlist(r.ascendancies),
    buildTags: unlist(r.build_tags),
    strictness: r.strictness,
    gameVersion: r.game_version,
    baseKey: r.base_key,
    version: r.version,
    status: r.status,
    updatePolicy: r.update_policy ?? "owner",
    downloads: r.downloads,
    rating: Number(r.rating_count) ? Math.round((Number(r.rating_sum) / Number(r.rating_count)) * 10) / 10 : null,
    ratingCount: r.rating_count,
    diffSummary: JSON.parse(String(r.diff_json ?? "[]")),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    ...cardFacets(r),
  };
}

async function edgeCached(req: Request, deps: Deps, make: () => Promise<Response>): Promise<Response> {
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  // The copy for the public data bucket (publicdata.ts) is always made fresh.
  if (!cache || req.method !== "GET" || req.headers.has("x-mirror")) return make();
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await make();
  if (res.ok) {
    const copy = new Response(res.clone().body, res);
    copy.headers.set("cache-control", "public, max-age=60");
    deps.waitUntil?.(cache.put(req, copy));
  }
  return res;
}

export async function browse(req: Request, url: URL, env: Env, deps: Deps): Promise<Response> {
  return edgeCached(req, deps, async () => {
    const p = url.searchParams;
    const where = ["f.status = 'live'"];
    const args: unknown[] = [];
    const k = p.get("kind");
    const kind = k === "skin" || k === "module" ? k : k === "all" ? null : "filter";
    if (kind) { where.push("f.kind = ?"); args.push(kind); }
    const cls = p.get("class");
    if (cls === "Any") where.push("f.classes LIKE '%,Any,%'");
    else if (cls && CLASS_NAMES.includes(cls)) { where.push("(f.classes LIKE ? OR f.classes LIKE '%,Any,%')"); args.push(`%,${cls},%`); }
    const asc = p.get("ascendancy");
    if (asc) { where.push("f.ascendancies LIKE ?"); args.push(`%,${asc.replace(/[%_,]/g, "")},%`); }
    const purpose = p.get("purpose");
    if (purpose && purpose in PURPOSES) { where.push("f.purpose LIKE ?"); args.push(`%,${purpose},%`); }
    const strict = p.get("strictness");
    if (strict && (STRICTNESS as readonly string[]).includes(strict)) { where.push("f.strictness = ?"); args.push(strict); }
    // Look, mood, loudness, sound pack, economy, price rules, popularity (facets.ts).
    facetWhere(p, where, args, nowSec(deps));
    const source = p.get("source");
    if (source === "neversink" || source === "poe2filters" || source === "community") { where.push("f.source = ?"); args.push(source); }
    const author = p.get("author");
    if (author) { where.push("u.account_name = ?"); args.push(author.slice(0, 64)); }
    const publisher = p.get("publisher");
    if (publisher && /^pub_[a-z0-9]{10}$/.test(publisher)) { where.push("f.owner_uuid = ?"); args.push(publisher); }
    const q = (p.get("q") ?? "").trim().slice(0, 60).replace(/[%_]/g, "");
    if (q) {
      // Name, description, author, build tags, or an item the filter's changes mention.
      where.push("(f.name LIKE ? OR f.description LIKE ? OR u.account_name LIKE ? OR f.build_tags LIKE ? OR f.diff_json LIKE ?)");
      args.push(...Array(5).fill(`%${q}%`));
    }
    // NeverSink publishes each strictness in ~9 color styles. Unless someone asks for his filters,
    // a style, or searches, list only his Normal style so the variants don't flood the page.
    const style = p.get("style");
    if (style && /^[A-Z]{3,20}$/.test(style)) { where.push("f.base_key LIKE ?"); args.push(`%|${style}`); }
    else if (source !== "neversink" && !q) where.push("(f.source != 'neversink' OR f.base_key LIKE '%|NORMAL')");
    // The count of everything that matches, so the page can say "Page 2 of 9".
    const countArgs = [...args];
    const sortKey = p.get("sort") ?? "top";
    let sort = SORTS[sortKey] ?? SORTS.top;
    // The default order leads with the site's own filters, then players', then NeverSink's.
    // Among equals (new filters have no ratings yet), filters for every class come before class ones.
    // With nothing picked at all, a short list of picks for new players leads (listed.ts featuredIds).
    const plain = [...p.keys()].every((k) => k === "kind" || k === "sort" || k === "page");
    if (sortKey === "top" && plain) {
      sort = `COALESCE((SELECT CAST(j.key AS INTEGER) FROM json_each(?) j WHERE j.value = f.id), 9999), ` +
        `CASE f.source WHEN 'poe2filters' THEN 0 WHEN 'community' THEN 1 ELSE 2 END, ${sort}, CASE WHEN f.classes LIKE '%,Any,%' THEN 0 ELSE 1 END, f.name`;
      args.push(JSON.stringify(featuredIds()));
    }
    else if (sortKey === "top" && !source) sort = `CASE f.source WHEN 'poe2filters' THEN 0 WHEN 'community' THEN 1 ELSE 2 END, ${sort}, CASE WHEN f.classes LIKE '%,Any,%' THEN 0 ELSE 1 END, f.name`;
    else sort = `${sort}, f.name`;
    const page = Math.max(0, Math.min(100, Number(p.get("page")) || 0));
    const [rows, count] = await Promise.all([
      env.DB.prepare(
        `SELECT ${FILTER_SELECT} ${FILTER_FROM}
         WHERE ${where.join(" AND ")} ORDER BY ${sort} LIMIT ${PAGE + 1} OFFSET ${page * PAGE}`,
      ).bind(...args).all<Row>(),
      env.DB.prepare(`SELECT COUNT(*) AS n ${FILTER_FROM} WHERE ${where.join(" AND ")}`).bind(...countArgs).first<{ n: number }>(),
    ]);
    const items = rows.results.slice(0, PAGE).map(card);
    const total = Math.max(count?.n ?? 0, page * PAGE + items.length);
    return json({ items, page, more: rows.results.length > PAGE, total, pages: Math.max(1, Math.ceil(total / PAGE)) });
  });
}

/** NeverSink's own filters have no recipe: opening one in the editor starts from that base. */
function neverSinkRecipe(baseKey: string) {
  const m = /^(\d+)-[A-Z0-9-]+\|(\w+)$/.exec(baseKey);
  return m ? { v: 1, base: { level: Number(m[1]), style: m[2] } } : null;
}

/**
 * A listed filter as a recipe the site can rebuild at another strictness ("Match my character"):
 * a player's editor filter, a site starter, or NeverSink's own. Null when it doesn't exist; "fixed"
 * when it's an uploaded file with no recipe (one strictness only).
 */
export async function listedRecipe(env: Env, idOrSlug: string): Promise<{ recipe: Recipe; name: string } | "fixed" | null> {
  const r = await findFilter(env, idOrSlug);
  if (!r) return null;
  const name = String(r.name);
  if (r.recipe_json) return { recipe: JSON.parse(String(r.recipe_json)) as Recipe, name };
  const ns = r.source === "neversink" ? neverSinkRecipe(String(r.base_key)) : null;
  return ns ? { recipe: { ...ns, look: { id: "neversink" } } as Recipe, name } : "fixed";
}

async function findFilter(env: Env, idOrSlug: string): Promise<Row | null> {
  return env.DB.prepare(
    `SELECT ${FILTER_SELECT} ${FILTER_FROM}
     WHERE (f.id = ?1 OR f.slug = ?1) AND f.status NOT IN ('removed', 'hidden') ORDER BY f.score DESC LIMIT 1`,
  ).bind(idOrSlug).first<Row>();
}

export async function detail(req: Request, env: Env, deps: Deps, idOrSlug: string, auth: Auth | null): Promise<Response> {
  const r = await findFilter(env, idOrSlug);
  if (!r) return apiError(404, "not_found", "This filter doesn't exist or was removed by its author");
  const mine = await env.DB.prepare("SELECT stars FROM ratings WHERE filter_id = ? AND rater = ?").bind(r.id, await raterOf(env, req, auth)).first<{ stars: number }>();
  const fork = r.fork_of ? await env.DB.prepare("SELECT id, slug, name FROM filters WHERE id = ?").bind(r.fork_of).first<Row>() : null;
  return json({
    ...card(r),
    recipe: r.recipe_json ? JSON.parse(String(r.recipe_json)) : r.source === "neversink" ? neverSinkRecipe(String(r.base_key)) : null,
    attention: auth?.accountUuid === r.owner_uuid ? r.attention : null,
    owned: auth?.accountUuid === r.owner_uuid,
    forkOf: fork,
    myRating: mine?.stars ?? null,
    // Who can update it, its history (who changed what), contributors and suggestions.
    ...(await communityPart(env, deps, r, auth)),
  });
}

/**
 * GET /api/filters/versions?ids=a,b: the current version of each listed filter, for the desktop
 * app's background updates (one small request instead of a detail call per filter). Ids or slugs;
 * filters that were removed come back with their status, missing ones are left out.
 */
export async function filterVersions(url: URL, env: Env): Promise<Response> {
  const ids = [...new Set((url.searchParams.get("ids") ?? "").split(",").map((x) => x.trim()).filter((x) => /^[\w-]{1,80}$/.test(x)))].slice(0, 50);
  if (!ids.length) return json({ items: [] });
  const marks = ids.map(() => "?").join(",");
  const rows = await env.DB.prepare(`SELECT id, slug, name, version, status, updated_at FROM filters WHERE id IN (${marks}) OR slug IN (${marks})`)
    .bind(...ids, ...ids).all<Row>();
  return json({
    items: rows.results.map((r) => ({ id: r.id, slug: r.slug, name: r.name, version: r.version, status: r.status, updatedAt: r.updated_at })),
  }, 200, { "cache-control": "public, max-age=60" });
}

/** The desktop app's User-Agent (src-tauri/src/site.rs ua()). */
const APP_UA = /^poe2-filter-updater\//;

export async function filterText(env: Env, idOrSlug: string, version: string | null, req?: Request, deps?: Deps): Promise<Response> {
  const r = await findFilter(env, idOrSlug);
  if (!r) return apiError(404, "not_found", "Filter not found");
  // The desktop app installs and updates site filters through this route: count those as
  // downloads (once per person per filter per day, like /download/filter). The website reads it
  // for previews, so only the app counts.
  if (req && deps && APP_UA.test(req.headers.get("user-agent") ?? "")) {
    const count = countDownload(env, req, deps, null, String(r.id)).catch(() => {});
    if (deps.waitUntil) deps.waitUntil(count); else await count;
  }
  const v = version && /^\d+\.\d+\.\d+$/.test(version) ? version : String(r.version);
  const obj = await env.FILTERS.get(r.text_key ? String(r.text_key) : filterKey(String(r.id), v));
  if (!obj) return apiError(404, "not_found", "That version isn't stored");
  return new Response(obj.body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300", "x-filter-version": v } });
}

async function who(env: Env, req: Request, auth: Auth | null, day: number): Promise<string> {
  const raw = auth ? `acct:${auth.accountUuid}` : `ip:${clientIp(req)}:${day}`;
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${env.SESSION_PEPPER ?? ""}|${raw}`)));
  return [...d.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** One download, counted once per person per filter per day. */
async function countDownload(env: Env, req: Request, deps: Deps, auth: Auth | null, filterId: string): Promise<void> {
  const day = Math.floor(nowSec(deps) / 86400);
  const res = await env.DB.prepare("INSERT OR IGNORE INTO download_days (filter_id, who, day) VALUES (?, ?, ?)").bind(filterId, await who(env, req, auth, day), day).run();
  if (res.meta.changes) await env.DB.prepare("UPDATE filters SET downloads = downloads + 1 WHERE id = ?").bind(filterId).run();
}

/** /download/filter/<id>: the .filter file. Counts once per person per filter per day. */
export async function downloadFilter(req: Request, env: Env, deps: Deps, idOrSlug: string, auth: Auth | null): Promise<Response> {
  const r = await findFilter(env, idOrSlug);
  if (!r) return apiError(404, "not_found", "Filter not found");
  const obj = await env.FILTERS.get(r.text_key ? String(r.text_key) : filterKey(String(r.id), String(r.version)));
  if (!obj) return apiError(404, "not_found", "Filter file missing");
  await countDownload(env, req, deps, auth, String(r.id));
  const name = String(r.name).replace(/[^\w .()-]/g, "_").trim() || "filter";
  return new Response(obj.body, {
    headers: { "content-type": "text/plain; charset=utf-8", "content-disposition": `attachment; filename="${name}.filter"`, "cache-control": "no-store" },
  });
}

export async function rate(req: Request, env: Env, deps: Deps, auth: Auth | null, id: string): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as { stars?: unknown };
  const stars = Number(body.stars);
  const r = await env.DB.prepare("SELECT owner_uuid FROM filters WHERE id = ? AND status = 'live'").bind(id).first<{ owner_uuid: string }>();
  if (!r) return apiError(404, "not_found", "Filter not found");
  if (auth && r.owner_uuid === auth.accountUuid) return apiError(400, "own_filter", "You can't rate your own filter");
  const rater = await raterOf(env, req, auth);
  if (body.stars === null) {
    await env.DB.prepare("DELETE FROM ratings WHERE filter_id = ? AND rater = ?").bind(id, rater).run();
  } else {
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) return apiError(400, "bad_stars", "Rate from 1 to 5 stars");
    await env.DB.prepare(
      `INSERT INTO ratings (filter_id, rater, stars, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(filter_id, rater) DO UPDATE SET stars = excluded.stars, updated_at = excluded.updated_at`,
    ).bind(id, rater, stars, nowSec(deps)).run();
  }
  const agg = await env.DB.prepare("SELECT COALESCE(SUM(stars), 0) AS s, COUNT(*) AS n FROM ratings WHERE filter_id = ?").bind(id).first<{ s: number; n: number }>();
  await env.DB.prepare("UPDATE filters SET rating_sum = ?, rating_count = ? WHERE id = ?").bind(agg?.s ?? 0, agg?.n ?? 0, id).run();
  return json({ rating: agg?.n ? Math.round(((agg.s ?? 0) / agg.n) * 10) / 10 : null, ratingCount: agg?.n ?? 0, myRating: body.stars === null ? null : stars });
}

const REASONS = ["broken", "copied", "abusive", "vandalism", "other"];
export async function report(req: Request, env: Env, deps: Deps, auth: Auth | null, id: string): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as { reason?: unknown; note?: unknown; version?: unknown };
  const reason = String(body.reason ?? "");
  if (!REASONS.includes(reason)) return apiError(400, "bad_reason", "Pick a reason: broken, copied, abusive, vandalism or other");
  const version = /^\d+\.\d+\.\d+$/.test(String(body.version ?? "")) ? String(body.version) : null;
  const exists = await env.DB.prepare("SELECT 1 FROM filters WHERE id = ?").bind(id).first();
  if (!exists) return apiError(404, "not_found", "Filter not found");
  const reporter = await raterOf(env, req, auth);
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM reports WHERE reporter = ? AND created_at > ?").bind(reporter, nowSec(deps) - 86400).first<{ n: number }>();
  if ((recent?.n ?? 0) >= 10) return apiError(429, "too_many", "You've sent a lot of reports today. Thank you; try again tomorrow.");
  const dup = await env.DB.prepare("SELECT 1 FROM reports WHERE reporter = ? AND filter_id = ? AND status = 'open'").bind(reporter, id).first();
  if (dup) return json({ reported: true });
  await env.DB.prepare("INSERT INTO reports (filter_id, reporter, reason, note, created_at, version) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, reporter, reason, String(body.note ?? "").replace(/[\x00-\x09\x0b-\x1f]/g, "").slice(0, 500), nowSec(deps), version).run();
  return json({ reported: true });
}

export async function removeOwn(env: Env, deps: Deps, auth: Auth, id: string): Promise<Response> {
  const r = await env.DB.prepare("SELECT version, content_hash FROM filters WHERE id = ? AND owner_uuid = ? AND status != 'removed'").bind(id, auth.accountUuid).first<Row>();
  if (!r) return apiError(404, "not_found", "That filter isn't yours or was already removed");
  await env.DB.prepare("UPDATE filters SET status = 'removed', updated_at = ? WHERE id = ?").bind(nowSec(deps), id).run();
  await addChange(env, deps.now(), { id, version: String(r.version), hash: String(r.content_hash), at: nowSec(deps), kind: "removed" });
  return json({ removed: true });
}

export async function mine(env: Env, auth: Auth): Promise<Response> {
  const rows = await env.DB.prepare(
    `SELECT ${FILTER_SELECT}, (SELECT COUNT(*) FROM filter_suggestions s WHERE s.filter_id = f.id AND s.status = 'open') AS open_suggestions ${FILTER_FROM}
     WHERE f.owner_uuid = ? AND f.status != 'removed' ORDER BY f.updated_at DESC`,
  ).bind(auth.accountUuid).all<Row>();
  return json({ items: rows.results.map((r) => ({ ...card(r), attention: r.attention, recipe: r.recipe_json ? JSON.parse(String(r.recipe_json)) : null, openSuggestions: Number(r.open_suggestions ?? 0) })) });
}

export async function doPublish(req: Request, env: Env, deps: Deps, auth: Auth): Promise<Response> {
  let body: PublishInput & { turnstile?: unknown };
  try {
    body = (await req.json()) as PublishInput;
  } catch {
    return apiError(400, "bad_json", "Body must be JSON");
  }
  if (!(await turnstileOk(env, req, body.turnstile))) return apiError(403, "turnstile", "The robot check didn't pass. Try it again.");
  const r = await publish(env, deps, auth.accountUuid, body);
  if (r.ok) return json(r.suggestion ? { suggestion: r.suggestion } : { manifest: r.manifest });
  return json({ error: { code: r.code, message: r.message }, fields: r.fields, problems: r.problems, similar: r.similar, existing: r.existing }, r.status);
}

export async function charts(req: Request, env: Env, deps: Deps): Promise<Response> {
  return edgeCached(req, deps, async () => {
    const rows = await env.DB.prepare("SELECT key, json, updated_at FROM charts").all<{ key: string; json: string; updated_at: number }>();
    const out: Record<string, unknown> = {};
    let at = 0;
    for (const r of rows.results) {
      out[r.key] = JSON.parse(r.json);
      at = Math.max(at, r.updated_at);
    }
    return json({ updatedAt: at || null, charts: out });
  });
}

export async function changes(url: URL, env: Env, deps: Deps): Promise<Response> {
  const since = Math.max(0, Number(url.searchParams.get("since")) || 0);
  return json(await changesSince(env, deps.now(), since), 200, { "cache-control": "public, max-age=60" });
}

/** GET /api/publishers/<id>: a creator page (name, tag, avatar and their live filters). */
export async function publisherPage(env: Env, id: string): Promise<Response> {
  const p = await getPublisher(env, id);
  if (!p) return apiError(404, "not_found", "No such publisher");
  const rows = await env.DB.prepare(
    `SELECT ${FILTER_SELECT} ${FILTER_FROM} WHERE f.owner_uuid = ? AND f.status = 'live' ORDER BY f.score DESC LIMIT 100`,
  ).bind(id).all<Row>();
  const { createdAt, ...pub } = p;
  return json({ publisher: { ...pub, since: createdAt }, filters: rows.results.map(card) }, 200, { "cache-control": "public, max-age=60" });
}
