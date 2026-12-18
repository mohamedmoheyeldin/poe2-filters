/**
 * Copies the public API answers that are the same for every visitor into the public data bucket
 * (see shared/mirror.ts for the why). Runs after every scheduled job, about every 30 minutes.
 * Each file is the API's own answer, byte for byte, so pages can read either.
 */
import { getMeta, setMeta } from "./db/meta";
import { latestCatalog } from "./shared/catalog";
import { filterKey } from "./community/store";
import { filterTextKey, MIRRORED_PATHS, mirrorKey } from "./shared/mirror";
import type { Deps, Env } from "./types";
import { log } from "./util/log";
import { USAGE_CRON } from "./ops/usage";
import { DAILY_CRON } from "./sync/scheduler";

/** Browsers and Cloudflare's cache keep a file this long; the job rewrites them every half hour. */
const CACHE = "public, max-age=300";
/** Base files copied per run: each is a read and a write, and a run may make 50 requests in all. */
const BASES_PER_RUN = 8;
/** Filter files copied per run (a read and a write each), then it queues itself again. */
const TEXTS_PER_RUN = 20;

type Handle = (req: Request, env: Env, deps: Deps) => Promise<Response>;

async function copy(env: Env, deps: Deps, handle: Handle, path: string): Promise<boolean> {
  const key = mirrorKey(path);
  if (!key || !env.PUBLIC_DATA) return false;
  // "x-mirror" keeps the answer out of the Worker's own short cache, so the file is never a stale copy.
  const res = await handle(new Request(`https://mirror.invalid${path}`, { headers: { "x-mirror": "1" } }), env, deps);
  if (!res.ok || !res.body) return false;
  await env.PUBLIC_DATA.put(key, await res.arrayBuffer(), {
    httpMetadata: { contentType: res.headers.get("content-type") ?? "application/json; charset=utf-8", cacheControl: CACHE },
  });
  return true;
}

/**
 * One part of the copy, run from the queue so each part has its own request budget:
 *   "api"   the answers that change through the day (top lists, the default list, pictures, catalog)
 *   "bases" the base files, which only change with the site's rules: a few per run, then it
 *           queues itself again until all are there. Until a file is there the pages use the API.
 */
export async function mirrorPublicData(env: Env, deps: Deps, handle: Handle, part: "api" | "bases" | "texts"): Promise<void> {
  if (!env.PUBLIC_DATA) return;
  let done = 0;
  if (part === "texts") {
    done = await mirrorFilterTexts(env);
  } else if (part === "api") {
    for (const path of MIRRORED_PATHS) {
      if (await copy(env, deps, handle, path).catch((e) => (log("mirror_failed", { path, error: String(e) }), false))) done++;
    }
  } else {
    const catalog = latestCatalog(env);
    const mark = await getMeta(env, "mirror_bases");
    const [sha, n] = (mark ?? "").split("|");
    let at = sha === catalog.sha ? Number(n) || 0 : 0;
    const entries = catalog.entries;
    if (at === 0) {
      // A new version of the bases: delete copies of bases that no longer exist (older versions
      // kept one per color style of the retired base filter).
      const keep = new Set(entries.map((e) => mirrorKey(`/api/editor/base?level=${e.level}&style=${e.style}`)));
      const baseKey = mirrorKey("/api/editor/base?level=0&style=NORMAL") ?? "";
      const prefix = baseKey.slice(0, baseKey.lastIndexOf("/") + 1);
      if (prefix) {
        const list = await env.PUBLIC_DATA.list({ prefix });
        const gone = list.objects.map((o) => o.key).filter((k) => !keep.has(k));
        if (gone.length) await env.PUBLIC_DATA.delete(gone);
      }
    }
    const stop = Math.min(entries.length, at + BASES_PER_RUN);
    for (; at < stop; at++) {
      const e = entries[at];
      if (!(await copy(env, deps, handle, `/api/editor/base?level=${e.level}&style=${e.style}`).catch(() => false))) break;
      done++;
    }
    if (mark !== `${catalog.sha}|${at}`) await setMeta(env, "mirror_bases", `${catalog.sha}|${at}`);
    if (done > 0 && at < entries.length) await env.SYNC_QUEUE.send({ kind: "mirror", part: "bases" }, { delaySeconds: 5 });
  }
  log("mirror_done", { part, files: done });
}

/**
 * "texts": every listed filter's file, for downloads when the Worker can't answer (shared/mirror.ts).
 * The meta row "mirror_texts" remembers which copy of each filter is in the bucket, so a run only
 * copies what changed and deletes files of filters that are gone. Returns how many files changed.
 */
