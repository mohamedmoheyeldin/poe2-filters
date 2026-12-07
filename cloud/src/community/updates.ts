/**
 * Community updates. A filter's creator picks who may publish new versions (filters.update_policy):
 *   owner   only the creator
 *   review  anyone with a publisher profile suggests a version; the creator accepts or declines it
 *   open    anyone publishes a version straight away (new profiles and busy days fall back to suggestions)
 * The creator can always restore an earlier version, stop a player from updating, and change the setting.
 * Every version records who made it (filter_versions.author_uuid / how), so the history says who changed what.
 */
import type { Auth } from "../db/sessions";
import type { Recipe } from "../filter/recipe";
import type { DiffLine } from "../shared/manifest";
import { nowSec, type Deps, type Env } from "../types";
import { apiError, json } from "../util/http";
import { log } from "../util/log";
import { DIRECT_UPDATE_MIN_AGE, isPolicy, runPublish, type FilterRow, type PublishResult, type UpdatePolicy } from "./publish";
import { filterKey, suggestionKey } from "./store";

type Row = Record<string, string | number | null>;

/** A player as the filter page shows them: name, tag and avatar (publishers), or the site. */
const PERSON = "u.account_name AS author, p.tag AS author_tag, p.avatar AS author_avatar, p.verified AS author_verified";
const person = (r: Row, uuidCol = "author_uuid") => {
  const uuid = r[uuidCol] ? String(r[uuidCol]) : null;
  if (!uuid) return null;
  return { id: uuid.startsWith("pub_") ? uuid : null, displayName: r.author ?? "Someone", tag: r.author_tag ?? null, avatar: r.author_avatar ?? null, verified: !!r.author_verified };
};
const parse = <T>(s: unknown, d: T): T => {
  try {
    return s ? (JSON.parse(String(s)) as T) : d;
  } catch {
    return d;
  }
};

/** What the viewer may do: update as owner, publish directly, suggest, or nothing. */
export type CanUpdate = "owner" | "direct" | "suggest" | null;

async function canUpdate(env: Env, deps: Deps, f: Row, auth: Auth | null): Promise<{ can: CanUpdate; blocked: boolean; why?: string }> {
  if (auth?.accountUuid === f.owner_uuid) return { can: "owner", blocked: false };
  const policy = String(f.update_policy ?? "owner");
  if (policy === "owner" || f.source !== "community" || f.status === "removed") return { can: null, blocked: false };
  if (!auth) return { can: policy === "open" ? "direct" : "suggest", blocked: false };
  const b = await env.DB.prepare("SELECT 1 FROM filter_blocks WHERE filter_id = ? AND who = ?").bind(f.id, auth.accountUuid).first();
  if (b) return { can: null, blocked: true };
  if (policy === "review") return { can: "suggest", blocked: false };
  const p = await env.DB.prepare("SELECT created_at FROM publishers WHERE id = ?").bind(auth.accountUuid).first<{ created_at: number }>();
  if (p && nowSec(deps) - p.created_at < DIRECT_UPDATE_MIN_AGE) return { can: "suggest", blocked: false, why: "new_profile" };
  return { can: "direct", blocked: false };
}

