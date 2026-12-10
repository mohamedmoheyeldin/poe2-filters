/**
 * Popularity for sorting the filter list: this week's downloads (from the per-day table) and a
 * score made from them. Run by the cron (about every 30 minutes); pages only read the result.
 * (The public top lists and star ratings that used to feed this were retired on 2026-12-10,
 * docs/RETIRED-PUBLISHING.md.)
 */
import { nowSec, type Deps, type Env } from "../types";

/** Score: log of this week's downloads. */
export function score(downloadsWeek: number): number {
  return Math.log10(1 + downloadsWeek) * 10;
}

export async function rebuildPopularity(env: Env, deps: Deps): Promise<number> {
  const day = Math.floor(nowSec(deps) / 86400);
  await env.DB.prepare(
    `UPDATE filters SET downloads_week = (SELECT COUNT(*) FROM download_days d WHERE d.filter_id = filters.id AND d.day > ?) WHERE status = 'live'`,
  ).bind(day - 7).run();
  const rows = await env.DB.prepare("SELECT id, downloads_week FROM filters WHERE status = 'live'").all<{ id: string; downloads_week: number }>();
  const updates = rows.results.map((r) => env.DB.prepare("UPDATE filters SET score = ? WHERE id = ?").bind(score(r.downloads_week), r.id));
  for (let i = 0; i < updates.length; i += 50) await env.DB.batch(updates.slice(i, i + 50));
  // Old per-day download rows aren't needed after the week window.
  await env.DB.prepare("DELETE FROM download_days WHERE day < ?").bind(day - 8).run();
  return rows.results.length;
}