export async function mirrorFilterTexts(env: Env): Promise<number> {
  const bucket = env.PUBLIC_DATA;
  if (!bucket) return 0;
  // Read before the list: a filter that changes during this run makes the next run copy again.
  const sig = await textsSignature(env);
  const { results } = await env.DB.prepare("SELECT id, version, text_key FROM filters WHERE status NOT IN ('removed', 'hidden')")
    .all<{ id: string; version: string; text_key: string | null }>();
  const want = new Map(results.map((r) => [String(r.id), r.text_key ? String(r.text_key) : filterKey(String(r.id), String(r.version))]));
  let have: Record<string, string> = {};
  try { have = JSON.parse((await getMeta(env, "mirror_texts")) ?? "{}") as Record<string, string>; } catch { have = {}; }
  const before = JSON.stringify(have);

  // Each read, write or delete is one request; a run stops at the budget and queues the rest.
  let budget = TEXTS_PER_RUN * 2;
  let changed = 0;
  for (const id of Object.keys(have)) {
    if (budget <= 0) break;
    if (want.has(id)) continue;
    const key = filterTextKey(id);
    if (key) { await bucket.delete(key); budget--; }
    delete have[id];
    changed++;
  }
  // A file that wasn't in storage last time ("?" mark) is tried again after everything else.
  const todo = [...want].filter(([id, src]) => have[id] !== src).sort(([a], [b]) => Number(have[a]?.startsWith("?") ?? false) - Number(have[b]?.startsWith("?") ?? false));
  let left = 0;
  for (const [id, src] of todo) {
    const key = filterTextKey(id);
    if (!key) continue;
    // Out of budget: what's left is queued, except files already known to be missing from storage
    // (tried again on the daily run), which would otherwise keep the copies from ever counting as done.
    if (budget < 2) {
      if (!have[id]?.startsWith("?")) left++;
      continue;
    }
    const obj = await env.FILTERS.get(src);
    budget--;
    if (!obj) { have[id] = `?${src}`; continue; }
    await bucket.put(key, await obj.arrayBuffer(), { httpMetadata: { contentType: "text/plain; charset=utf-8", cacheControl: CACHE } });
    budget--;
    have[id] = src;
    changed++;
  }
  if (JSON.stringify(have) !== before) await setMeta(env, "mirror_texts", JSON.stringify(have));
  // Only a run that got through every file marks the copies current. Until then (a failed copy, a
  // run that stopped at its budget) every half-hourly run queues the texts again.
  if (left === 0) await setMeta(env, "mirror_texts_done", sig);
  // More to copy: carry on in a few seconds with a fresh request budget (only while it's getting somewhere).
  if (left > 0 && changed > 0) await env.SYNC_QUEUE.send({ kind: "mirror", part: "texts" }, { delaySeconds: 5 });
  return changed;
}

/**
 * Called by the scheduled jobs. Each queue message costs 3 of the free plan's 10,000 operations a
 * day, so only the parts with work to do are queued:
 *   "api"   on the half-hourly run (top lists and the default list change through the day)
 *   "bases" only until every base file of the current rules is in the bucket
 *   "texts" when a listed filter was added, changed or taken down, until a run has copied them all,
 *           and once a day regardless
 * The hourly usage check queues nothing.
 */
export async function queueMirror(env: Env, cron?: string): Promise<void> {
  if (!env.PUBLIC_DATA || cron === USAGE_CRON) return;
  const parts: ("api" | "bases" | "texts")[] = ["api"];
  const catalog = latestCatalog(env);
  if ((await getMeta(env, "mirror_bases")) !== `${catalog.sha}|${catalog.entries.length}`) parts.push("bases");
  if (cron === DAILY_CRON || (await getMeta(env, "mirror_texts_done")) !== (await textsSignature(env))) parts.push("texts");
  await env.SYNC_QUEUE.sendBatch(parts.map((part) => ({ body: { kind: "mirror" as const, part } })));
}

/** Changes whenever a filter file the bucket keeps a copy of is added, rebuilt or taken down. */
async function textsSignature(env: Env): Promise<string> {
  const r = await env.DB.prepare("SELECT COUNT(*) AS n, MAX(updated_at) AS at FROM filters WHERE status NOT IN ('removed', 'hidden')")
    .first<{ n: number; at: number | null }>();
  return `${r?.n ?? 0}|${r?.at ?? 0}`;
}
