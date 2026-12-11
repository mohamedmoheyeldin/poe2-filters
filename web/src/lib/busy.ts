/**
 * "The site is busy" state for the React pages. Set when the Worker can't answer: the Workers Free
 * plan's 100,000 requests for the day are used up (Cloudflare answers 429 or its own error page,
 * code 1027), or Cloudflare can't reach it (502 to 504, 520 to 530). The pre-built pages, the
 * filter files and the desktop app downloads don't need the Worker, so they keep working; the
 * site shell shows a calm note that search and a few extras are back soon (docs/FREE-PLAN.md).
 */

type Listener = (busy: boolean) => void;
let busy = false;
const listeners = new Set<Listener>();

/** True for an answer that means "the Worker isn't answering right now", not "this request was wrong". */
export function isBusyAnswer(res: Pick<Response, "status" | "headers">, apiPath = true): boolean {
  const s = res.status;
  if (s === 429 || s === 502 || s === 503 || s === 504 || (s >= 520 && s <= 530)) return true;
  // The API always answers JSON or a filter file. Cloudflare's own error pages are HTML.
  return apiPath && s >= 400 && (res.headers.get("content-type") ?? "").includes("text/html");
}

/** Remember that the Worker didn't answer, once per visit. */
export function markBusy(): void {
  if (busy) return;
  busy = true;
  for (const l of listeners) l(true);
}

/** Looks at an API answer and marks the site busy when it's one of those. Returns the answer. */
export function noteAnswer<R extends Pick<Response, "status" | "headers">>(res: R): R {
  if (isBusyAnswer(res)) markBusy();
  return res;
}

export const isBusy = (): boolean => busy;

/** Calls `fn` now and on every change; returns the unsubscribe. */
export function onBusy(fn: Listener): () => void {
  listeners.add(fn);
  fn(busy);
  return () => {
    listeners.delete(fn);
  };
}
