/**
 * Filter sources (admin panel). NeverSink's GitHub repository is the built-in source, read by the
 * release check; "url" sources are single .filter files fetched on their own schedule, kept in R2
 * as `sources/{id}/latest.filter` (plus one copy per version). Polite: one request per due source,
 * a clear user-agent, a size cap, and never more often than the source's interval.
 */
import { nowSec, type Deps, type Env } from "../types";
import { log } from "../util/log";

export interface Source {
  id: string;
  name: string;
  author: string;
  type: "github" | "url" | "ladder";
  location: string;
  variants: string;
  interval_hours: number;
  license: string;
  credit: string;
  permission: string;
  allow_forks: number;
  status: "active" | "paused" | "failed";
  last_checked_at: number | null;
  last_version: string | null;
  last_error: string | null;
  created_at: number;
}

export const MAX_SOURCE_BYTES = 5 * 1024 * 1024;
const MAX_URL_IMPORTS_PER_RUN = 5;

export async function logImport(env: Env, deps: Deps, id: string, result: "updated" | "unchanged" | "failed", version: string | null, detail: string | null): Promise<void> {
  const now = nowSec(deps);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO source_imports (source_id, at, result, version, detail) VALUES (?, ?, ?, ?, ?)").bind(id, now, result, version, detail),
    result === "failed"
      ? env.DB.prepare("UPDATE sources SET last_checked_at = ?, last_error = ?, status = CASE WHEN status = 'paused' THEN status ELSE 'failed' END WHERE id = ?").bind(now, detail, id)
      : env.DB.prepare("UPDATE sources SET last_checked_at = ?, last_error = NULL, last_version = COALESCE(?, last_version), status = CASE WHEN status = 'failed' THEN 'active' ELSE status END WHERE id = ?").bind(now, version, id),
  ]);
}

export async function sourcePaused(env: Env, id: string): Promise<boolean> {
  const r = await env.DB.prepare("SELECT status FROM sources WHERE id = ?").bind(id).first<{ status: string }>().catch(() => null);
  return r?.status === "paused";
}

async function sha256(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A loot filter, roughly: has Show/Hide rules. */
export function looksLikeFilter(text: string): boolean {
  return /^(Show|Hide|Minimal)\b/m.test(text);
}

export async function importUrlSource(env: Env, deps: Deps, s: Source): Promise<"updated" | "unchanged" | "failed"> {
  let detail: string;
  try {
    const res = await deps.fetch(s.location, {
      headers: { "user-agent": `${env.APP_NAME.replace(/[^\w .-]/g, "")}/${env.APP_VERSION} (filter source check)`, accept: "text/plain,*/*" },
      redirect: "follow",
    });
    if (!res.ok) throw new Error(`The address answered ${res.status}`);
    const len = Number(res.headers.get("content-length") || 0);
    if (len > MAX_SOURCE_BYTES) throw new Error("The file is too big (over 5 MB)");
    const text = await res.text();
    if (text.length > MAX_SOURCE_BYTES) throw new Error("The file is too big (over 5 MB)");
    if (!looksLikeFilter(text)) throw new Error("That address doesn't return a loot filter");
    const hash = (await sha256(text)).slice(0, 16);
    if (hash === s.last_version) {
      await logImport(env, deps, s.id, "unchanged", hash, null);
      return "unchanged";
    }
    const meta = { httpMetadata: { contentType: "text/plain; charset=utf-8" } };
    await env.FILTERS.put(`sources/${s.id}/${hash}.filter`, text, meta);
    await env.FILTERS.put(`sources/${s.id}/latest.filter`, text, meta);
    await logImport(env, deps, s.id, "updated", hash, `${text.length} bytes`);
    return "updated";
  } catch (e) {
    detail = (e as Error).message.slice(0, 300);
  }
  log("source_import_failed", { source: s.id });
  await logImport(env, deps, s.id, "failed", null, detail);
  return "failed";
}

/** From the release cron: URL sources whose interval has passed (a few per run). */
export async function importDueSources(env: Env, deps: Deps): Promise<number> {
  const now = nowSec(deps);
  const due = (
    await env.DB.prepare(
      `SELECT * FROM sources WHERE type = 'url' AND status != 'paused'
       AND (last_checked_at IS NULL OR last_checked_at + interval_hours * 3600 <= ?) ORDER BY last_checked_at LIMIT ?`,
    )
      .bind(now, MAX_URL_IMPORTS_PER_RUN)
      .all<Source>()
  ).results;
  for (const s of due) await importUrlSource(env, deps, s);
  return due.length;
}
