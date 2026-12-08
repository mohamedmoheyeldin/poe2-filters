/**
 * Copies the public API answers that are the same for every visitor into the public data bucket
 * (see shared/mirror.ts for the why). Runs after every scheduled job, about every 30 minutes.
 * Each file is the API's own answer, byte for byte, so pages can read either.
 */
import { getMeta, setMeta } from "./db/meta";
import { latestCatalog } from "./github/release";
import { MIRRORED_PATHS, mirrorKey } from "./shared/mirror";
import type { Deps, Env } from "./types";
import { log } from "./util/log";

/** Browsers and Cloudflare's cache keep a file this long; the job rewrites them every half hour. */
const CACHE = "public, max-age=300";
/** NeverSink's base filters copied per run: each is a read and a write, and a run may make 50 requests in all. */
const BASES_PER_RUN = 8;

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
 *   "bases" NeverSink's base filters, which only change with a release: a few per run, then it
 *           queues itself again until all are there. Until a file is there the pages use the API.
 */
export async function mirrorPublicData(env: Env, deps: Deps, handle: Handle, part: "api" | "bases"): Promise<void> {
  if (!env.PUBLIC_DATA) return;
  let done = 0;
  if (part === "api") {
    for (const path of MIRRORED_PATHS) {
      if (await copy(env, deps, handle, path).catch((e) => (log("mirror_failed", { path, error: String(e) }), false))) done++;
    }
  } else {
    const catalog = await latestCatalog(env);
    if (!catalog) return;
    const mark = await getMeta(env, "mirror_bases");
    const [sha, n] = (mark ?? "").split("|");
    let at = sha === catalog.sha ? Number(n) || 0 : 0;
    // The Normal style first: it's what the home page and almost every filter is built on.
    const entries = [...catalog.entries].sort((a, b) => Number(b.style === "NORMAL") - Number(a.style === "NORMAL"));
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

/** Called by the scheduled job: queue both parts. */
export async function queueMirror(env: Env): Promise<void> {
  if (!env.PUBLIC_DATA) return;
  await env.SYNC_QUEUE.sendBatch([{ body: { kind: "mirror", part: "api" } }, { body: { kind: "mirror", part: "bases" } }]);
}
