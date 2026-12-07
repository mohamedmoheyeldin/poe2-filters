/**
 * "When did NeverSink last change this filter?" per catalog entry, for the tags on the style
 * and strictness tiles. At each release the changed files (new git blob) get the release's
 * commit date; files never seen change are looked up once with GitHub's commit history
 * (`/commits?path=…&per_page=1`), a few per invocation through the queue.
 */
import { getMeta } from "../db/meta";
import type { Deps, Env } from "../types";
import { log } from "../util/log";
import type { Catalog } from "./catalog";

const apiBase = (env: Env) => (env.GITHUB_API_BASE || "https://api.github.com").replace(/\/$/, "");
const LOOKUPS_PER_RUN = 40;

function ghHeaders(env: Env): Record<string, string> {
  return {
    "user-agent": `${env.APP_NAME.replace(/[^\w .-]/g, "")}/${env.APP_VERSION}`,
    accept: "application/vnd.github+json",
    ...(env.GITHUB_TOKEN ? { authorization: `Bearer ${env.GITHUB_TOKEN}` } : {}),
  };
}

/** Called when a release is complete. Returns true if some dates still need looking up. */
export async function recordChanges(
  env: Env,
  catalog: Catalog,
  committedAt: number | null,
  version: string | null,
): Promise<boolean> {
  const known = new Map(
    (await env.DB.prepare("SELECT key, blob FROM file_changes").all<{ key: string; blob: string }>()).results.map((r) => [r.key, r.blob]),
  );
  const stmts = [];
  for (const e of catalog.entries) {
    const old = known.get(e.key);
    if (old === e.blob) continue;
    // New to us: date unknown until looked up. Changed since we last saw it: this release.
    const date = old === undefined ? null : committedAt;
    stmts.push(
      env.DB.prepare(
        `INSERT INTO file_changes (key, path, blob, changed_at, version) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET path = excluded.path, blob = excluded.blob, changed_at = excluded.changed_at, version = excluded.version`,
      ).bind(e.key, e.path, e.blob, date, old === undefined ? null : version),
    );
  }
  if (stmts.length) await env.DB.batch(stmts);
  const pending = await env.DB.prepare("SELECT COUNT(*) AS n FROM file_changes WHERE changed_at IS NULL").first<{ n: number }>();
  return (pending?.n ?? 0) > 0;
}

/**
 * Releases stored before change tracking existed: start tracking from the current release and
 * queue the date lookups. Cheap no-op once there are rows.
 */
export async function ensureChanges(env: Env, latest: Catalog | null): Promise<void> {
  if (!latest) return;
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM file_changes").first<{ n: number }>();
  if ((n?.n ?? 0) > 0) return;
  if (await recordChanges(env, latest, null, null)) await env.SYNC_QUEUE.send({ kind: "file_dates" });
}

/** Look up commit dates for files without one. Returns true if more remain. */
export async function lookUpDates(env: Env, deps: Deps): Promise<boolean> {
  const sha = await getMeta(env, "latest_sha");
  const rows = (
    await env.DB.prepare("SELECT key, path FROM file_changes WHERE changed_at IS NULL LIMIT ?").bind(LOOKUPS_PER_RUN).all<{ key: string; path: string }>()
  ).results;
  for (const r of rows) {
    const q = new URLSearchParams({ path: r.path, per_page: "1", ...(sha ? { sha } : {}) });
    const res = await deps.fetch(`${apiBase(env)}/repos/${env.NEVERSINK_REPO}/commits?${q}`, { headers: ghHeaders(env) });
    if (res.status === 404 || res.status === 422) {
      // Path or commit unknown to GitHub: give up on this one (0 = no tag) rather than retry forever.
      await env.DB.prepare("UPDATE file_changes SET changed_at = 0 WHERE key = ?").bind(r.key).run();
      continue;
    }
    if (!res.ok) {
      log("file_date_failed", { status: res.status });
      return true; // try again later (the queue waits before the next try)
    }
    const list = (await res.json()) as { commit?: { committer?: { date?: string } } }[];
    const t = Date.parse(list[0]?.commit?.committer?.date || "");
    await env.DB.prepare("UPDATE file_changes SET changed_at = ? WHERE key = ?")
      .bind(Number.isFinite(t) ? Math.floor(t / 1000) : 0, r.key)
      .run();
  }
  const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM file_changes WHERE changed_at IS NULL").first<{ n: number }>();
  return (left?.n ?? 0) > 0;
}

/** Public: per filter, style and strictness level, when NeverSink last changed it. */
export async function changesSummary(env: Env) {
  const sha = await getMeta(env, "latest_sha");
  const rel = sha
    ? await env.DB.prepare("SELECT committed_at, version FROM releases WHERE sha = ?").bind(sha).first<{ committed_at: number | null; version: string | null }>()
    : null;
  const rows = (
    await env.DB.prepare("SELECT key, changed_at, version FROM file_changes WHERE changed_at IS NOT NULL AND changed_at > 0").all<{
      key: string;
      changed_at: number;
      version: string | null;
    }>()
  ).results;
  const filters: Record<string, { changed_at: number; version: string | null }> = {};
  const styles: Record<string, number> = {};
  const levels: Record<string, number> = {};
  for (const r of rows) {
    filters[r.key] = { changed_at: r.changed_at, version: r.version };
    const [strictness, style] = r.key.split("|");
    styles[style] = Math.max(styles[style] ?? 0, r.changed_at);
    levels[strictness] = Math.max(levels[strictness] ?? 0, r.changed_at);
  }
  return {
    version: rel?.version ?? null,
    released_at: rel?.committed_at ?? null,
    styles,
    levels,
    filters,
    source: `https://github.com/${env.NEVERSINK_REPO}`,
  };
}
