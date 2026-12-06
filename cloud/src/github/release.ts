/**
 * NeverSink release detection (spec §6.1). Runs from the 30-minute cron.
 * 1. Latest commit of `main` with If-None-Match (304 = nothing to do, costs no rate limit).
 * 2. New SHA: read the tree, build the catalog.
 * 3. Store every filter in R2 once, write the `releases` row, and only then `meta.latest_sha`.
 */
import { getMeta, setMeta } from "../db/meta";
import { nowSec, type Deps, type Env } from "../types";
import { log } from "../util/log";
import { buildCatalog, type Catalog } from "./catalog";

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
  const commit = (await res.json()) as { sha: string };
  const newEtag = res.headers.get("etag");
  const current = await getMeta(env, "latest_sha");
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

  // Download each file once; every user's sync reuses it.
  for (const e of catalog.entries) {
    const fileRes = await deps.fetch(`${rawBase(env)}/${env.NEVERSINK_REPO}/${commit.sha}/${encodePath(e.path)}`, {
      headers: { "user-agent": ghHeaders(env)["user-agent"] },
    });
    if (!fileRes.ok) {
      log("github_file_failed", { status: fileRes.status, path: e.path });
      return null; // try again on the next cron; latest_sha is unchanged
    }
    await env.FILTERS.put(e.r2_key, await fileRes.text(), {
      httpMetadata: { contentType: "text/plain; charset=utf-8" },
    });
  }

  await env.DB.prepare("INSERT OR REPLACE INTO releases (sha, detected_at, catalog_json) VALUES (?, ?, ?)")
    .bind(commit.sha, nowSec(deps), JSON.stringify(catalog))
    .run();
  // Last, so a half-stored release is never used.
  await setMeta(env, "latest_sha", commit.sha);
  if (newEtag) await setMeta(env, "github_etag", newEtag);
  log("release_stored", { sha: commit.sha, filters: catalog.entries.length });
  return commit.sha;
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
