/**
 * A guard for filters the queue never finished rebuilding. A queue run that goes over the Workers
 * CPU limit is stopped without running any of our code; after its retries the message lands in
 * the dead-letter queue and the filter silently stays on an older release (or, for a new starter,
 * 'pending' and never listed). The 30-minute cron calls checkUnbuilt: it logs what is behind,
 * queues it again, and after several rounds marks it 'attention' so it shows in the admin panel.
 */
import { getMeta, setMeta } from "../db/meta";
import { latestCatalog } from "../shared/catalog";
import { type Env } from "../types";
import { log } from "../util/log";
import { buildStamp } from "../filter/own/rules";

/** Cron rounds (30 minutes apart) a filter may stay behind before it is marked for attention. */
export const GIVE_UP_AFTER = 6;
export const GAVE_UP_NOTE = "This filter couldn't be rebuilt automatically after the newest update. It will be tried again on the next update, or from the admin panel.";

export interface UnbuiltRow {
  id: string;
  name: string;
  status: string;
  base_version: string | null;
}

/** Filters with a recipe that aren't on the latest release yet (and aren't waiting on their owner). */
export async function unbuiltFilters(env: Env, limit = 500): Promise<{ sha7: string | null; rows: UnbuiltRow[] }> {
  const catalog = await latestCatalog(env);
  if (!catalog) return { sha7: null, rows: [] };
  const sha7 = buildStamp(catalog.sha);
  const rows = await env.DB.prepare(
    `SELECT id, name, status, base_version FROM filters
     WHERE recipe_json IS NOT NULL AND status NOT IN ('removed', 'attention') AND (base_version IS NULL OR base_version != ?)
     ORDER BY id LIMIT ?`,
  )
    .bind(sha7, limit)
    .all<UnbuiltRow>();
  return { sha7, rows: rows.results };
}

interface Tries {
  sha: string;
  tries: Record<string, number>;
}

async function queueAgain(env: Env, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += 100) {
    await env.SYNC_QUEUE.sendBatch(ids.slice(i, i + 100).map((filter_id) => ({ body: { kind: "rebase" as const, filter_id } })));
  }
}

/**
 * Run from the cron. The first round a filter is seen behind, it is left alone (the release's own
 * queue may still be working through it); later rounds queue it again; after GIVE_UP_AFTER rounds
 * it is marked 'attention' with a note. Returns how many were queued again.
 */
export async function checkUnbuilt(env: Env): Promise<number> {
  const { sha7, rows } = await unbuiltFilters(env);
  if (!sha7) return 0;
  const prev = JSON.parse((await getMeta(env, "unbuilt_tries")) ?? "null") as Tries | null;
  const before = prev?.sha === sha7 ? prev.tries : {};
  const tries: Record<string, number> = {};
  const again: string[] = [];
  const gaveUp: string[] = [];
  for (const r of rows) {
    const n = (before[r.id] ?? 0) + 1;
    if (n >= GIVE_UP_AFTER) gaveUp.push(r.id);
    else {
      tries[r.id] = n;
      if (n >= 2) again.push(r.id);
    }
  }
  if (gaveUp.length) {
    await env.DB.prepare("UPDATE filters SET status = 'attention', attention = ? WHERE status IN ('pending', 'live') AND id IN (SELECT value FROM json_each(?))").bind(GAVE_UP_NOTE, JSON.stringify(gaveUp)).run();
    log("rebuild_gave_up", { release: sha7, count: gaveUp.length, ids: gaveUp.slice(0, 50).join(",") });
  }
  await queueAgain(env, again);
  await setMeta(env, "unbuilt_tries", JSON.stringify({ sha: sha7, tries } satisfies Tries));
  if (rows.length) log("unbuilt", { release: sha7, behind: rows.length, requeued: again.length, ids: rows.slice(0, 50).map((r) => r.id).join(",") });
  return again.length;
}

/** Admin "Try again": queue every filter that's behind now, including ones marked by checkUnbuilt. */
export async function retryUnbuilt(env: Env): Promise<number> {
  await env.DB.prepare("UPDATE filters SET status = CASE WHEN version = '0.0.0' THEN 'pending' ELSE 'live' END, attention = NULL WHERE status = 'attention' AND attention = ?")
    .bind(GAVE_UP_NOTE)
    .run();
  await setMeta(env, "unbuilt_tries", "null");
  const { rows } = await unbuiltFilters(env);
  await queueAgain(env, rows.map((r) => r.id));
  return rows.length;
}
