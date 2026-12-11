/**
 * Filter list API (all public, read-only): browse, filter pages, filter text, the changes feed and
 * downloads. Every listed filter is made by poe2filters.com (listed.ts). Players' publishing,
 * ratings, reports and top lists were retired on 2026-12-10 (docs/RETIRED-PUBLISHING.md).
 * Lists are cached at the edge for a minute.
 */
import type { Recipe } from "../filter/recipe";
import type { Auth } from "../db/sessions";
import type { DiffLine } from "../shared/manifest";
import { CLASS_NAMES, PURPOSES, STRICTNESS } from "../shared/lists";
import { nowSec, type Deps, type Env } from "../types";
import { apiError, clientIp, json } from "../util/http";
import { changesSince, filterKey } from "./store";
import { cardFacets, facetWhere } from "./facets";
import { featuredIds } from "./listed";

/** Filter rows with their author's name (poe2filters.com for every listed filter). */
export const FILTER_SELECT = "f.*, u.account_name AS author";
export const FILTER_FROM = "FROM filters f JOIN users u ON u.account_uuid = f.owner_uuid";

const PAGE = 24;
const SORTS: Record<string, string> = {
  top: "score DESC, downloads DESC",
  new: "created_at DESC",
  updated: "updated_at DESC",
  downloads: "downloads DESC",
  trending: "downloads_week DESC, score DESC",
};

type Row = Record<string, string | number | null>;
const unlist = (s: unknown) => String(s ?? "").split(",").filter(Boolean);

export function card(r: Row) {
  return {
    id: r.id,
    slug: r.slug,
    kind: r.kind,
    /** poe2filters: made by this site (the only kind listed since publishing was retired). */
    source: r.source ?? "poe2filters",
    name: r.name,
    description: r.description,
    author: r.author,
    purpose: unlist(r.purpose),
    classes: unlist(r.classes),
    ascendancies: unlist(r.ascendancies),
    buildTags: unlist(r.build_tags),
    strictness: r.strictness,
    gameVersion: r.game_version,
    baseKey: r.base_key,
    version: r.version,
    status: r.status,
    downloads: r.downloads,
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
    // Only the site's own filters are listed (players' publishing was retired).
    const where = ["f.status = 'live'", "f.source = 'poe2filters'"];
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
    const q = (p.get("q") ?? "").trim().slice(0, 60).replace(/[%_]/g, "");
    if (q) {
      // Name, description, build tags, or an item the filter's changes mention.
      where.push("(f.name LIKE ? OR f.description LIKE ? OR f.build_tags LIKE ? OR f.diff_json LIKE ?)");
      args.push(...new Array<string>(4).fill(`%${q}%`));
    }
    // The count of everything that matches, so the page can say "Page 2 of 9".
    const countArgs = [...args];
    const sortKey = p.get("sort") ?? "top";
    let sort = SORTS[sortKey] ?? SORTS.top;
    // Among equals, filters for every class come before class ones. With nothing picked at all, a
    // short list of picks for new players leads (listed.ts featuredIds).
    const plain = [...p.keys()].every((k) => k === "kind" || k === "sort" || k === "page");
    if (sortKey === "top" && plain) {
      sort = `COALESCE((SELECT CAST(j.key AS INTEGER) FROM json_each(?) j WHERE j.value = f.id), 9999), ` +
        `${sort}, CASE WHEN f.classes LIKE '%,Any,%' THEN 0 ELSE 1 END, f.name`;
      args.push(JSON.stringify(featuredIds()));
    }
    else if (sortKey === "top") sort = `${sort}, CASE WHEN f.classes LIKE '%,Any,%' THEN 0 ELSE 1 END, f.name`;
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

/**
 * A listed filter as a recipe the site can rebuild at another strictness (Adaptive Filtering):
 * a player's editor filter or a site starter. Null when it doesn't exist; "fixed"
 * when it's an uploaded file with no recipe (one strictness only).
 */
export async function listedRecipe(env: Env, idOrSlug: string): Promise<{ recipe: Recipe; name: string } | "fixed" | null> {
  const r = await findFilter(env, idOrSlug);
  if (!r) return null;
  const name = String(r.name);
  if (r.recipe_json) return { recipe: JSON.parse(String(r.recipe_json)) as Recipe, name };
  return "fixed";
}

async function findFilter(env: Env, idOrSlug: string): Promise<Row | null> {
  return env.DB.prepare(
    `SELECT ${FILTER_SELECT} ${FILTER_FROM}
     WHERE (f.id = ?1 OR f.slug = ?1) AND f.status NOT IN ('removed', 'hidden') ORDER BY f.score DESC LIMIT 1`,
  ).bind(idOrSlug).first<Row>();
}

/** GET /api/filters/<id>: a filter page's data: the card, its recipe and its version history. */
export async function detail(env: Env, idOrSlug: string): Promise<Response> {
  const r = await findFilter(env, idOrSlug);
  if (!r) return apiError(404, "not_found", "This filter isn't on poe2filters.com any more");
  const versions = await env.DB.prepare(
    "SELECT version, changelog, created_at, changes_json FROM filter_versions WHERE filter_id = ? ORDER BY version = ? DESC, created_at DESC, rowid DESC LIMIT 50",
  ).bind(r.id, r.version).all<Row>();
  const changes = (raw: unknown): DiffLine[] => { try { return JSON.parse(String(raw ?? "[]")) as DiffLine[]; } catch { return []; } };
  return json({
    ...card(r),
    recipe: r.recipe_json ? JSON.parse(String(r.recipe_json)) : null,
    versions: versions.results.map((v) => ({ version: v.version, changelog: v.changelog, created_at: v.created_at, changes: changes(v.changes_json) })),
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

export async function changes(url: URL, env: Env, deps: Deps): Promise<Response> {
  const since = Math.max(0, Number(url.searchParams.get("since")) || 0);
  return json(await changesSince(env, deps.now(), since), 200, { "cache-control": "public, max-age=60" });
}
