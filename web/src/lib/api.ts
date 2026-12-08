/** Talking to the Worker API from the React pages: JSON, publisher key, sign-in state (parked), CSRF. */
import { savedPublisher } from "./publisher";

export interface Me {
  account_name: string;
  csrf?: string;
  demo?: boolean;
}

export class ApiError extends Error {
  status: number;
  code: string;
  data: unknown;
  constructor(status: number, code: string, message: string, data: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export { getFeatures, type Features } from "./site-info";
import { getFeatures, publicFetch } from "./site-info";

let mePromise: Promise<Me | null> | null = null;
/** The signed-in account, or null (always null while pathofexile.com sign-in is parked). */
export function getMe(): Promise<Me | null> {
  mePromise ??= getFeatures().then(async (f) => {
    if (!f.poeSync) return null;
    const r = await fetch("/api/me", { credentials: "same-origin" }).catch(() => null);
    return r?.ok ? ((await r.json()) as Me) : null;
  });
  return mePromise;
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown; key?: string | null } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  // The publisher key goes with every API call from this site (it's what makes a filter "yours").
  const key = opts.key === undefined ? savedPublisher()?.key : opts.key;
  if (key && path.startsWith("/api/")) headers["x-publisher-key"] = key;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.method && opts.method !== "GET") {
    const me = await getMe();
    if (me?.csrf) headers["x-csrf-token"] = me.csrf;
  }
  let res: Response;
  try {
    const viaApi = (p: string) => fetch(p, { method: opts.method ?? "GET", headers, credentials: "same-origin", body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
    // Plain reads go through publicFetch: answers that are the same for everyone come from a file
    // on the data address, without running the Worker (shared/mirror.ts).
    res = (opts.method ?? "GET") === "GET" && opts.body === undefined ? await publicFetch(path, viaApi) : await viaApi(path);
  } catch {
    throw new ApiError(0, "offline", "Can't reach poe2filters.com. Check your connection and try again.", null);
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: { code: string; message: string } };
  if (!res.ok) throw new ApiError(res.status, data.error?.code ?? "error", data.error?.message ?? `Something went wrong (${res.status}). Try again in a minute.`, data);
  return data;
}

export async function apiText(path: string): Promise<string> {
  const res = await fetch(path, { credentials: "same-origin" });
  if (!res.ok) throw new ApiError(res.status, "error", "Couldn't load the filter file", null);
  return res.text();
}

export const filterHref = (f: { slug: string; id: string }) => `/f/${encodeURIComponent(f.id)}`;
