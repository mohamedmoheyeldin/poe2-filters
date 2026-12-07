/**
 * Ranking (spec "Tier lists and charts"): recent downloads plus ratings, with a minimum number
 * of ratings before they count, so one 5-star vote can't top a chart. Run by the cron (about every
 * hour); pages only read the cached result.
 */
import { CLASS_NAMES, PURPOSES } from "../shared/lists";
import { nowSec, type Deps, type Env } from "../types";
import { card } from "./routes";

export const MIN_RATINGS = 3;
const PRIOR_MEAN = 3.5;
const PRIOR_WEIGHT = 5;

/** Score: log of this week's downloads, plus a Bayesian-smoothed rating once enough people rated. */
export function score(downloadsWeek: number, ratingSum: number, ratingCount: number): number {
  const dl = Math.log10(1 + downloadsWeek) * 10;
  if (ratingCount < MIN_RATINGS) return dl;
  const bayes = (ratingSum + PRIOR_MEAN * PRIOR_WEIGHT) / (ratingCount + PRIOR_WEIGHT);
  return dl + (bayes - 3) * 6;
}

export async function rebuildCharts(env: Env, deps: Deps): Promise<number> {
  const now = nowSec(deps);
  const day = Math.floor(now / 86400);
  // Downloads in the last 7 days, from the per-day table; then scores.
  await env.DB.prepare(
    `UPDATE filters SET downloads_week = (SELECT COUNT(*) FROM download_days d WHERE d.filter_id = filters.id AND d.day > ?) WHERE status = 'live'`,
  ).bind(day - 7).run();
  const rows = await env.DB.prepare("SELECT id, downloads_week, rating_sum, rating_count FROM filters WHERE status = 'live'").all<{ id: string; downloads_week: number; rating_sum: number; rating_count: number }>();
  const updates = rows.results.map((r) => env.DB.prepare("UPDATE filters SET score = ? WHERE id = ?").bind(score(r.downloads_week, r.rating_sum, r.rating_count), r.id));
  for (let i = 0; i < updates.length; i += 50) await env.DB.batch(updates.slice(i, i + 50));

  const top = async (where: string, args: unknown[], order = "score DESC") =>
    (await env.DB.prepare(
      `SELECT f.*, u.account_name AS author FROM filters f JOIN users u ON u.account_uuid = f.owner_uuid
       WHERE f.status = 'live' AND f.kind = 'filter' ${where} ORDER BY ${order} LIMIT 10`,
    ).bind(...args).all<Record<string, string | number | null>>()).results.map(card);

  const charts: Record<string, unknown> = {
    top: await top("", []),
    trending: await top("AND f.created_at > ?", [now - 14 * 86400], "downloads_week DESC, score DESC"),
  };
  for (const c of CLASS_NAMES) charts[`class:${c}`] = await top("AND (f.classes LIKE ? OR f.classes LIKE '%,Any,%')", [`%,${c},%`]);
  for (const p of Object.keys(PURPOSES)) charts[`purpose:${p}`] = await top("AND f.purpose LIKE ?", [`%,${p},%`]);
  const stmts = Object.entries(charts).map(([k, v]) =>
    env.DB.prepare("INSERT INTO charts (key, json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at").bind(k, JSON.stringify(v), now),
  );
  await env.DB.batch(stmts);
  // Old per-day download rows aren't needed after the week window.
  await env.DB.prepare("DELETE FROM download_days WHERE day < ?").bind(day - 8).run();
  return rows.results.length;
}
