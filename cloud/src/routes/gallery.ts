/**
 * Gallery: filters and skins players share. Browsing and using are open (inside the beta gate);
 * publishing needs a signed-in account. Text is stored as plain text and shown with textContent.
 */
import type { Auth } from "../db/sessions";
import { recipeProblem, type Recipe } from "../filter/recipe";
import { nowSec, type Deps, type Env } from "../types";
import { apiError, json } from "../util/http";
import { log } from "../util/log";

export const MAX_SHARES_PER_ACCOUNT = 30;
const SORTS: Record<string, string> = {
  recent: "updated_at DESC",
  popular: "imports DESC, updated_at DESC",
  // Imports weighted by age: new shares that people use rise to the top.
  trending: "(imports * 1.0) / (((?1 - created_at) / 86400.0) + 2) DESC, updated_at DESC",
  featured: "featured DESC, imports DESC, updated_at DESC",
};
const ID_RE = /^[\w-]{8,40}$/;

const row = (r: Record<string, unknown>, withRecipe: boolean) => ({
  id: r.id,
  kind: r.kind,
  name: r.name,
  description: r.description,
  author: r.author ?? null,
  version: r.version,
  imports: r.imports,
  featured: !!r.featured,
  created_at: r.created_at,
  updated_at: r.updated_at,
  summary: summary(JSON.parse(String(r.recipe_json)) as Recipe),
  // Recipes are small; the gallery draws a preview of each from it.
  ...(withRecipe ? { recipe: JSON.parse(String(r.recipe_json)) } : {}),
});

/** Counts shown on gallery cards. */
function summary(r: Recipe) {
  return {
    base: r.base,
    styles: Object.keys(r.styles ?? {}).length,
    tiers: Object.values(r.tiers ?? {}).reduce((n, m) => n + Object.keys(m).length, 0),
    rules: (r.rules ?? []).length,
  };
}

export async function listGallery(url: URL, env: Env, deps: Deps): Promise<Response> {
  const kind = url.searchParams.get("kind") === "skin" ? "skin" : "filter";
  const sort = SORTS[url.searchParams.get("sort") ?? "featured"] ?? SORTS.featured;
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 60);
  const like = `%${q.replace(/[%_]/g, "")}%`;
  const rows = await env.DB.prepare(
    `SELECT * FROM shared_filters WHERE kind = ?2 AND (?3 = '' OR name LIKE ?4 OR description LIKE ?4 OR author LIKE ?4)
     ORDER BY ${sort} LIMIT 60`,
  )
    .bind(nowSec(deps), kind, q, like)
    .all<Record<string, unknown>>();
  return json({ items: rows.results.map((r) => row(r, true)) }, 200, { "cache-control": "no-store" });
}

export async function getShared(env: Env, id: string, use: boolean): Promise<Response> {
  if (!ID_RE.test(id)) return apiError(404, "not_found", "No such shared filter");
  const r = await env.DB.prepare("SELECT * FROM shared_filters WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!r) return apiError(404, "not_found", "This shared filter was removed by its author");
  if (use) await env.DB.prepare("UPDATE shared_filters SET imports = imports + 1 WHERE id = ?").bind(id).run();
  return json(row(r, true));
}

export async function myShares(env: Env, auth: Auth): Promise<Response> {
  const rows = await env.DB.prepare("SELECT * FROM shared_filters WHERE account_uuid = ? ORDER BY updated_at DESC")
    .bind(auth.accountUuid)
    .all<Record<string, unknown>>();
  return json({ items: rows.results.map((r) => row(r, false)) });
}

export async function putShared(req: Request, env: Env, deps: Deps, auth: Auth, id: string): Promise<Response> {
  if (!ID_RE.test(id)) return apiError(400, "bad_id", "Bad share id");
  let body: { kind?: unknown; name?: unknown; description?: unknown; recipe?: unknown; show_author?: unknown };
  try {
    body = await req.json();
  } catch {
    return apiError(400, "bad_json", "Body must be JSON");
  }
  const kind = body.kind === "skin" ? "skin" : "filter";
  const name = typeof body.name === "string" ? body.name.replace(/[\x00-\x1f]/g, "").trim().slice(0, 64) : "";
  const description = typeof body.description === "string" ? body.description.replace(/[\x00-\x09\x0b-\x1f]/g, "").trim().slice(0, 400) : "";
  if (!name) return apiError(400, "bad_name", "Give it a name");
  const problem = recipeProblem(body.recipe);
  if (problem) return apiError(400, "bad_recipe", problem);
  const recipe = body.recipe as Recipe;
  // A skin shares looks only: drop tier moves and rules.
  const stored: Recipe = kind === "skin" ? { v: 1, base: recipe.base, styles: recipe.styles ?? {} } : recipe;
  const owner = await env.DB.prepare("SELECT account_uuid FROM shared_filters WHERE id = ?").bind(id).first<{ account_uuid: string }>();
  if (owner && owner.account_uuid !== auth.accountUuid) return apiError(403, "not_yours", "This share belongs to someone else");
  if (!owner) {
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM shared_filters WHERE account_uuid = ?").bind(auth.accountUuid).first<{ n: number }>();
    if ((n?.n ?? 0) >= MAX_SHARES_PER_ACCOUNT) return apiError(400, "cap", `You can share up to ${MAX_SHARES_PER_ACCOUNT} filters and skins`);
  }
  const user = await env.DB.prepare("SELECT account_name FROM users WHERE account_uuid = ?").bind(auth.accountUuid).first<{ account_name: string }>();
  const author = body.show_author === true ? (user?.account_name ?? null) : null;
  const now = nowSec(deps);
  await env.DB.prepare(
    `INSERT INTO shared_filters (id, account_uuid, author, kind, name, description, recipe_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET author = excluded.author, kind = excluded.kind, name = excluded.name,
       description = excluded.description, recipe_json = excluded.recipe_json, version = version + 1, updated_at = excluded.updated_at`,
  )
    .bind(id, auth.accountUuid, author, kind, name, description, JSON.stringify(stored), now, now)
    .run();
  log("shared", { account: auth.accountUuid, kind });
  return getShared(env, id, false);
}

export async function deleteShared(env: Env, auth: Auth, id: string): Promise<Response> {
  await env.DB.prepare("DELETE FROM shared_filters WHERE id = ? AND account_uuid = ?").bind(id, auth.accountUuid).run();
  return myShares(env, auth);
}
