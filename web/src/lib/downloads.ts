/**
 * Downloads that keep working when the Worker can't answer, for example when the Workers Free
 * plan's 100,000 requests for the day are used up (docs/FREE-PLAN.md).
 *
 * Filters: the Worker answers first, because that counts the download. If it fails, the copy in
 * the public data bucket is used (shared/mirror.ts filterTextKey, written by the scheduled job).
 * The desktop app: the file comes straight from GitHub and the Worker is only told about it.
 */
import { filterTextUrl } from "@shared/mirror";
import { siteJson } from "@shared/public-fetch";
import { fileName, saveFile } from "./filter-build";
import type { DownloadInfo } from "./site-info";
import { noteAnswer } from "./busy";

const FAILED = "The filter file didn't load. Try again in a minute.";

/** A listed filter's text: from the Worker (counted), else from the public data bucket. */
export async function filterText(id: string): Promise<string> {
  try {
    const res = noteAnswer(await fetch(`/download/filter/${encodeURIComponent(id)}`, { credentials: "same-origin" }));
    // Cloudflare's own error pages are HTML; a filter file never is.
    if (res.ok && !(res.headers.get("content-type") ?? "").includes("text/html")) return await res.text();
  } catch {
    // Offline or blocked: try the copy below.
  }
  const url = filterTextUrl((await siteJson())?.dataOrigin, id);
  if (url) {
    const res = await fetch(url, { credentials: "omit" }).catch(() => null);
    if (res?.ok) return res.text();
  }
  throw new Error(FAILED);
}

/** Downloads a listed filter as "<name>.filter". */
export async function downloadFilter(id: string, name: string): Promise<void> {
  saveFile(fileName(name), await filterText(id));
}

/** Where a desktop app download button points: the file on GitHub when it's known, else the Worker. */
export const appDownloadHref = (dl: DownloadInfo | null | undefined, kind: string): string => dl?.files[kind]?.url ?? `/download/${kind}`;

/** Counts a desktop app download that goes straight to GitHub. Never holds up the download. */
export function countAppDownload(dl: DownloadInfo | null | undefined, kind: string): void {
  if (!dl?.files[kind]?.url) return; // the Worker serves (and counts) it itself
  void fetch(`/download/${kind}?count=1`, { credentials: "omit", keepalive: true }).catch(() => {});
}
