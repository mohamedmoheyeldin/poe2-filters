/**
 * What every page needs to know about the site: which optional parts are on, when the site and the
 * desktop app last changed, and the app's downloads. It's one small file written when the site is
 * built (/app/data/site.json, cloud/src/prerender.ts) and served without running the Worker, so a
 * visit doesn't spend any of the daily Workers requests on it. If the file is missing (local dev
 * without a build) or a part of it is empty, callers ask the API as before.
 */
export interface Features { poeSync: boolean; turnstileSiteKey: string | null }
export interface Updates { site: { updatedAt: string } | null; app: { version: string; publishedAt: string | null; url: string } | null }
export interface DownloadInfo { version: string; publishedAt?: string | null; files: Record<string, { name: string; size: number }> }
interface SiteInfo { features?: Features; updates?: Updates; download?: DownloadInfo | null }

let info: Promise<SiteInfo | null> | null = null;
const siteInfo = (): Promise<SiteInfo | null> =>
  (info ??= fetch("/app/data/site.json")
    .then((r) => (r.ok && (r.headers.get("content-type") || "").includes("json") ? (r.json() as Promise<SiteInfo>) : null))
    .catch(() => null));

const fromApi = <T,>(path: string): Promise<T | null> =>
  fetch(path, { credentials: "same-origin" }).then((r) => (r.ok ? (r.json() as Promise<T>) : null)).catch(() => null);

let features: Promise<Features> | null = null;
export function getFeatures(): Promise<Features> {
  const none: Features = { poeSync: false, turnstileSiteKey: null };
  return (features ??= siteInfo().then(async (s) => s?.features ?? (await fromApi<Features>("/api/features")) ?? none));
}

let updates: Promise<Updates | null> | null = null;
export function getUpdates(): Promise<Updates | null> {
  return (updates ??= siteInfo().then((s) => (s?.updates?.app ? s.updates : fromApi<Updates>("/api/updates"))));
}

let download: Promise<DownloadInfo | null> | null = null;
/** The desktop app's newest version and files, or null when it can't be found out right now. */
export function getDownloadInfo(): Promise<DownloadInfo | null> {
  return (download ??= siteInfo().then((s) => s?.download ?? fromApi<DownloadInfo>("/download/info")));
}
