/**
 * Public data as files. A few API answers are the same for every visitor and change at most every
 * half hour: the top lists, the default /filters list, the item pictures, NeverSink's catalog and
 * his base filters. The scheduled job copies them into a public storage bucket (src/publicdata.ts)
 * that Cloudflare serves from its cache on its own address (DATA_ORIGIN, e.g. data.poe2filters.com)
 * without running the Worker, so reading them doesn't count against the Workers Free plan's
 * 100,000 requests a day. The pages read the file first and ask the API only if that fails.
 * This module is shared by the Worker, the React pages and the editor, so all three agree on
 * which API paths have a file and what it's called.
 */

/** The folder inside the bucket. A new shape of data gets a new folder, so old pages keep working. */
const ROOT = "v1";

/** The file for a public GET API path (with its query), or null when that path has no file. */
export function mirrorKey(pathAndQuery: string): string | null {
  const [path, query = ""] = pathAndQuery.split("?");
  const q = new URLSearchParams(query);
  const only = (...allowed: string[]) => [...q.keys()].every((k) => allowed.includes(k));
  if (path === "/api/charts" && only()) return `${ROOT}/charts.json`;
  if (path === "/api/icons" && only()) return `${ROOT}/icons.json`;
  if (path === "/api/catalog" && only()) return `${ROOT}/catalog.json`;
  if (path === "/api/prices" && only()) return `${ROOT}/prices.json`;
  if (path === "/api/filters" && only("kind", "sort", "page")) {
    // Only the list a new visitor sees first: filters, in the default order, first page.
    const first = (q.get("kind") ?? "filter") === "filter" && (q.get("sort") ?? "top") === "top" && (q.get("page") ?? "0") === "0";
    return first ? `${ROOT}/filters.json` : null;
  }
  if (path === "/api/editor/base" && only("level", "style")) {
    const level = q.get("level") ?? "";
    const style = (q.get("style") || "NORMAL").toUpperCase();
    return /^\d$/.test(level) && /^[A-Z]{3,20}$/.test(style) ? `${ROOT}/base/${level}-${style}.filter` : null;
  }
  return null;
}

/** The API paths copied on every scheduled run (NeverSink's base filters are added per release). */
export const MIRRORED_PATHS = ["/api/charts", "/api/icons", "/api/catalog", "/api/filters?kind=filter", "/api/prices"];

/** Where a file is read from, or null when there's no public data address or no file for the path. */
export function mirrorUrl(dataOrigin: string | null | undefined, pathAndQuery: string): string | null {
  const key = dataOrigin ? mirrorKey(pathAndQuery) : null;
  return key ? `${dataOrigin!.replace(/\/$/, "")}/${key}` : null;
}

/**
 * Every listed filter's file (site starters, NeverSink's, players'), copied into the bucket so a
 * download still works when the Worker can't answer (the free plan's daily limit is used up).
 * Downloads ask the Worker first, which counts them; the file is only the fallback.
 */
export const filterTextKey = (id: string): string | null => (/^[\w-]{1,80}$/.test(id) ? `${ROOT}/text/${id}.filter` : null);

/** Where a filter's fallback file is read from, or null without a public data address. */
export function filterTextUrl(dataOrigin: string | null | undefined, id: string): string | null {
  const key = dataOrigin ? filterTextKey(id) : null;
  return key ? `${dataOrigin!.replace(/\/$/, "")}/${key}` : null;
}