/** The community part of GET /api/filters/<id>: setting, history with authors, contributors, suggestions. */
export async function communityPart(env: Env, deps: Deps, f: Row, auth: Auth | null) {
  const owned = auth?.accountUuid === f.owner_uuid;
  const versions = await env.DB.prepare(
    `SELECT v.version, v.changelog, v.base_version, v.created_at, v.how, v.author_uuid, v.changes_json, v.restored_from,
            (v.recipe_json IS NOT NULL) AS has_recipe, ${PERSON}
     FROM filter_versions v LEFT JOIN users u ON u.account_uuid = v.author_uuid LEFT JOIN publishers p ON p.id = v.author_uuid
     WHERE v.filter_id = ? ORDER BY v.version = ? DESC, v.created_at DESC, v.rowid DESC LIMIT 50`,
  ).bind(f.id, f.version).all<Row>();
  const textOnly = !f.recipe_json;
  const contributors = await env.DB.prepare(
    `SELECT v.author_uuid, COUNT(*) AS n, MAX(v.created_at) AS last_at, ${PERSON}
     FROM filter_versions v JOIN users u ON u.account_uuid = v.author_uuid LEFT JOIN publishers p ON p.id = v.author_uuid
     WHERE v.filter_id = ? AND v.author_uuid != ? AND v.how IN ('community', 'suggestion')
     GROUP BY v.author_uuid ORDER BY n DESC, last_at DESC LIMIT 30`,
  ).bind(f.id, f.owner_uuid).all<Row>();
  const suggestions = await env.DB.prepare(
    `SELECT s.id, s.author_uuid, s.on_version, s.changes_json, s.note, s.status, s.version, s.reply, s.created_at, s.decided_at, ${PERSON}
     FROM filter_suggestions s JOIN users u ON u.account_uuid = s.author_uuid LEFT JOIN publishers p ON p.id = s.author_uuid
     WHERE s.filter_id = ? AND (s.status = 'open' OR s.decided_at > ?) ORDER BY s.status = 'open' DESC, s.created_at DESC LIMIT 30`,
  ).bind(f.id, nowSec(deps) - 30 * 86400).all<Row>();
  const blocked = owned
    ? (await env.DB.prepare(`SELECT b.who AS author_uuid, ${PERSON} FROM filter_blocks b JOIN users u ON u.account_uuid = b.who LEFT JOIN publishers p ON p.id = b.who WHERE b.filter_id = ?`)
        .bind(f.id).all<Row>()).results.map((r) => person(r))
    : [];
  const can = await canUpdate(env, deps, f, auth);
  const latest = versions.results[0];
  return {
    updatePolicy: String(f.update_policy ?? "owner") as UpdatePolicy,
    canUpdate: can.can,
    canUpdateWhy: can.why ?? null,
    blockedFromUpdating: can.blocked,
    latestBy: latest ? person(latest) : null,
    versions: versions.results.map((v) => ({
      version: v.version,
      changelog: v.changelog,
      created_at: v.created_at,
      how: v.how ?? "publish",
      by: person(v),
      changes: parse<DiffLine[]>(v.changes_json, []),
      restoredFrom: v.restored_from ?? null,
      // The current version can't be "restored"; older ones need their recipe (kept since this feature) or a plain file.
      restorable: owned && v.version !== f.version && (textOnly || !!v.has_recipe),
    })),
    contributors: contributors.results.map((r) => ({ ...person(r)!, versions: Number(r.n), lastAt: Number(r.last_at) })),
    suggestions: suggestions.results.map((s) => ({
      id: s.id,
      by: person(s),
      mine: auth?.accountUuid === s.author_uuid,
      onVersion: s.on_version,
      changes: parse<DiffLine[]>(s.changes_json, []),
      note: s.note,
      status: s.status,
      version: s.version,
      reply: s.reply,
      createdAt: s.created_at,
      decidedAt: s.decided_at,
    })),
    blocked,
  };
}

async function ownFilter(env: Env, auth: Auth, id: string): Promise<FilterRow | null> {
  return env.DB.prepare("SELECT * FROM filters WHERE id = ? AND owner_uuid = ? AND status != 'removed'").bind(id, auth.accountUuid).first<FilterRow>();
}

const answer = (r: PublishResult, extra: Record<string, unknown> = {}) =>
  r.ok ? json({ ...extra, version: r.manifest?.version ?? null, suggestion: r.suggestion ?? null })
    : json({ error: { code: r.code, message: r.message }, fields: r.fields, problems: r.problems, similar: r.similar, existing: r.existing }, r.status);

/** PATCH /api/filters/<id>/settings {updatePolicy}: the creator changes who can update the filter. */
export async function settings(req: Request, env: Env, deps: Deps, auth: Auth, id: string): Promise<Response> {
  const body = ((await req.json().catch(() => ({}))) ?? {}) as { updatePolicy?: unknown };
  if (!isPolicy(body.updatePolicy)) return apiError(400, "bad_policy", "Pick who can update the filter: only you, the community with your review, or the community directly");
  const f = await ownFilter(env, auth, id);
  if (!f) return apiError(404, "not_found", "That filter isn't yours or was removed");
  await env.DB.prepare("UPDATE filters SET update_policy = ? WHERE id = ?").bind(body.updatePolicy, id).run();
  log("filter_policy", { id, policy: body.updatePolicy });
  return json({ updatePolicy: body.updatePolicy, at: nowSec(deps) });
}

/** POST /api/filters/<id>/restore {version}: the creator brings back an earlier version as a new one. */
export async function restore(req: Request, env: Env, deps: Deps, auth: Auth, id: string): Promise<Response> {
  const body = ((await req.json().catch(() => ({}))) ?? {}) as { version?: unknown };
  const version = String(body.version ?? "");
  const f = await ownFilter(env, auth, id);
  if (!f) return apiError(404, "not_found", "That filter isn't yours or was removed");
  if (version === f.version) return apiError(409, "current", "That's already the current version");
  const v = await env.DB.prepare("SELECT version, recipe_json FROM filter_versions WHERE filter_id = ? AND version = ?").bind(id, version).first<{ version: string; recipe_json: string | null }>();
  if (!v) return apiError(404, "no_version", "That version doesn't exist");
  let input;
  if (v.recipe_json) input = { recipe: JSON.parse(v.recipe_json) as Recipe };
  else if (!f.recipe_json) {
    const obj = await env.FILTERS.get(filterKey(id, version));
    if (!obj) return apiError(404, "no_version", "That version's file isn't stored any more");
    input = { text: await obj.text() };
  } else return apiError(409, "not_restorable", "That version is from before the site kept every version's settings, so it can't be restored");
  const r = await runPublish(env, deps, { ...input, filterId: id, confirmNear: true, fields: { changelog: `Restored version ${version}.` } as never }, f,
    { actor: auth.accountUuid, author: auth.accountUuid, how: "restore", restoredFrom: version, keepFields: true });
  if (r.ok) log("filter_restored", { id, from: version, to: r.manifest?.version });
  return answer(r);
}

