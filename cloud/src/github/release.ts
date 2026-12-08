/**
 * NeverSink release detection (spec §6.1). Runs from the 30-minute cron.
 * 1. Latest commit of `main` with If-None-Match (304 = nothing to do, costs no rate limit).
 * 2. New SHA: read the tree, build the catalog.
 * 3. Write the `releases` row, store every filter in R2 once (in parts of RELEASE_FILES_PER_RUN,
 *    continued through the queue), and only then set `meta.latest_sha`.
 */
import { getMeta, setMeta } from "../db/meta";
import { nowSec, type Deps, type Env } from "../types";
import { log } from "../util/log";
import { buildCatalog, type Catalog } from "./catalog";
import { parseChangelog, versionOf } from "./changelog";
import { recordChanges } from "./changes";
import { logImport } from "../admin/sources";

const apiBase = (env: Env) => (env.GITHUB_API_BASE || "https://api.github.com").replace(/\/$/, "");
const rawBase = (env: Env) => (env.GITHUB_RAW_BASE || "https://raw.githubusercontent.com").replace(/\/$/, "");

function ghHeaders(env: Env, extra: Record<string, string> = {}): Record<string, string> {
  return {
    "user-agent": `${env.APP_NAME.replace(/[^\w .-]/g, "")}/${env.APP_VERSION}`,
    accept: "application/vnd.github+json",
    ...(env.GITHUB_TOKEN ? { authorization: `Bearer ${env.GITHUB_TOKEN}` } : {}),
    ...extra,
  };
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

export async function latestCatalog(env: Env): Promise<Catalog | null> {
  const sha = await getMeta(env, "latest_sha");
  if (!sha) return null;
  const row = await env.DB.prepare("SELECT catalog_json FROM releases WHERE sha = ?").bind(sha).first<{ catalog_json: string }>();
  return row ? (JSON.parse(row.catalog_json) as Catalog) : null;
}

/** Returns the new SHA when a new release was stored, otherwise null. */
export async function checkForRelease(env: Env, deps: Deps): Promise<string | null> {
  const etag = await getMeta(env, "github_etag");
  const res = await deps.fetch(`${apiBase(env)}/repos/${env.NEVERSINK_REPO}/commits/main`, {
    headers: ghHeaders(env, etag ? { "if-none-match": etag } : {}),
  });
  if (res.status === 304) return null;
  if (!res.ok) {
    log("github_check_failed", { status: res.status });
    return null;
  }
  await setMeta(env, "github_checked_at", String(nowSec(deps)));
  const commit = (await res.json()) as { sha: string; commit?: { committer?: { date?: string }; author?: { date?: string } } };
  const commitDate = Date.parse(commit.commit?.committer?.date || commit.commit?.author?.date || "");
  const newEtag = res.headers.get("etag");
  const current = await getMeta(env, "latest_sha");
  if ((await getMeta(env, "pending_release")) === commit.sha) {
    // Already being downloaded (in parts): just continue.
    return (await continueRelease(env, deps, commit.sha)) ? commit.sha : null;
  }
  if (commit.sha === current) {
    if (newEtag) await setMeta(env, "github_etag", newEtag);
    return null;
  }

  const treeRes = await deps.fetch(`${apiBase(env)}/repos/${env.NEVERSINK_REPO}/git/trees/${commit.sha}?recursive=1`, {
    headers: ghHeaders(env),
  });
  if (!treeRes.ok) {
    log("github_tree_failed", { status: treeRes.status });
    return null;
  }
  const tree = (await treeRes.json()) as { tree: { path: string; type: string; sha: string }[] };
  const catalog = buildCatalog(
    commit.sha,
    tree.tree.filter((t) => t.type === "blob").map((t) => ({ path: t.path, sha: t.sha })),
  );
  if (catalog.entries.length === 0) {
    log("github_no_filters", { sha: commit.sha });
    return null;
  }

  // Remember the catalog now (latest_sha still points at the old release), then download.
  await env.DB.prepare("INSERT OR REPLACE INTO releases (sha, detected_at, catalog_json, committed_at) VALUES (?, ?, ?, ?)")
    .bind(commit.sha, nowSec(deps), JSON.stringify(catalog), Number.isFinite(commitDate) ? Math.floor(commitDate / 1000) : null)
    .run();
  await setMeta(env, "pending_release", commit.sha);
  if (newEtag) await setMeta(env, "pending_etag", newEtag);
  return (await continueRelease(env, deps, commit.sha)) ? commit.sha : null;
}

/**
 * Download the next batch of a release's files into R2. A Worker invocation may make only
 * 50 subrequests on the free plan and a release has ~56 files, so this does at most
 * RELEASE_FILES_PER_RUN of them and queues itself for the rest. When every file is stored,
 * the release becomes the current one. Returns true when it was finished by this call.
 */
export async function continueRelease(env: Env, deps: Deps, sha: string): Promise<boolean> {
  if ((await getMeta(env, "pending_release")) !== sha) return false; // superseded or already done
  const row = await env.DB.prepare("SELECT catalog_json FROM releases WHERE sha = ?").bind(sha).first<{ catalog_json: string }>();
  if (!row) return false;
  const catalog = JSON.parse(row.catalog_json) as Catalog;
  const perRun = Math.max(1, Number(env.RELEASE_FILES_PER_RUN || "40"));

  const missing: Catalog["entries"] = [];
  for (const e of catalog.entries) if (!(await env.FILTERS.head(e.r2_key))) missing.push(e);

  // Download each file once; every user's sync reuses it. Bytes only: no text decoding (CPU).
  for (const e of missing.slice(0, perRun)) {
    const fileRes = await deps.fetch(`${rawBase(env)}/${env.NEVERSINK_REPO}/${sha}/${encodePath(e.path)}`, {
      headers: { "user-agent": ghHeaders(env)["user-agent"] },
    });
    if (!fileRes.ok) {
      log("github_file_failed", { status: fileRes.status, path: e.path });
      return false; // the next cron (or the queued part) tries again; latest_sha is unchanged
    }
    await env.FILTERS.put(e.r2_key, await fileRes.arrayBuffer(), {
      httpMetadata: { contentType: "text/plain; charset=utf-8" },
    });
  }

  if (missing.length > perRun) {
    log("release_partial", { sha, stored: catalog.entries.length - missing.length + perRun, total: catalog.entries.length });
    await env.SYNC_QUEUE.send({ kind: "release_part", sha });
    return false;
  }

  // What changed, from NeverSink's CHANGELOG.md (a nice extra: a failure doesn't stop the release).
  try {
    const cl = await deps.fetch(`${rawBase(env)}/${env.NEVERSINK_REPO}/${sha}/CHANGELOG.md`, {
      headers: { "user-agent": ghHeaders(env)["user-agent"] },
    });
    if (cl.ok) {
      const sections = parseChangelog(await cl.text(), 3);
      await env.DB.prepare("UPDATE releases SET version = ?, changelog_json = ? WHERE sha = ?")
        .bind(sections[0] ? versionOf(sections[0].title) : null, JSON.stringify(sections), sha)
        .run();
    }
  } catch (e) {
    log("changelog_failed", { error: String(e) });
  }

  // Which filters changed in this release (for the "Updated" tags); look up unknown dates later.
  try {
    const rel = await env.DB.prepare("SELECT committed_at, version FROM releases WHERE sha = ?").bind(sha)
      .first<{ committed_at: number | null; version: string | null }>();
    if (await recordChanges(env, catalog, rel?.committed_at ?? null, rel?.version ?? null)) {
      await env.SYNC_QUEUE.send({ kind: "file_dates" });
    }
  } catch (e) {
    log("changes_failed", { error: String(e) });
  }

  // Last, so a half-stored release is never used.
  await setMeta(env, "latest_sha", sha);
  const etag = await getMeta(env, "pending_etag");
  if (etag) await setMeta(env, "github_etag", etag);
  await env.DB.prepare("DELETE FROM meta WHERE k IN ('pending_release', 'pending_etag')").run();
  log("release_stored", { sha, filters: catalog.entries.length });
  // Admin panel: import history of the NeverSink source.
  await logImport(env, deps, "neversink", "updated", sha.slice(0, 10), `New release stored (${catalog.entries.length} filters)`).catch(() => {});
  return true;
}

/** Publish date, version and changelog for a stored release (for releases stored before these existed). */
export async function fillReleaseInfo(env: Env, deps: Deps, sha: string): Promise<void> {
  const res = await deps.fetch(`${apiBase(env)}/repos/${env.NEVERSINK_REPO}/commits/${sha}`, { headers: ghHeaders(env) });
  let committedAt: number | null = null;
  if (res.ok) {
    const c = (await res.json()) as { commit?: { committer?: { date?: string } } };
    const t = Date.parse(c.commit?.committer?.date || "");
    if (Number.isFinite(t)) committedAt = Math.floor(t / 1000);
  }
  const cl = await deps.fetch(`${rawBase(env)}/${env.NEVERSINK_REPO}/${sha}/CHANGELOG.md`, {
    headers: { "user-agent": ghHeaders(env)["user-agent"] },
  });
  const sections = cl.ok ? parseChangelog(await cl.text(), 3) : [];
  await env.DB.prepare("UPDATE releases SET committed_at = COALESCE(?, committed_at), version = ?, changelog_json = ? WHERE sha = ?")
    .bind(committedAt, sections[0] ? versionOf(sections[0].title) : null, JSON.stringify(sections), sha)
    .run();
}

/** Keep the last `keep` releases in R2 and D1. */
export async function pruneReleases(env: Env, keep = 3): Promise<number> {
  const old = await env.DB.prepare("SELECT sha FROM releases ORDER BY detected_at DESC LIMIT -1 OFFSET ?")
    .bind(keep)
    .all<{ sha: string }>();
  for (const { sha } of old.results) {
    let cursor: string | undefined;
    do {
      const list = await env.FILTERS.list({ prefix: `filters/${sha}/`, cursor });
      if (list.objects.length) await env.FILTERS.delete(list.objects.map((o) => o.key));
      cursor = list.truncated ? list.cursor : undefined;
    } while (cursor);
    await env.DB.prepare("DELETE FROM releases WHERE sha = ?").bind(sha).run();
  }
  return old.results.length;
}
