/**
 * Browser side of "public data as files" (see mirror.ts): read a public API answer from its file
 * on the data address when there is one, and from the API otherwise. Used by the React pages and
 * the editor. Nothing here runs in the Worker.
 */
import { mirrorUrl } from "./mirror";

// This folder is also type-checked for the Worker, whose RequestInit has no "credentials".
const SAME_ORIGIN = { credentials: "same-origin" } as RequestInit;
const NO_COOKIES = { credentials: "omit" } as RequestInit;

/** /app/data/site.json: written when the site is built (cloud/src/prerender.ts), served without the Worker. */
export interface SiteJson {
  dataOrigin?: string | null;
  features?: { poeSync: boolean; turnstileSiteKey: string | null };
  updates?: { site: { updatedAt: string } | null; app: { version: string; publishedAt: string | null; url: string } | null };
  download?: { version: string; publishedAt?: string | null; files: Record<string, { name: string; size: number; url?: string }> } | null;
}

let site: Promise<SiteJson | null> | null = null;
/** Null when the file isn't there (local dev without a build): callers then ask the API. */
export const siteJson = (): Promise<SiteJson | null> =>
  (site ??= fetch("/app/data/site.json")
    .then((r) => (r.ok && (r.headers.get("content-type") || "").includes("json") ? (r.json() as Promise<SiteJson>) : null))
    .catch(() => null));

/** Set when the data address fails once (blocked, offline, not connected): the rest of the visit uses the API. */
let dataDown = false;

/** A public GET: the file when there is one and it answers, else the API as before. */
export async function publicFetch(path: string, viaApi: (path: string) => Promise<Response> = (p) => fetch(p, SAME_ORIGIN)): Promise<Response> {
  const url = dataDown ? null : mirrorUrl((await siteJson())?.dataOrigin, path);
  if (url) {
    try {
      const res = await fetch(url, NO_COOKIES);
      if (res.ok) return res;
      // 404: that one file isn't there yet (a base filter still being copied). Anything else: stop trying.
      if (res.status !== 404) dataDown = true;
    } catch {
      dataDown = true;
    }
  }
  return viaApi(path);
}