/**
 * POST /api/filters/<id>/suggestions/<sid> {action, reply?}:
 *   accept / decline (the creator), withdraw (the player who suggested it).
 */
export async function decide(req: Request, env: Env, deps: Deps, auth: Auth, id: string, sid: string): Promise<Response> {
  const body = ((await req.json().catch(() => ({}))) ?? {}) as { action?: unknown; reply?: unknown };
  const s = await env.DB.prepare("SELECT * FROM filter_suggestions WHERE id = ? AND filter_id = ?").bind(sid, id).first<Row>();
  if (!s) return apiError(404, "not_found", "That suggestion doesn't exist");
  if (s.status !== "open") return apiError(409, "decided", `That suggestion was already ${s.status}`);
  const now = nowSec(deps);
  if (body.action === "withdraw") {
    if (s.author_uuid !== auth.accountUuid) return apiError(403, "not_yours", "Only the player who suggested it can withdraw it");
    await env.DB.prepare("UPDATE filter_suggestions SET status = 'withdrawn', decided_at = ? WHERE id = ?").bind(now, sid).run();
    return json({ status: "withdrawn" });
  }
  const f = await ownFilter(env, auth, id);
  if (!f) return apiError(403, "not_owner", "Only the filter's creator can accept or decline suggestions");
  if (body.action === "decline") {
    const reply = String(body.reply ?? "").replace(/[\x00-\x09\x0b-\x1f]/g, "").trim().slice(0, 300);
    await env.DB.prepare("UPDATE filter_suggestions SET status = 'declined', reply = ?, decided_at = ? WHERE id = ?").bind(reply, now, sid).run();
    await env.FILTERS.delete(suggestionKey(id, sid));
    return json({ status: "declined" });
  }
  if (body.action !== "accept") return apiError(400, "bad_action", "Accept, decline or withdraw");
  // Accepting re-runs the pipeline on today's NeverSink release, credited to the player who suggested it.
  let input;
  if (s.recipe_json) input = { recipe: JSON.parse(String(s.recipe_json)) as Recipe };
  else {
    const obj = await env.FILTERS.get(suggestionKey(id, sid));
    if (!obj) return apiError(404, "missing", "That suggestion's file is missing");
    input = { text: await obj.text() };
  }
  const r = await runPublish(env, deps, { ...input, filterId: id, confirmNear: true, fields: { changelog: String(s.note) } as never }, f,
    { actor: auth.accountUuid, author: String(s.author_uuid), how: "suggestion", keepFields: true });
  if (!r.ok) return answer(r);
  await env.DB.prepare("UPDATE filter_suggestions SET status = 'accepted', version = ?, decided_at = ? WHERE id = ?").bind(r.manifest!.version, now, sid).run();
  await env.FILTERS.delete(suggestionKey(id, sid));
  log("suggestion_accepted", { id, sid, version: r.manifest!.version });
  return answer(r, { status: "accepted" });
}

/** GET /api/filters/<id>/suggestions/<sid>/text: the suggested filter, for its preview. */
export async function suggestionText(env: Env, id: string, sid: string): Promise<Response> {
  const obj = await env.FILTERS.get(suggestionKey(id, sid));
  if (!obj) return apiError(404, "not_found", "That suggestion isn't stored (it may have been accepted or declined)");
  return new Response(obj.body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}

/** POST /api/filters/<id>/blocks {who, blocked}: the creator stops (or lets again) a player updating the filter. */
export async function block(req: Request, env: Env, deps: Deps, auth: Auth, id: string): Promise<Response> {
  const body = ((await req.json().catch(() => ({}))) ?? {}) as { who?: unknown; blocked?: unknown };
  const who = String(body.who ?? "");
  if (!/^pub_[a-z0-9]{10}$/.test(who)) return apiError(400, "bad_who", "Pick a player");
  const f = await ownFilter(env, auth, id);
  if (!f) return apiError(404, "not_found", "That filter isn't yours or was removed");
  if (who === auth.accountUuid) return apiError(400, "self", "You can't block yourself");
  if (body.blocked === false) {
    await env.DB.prepare("DELETE FROM filter_blocks WHERE filter_id = ? AND who = ?").bind(id, who).run();
    return json({ blocked: false });
  }
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO filter_blocks (filter_id, who, created_at) VALUES (?, ?, ?)").bind(id, who, nowSec(deps)),
    // Their waiting suggestions go too.
    env.DB.prepare("UPDATE filter_suggestions SET status = 'declined', reply = 'Blocked by the creator', decided_at = ? WHERE filter_id = ? AND author_uuid = ? AND status = 'open'").bind(nowSec(deps), id, who),
  ]);
  return json({ blocked: true });
}
