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

/** Optional parts of the site, set on the server. poeSync: pathofexile.com sign-in (parked until GGG approves). */
/** turnstileSiteKey: Cloudflare Turnstile robot check (null when it isn't set up). */
export interface Features { poeSync: boolean; turnstileSiteKey: string | null }
let featuresPromise: Promise<Features> | null = null;
export function getFeatures(): Promise<Features> {
  const none: Features = { poeSync: false, turnstileSiteKey: null };
  featuresPromise ??= fetch("/api/features", { credentials: "same-origin" })
    .then((r) => (r.ok ? (r.json() as Promise<Features>) : none))
    .catch(() => none);
  return featuresPromise;
}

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
    res = await fetch(path, { method: opts.method ?? "GET", headers, credentials: "same-origin", body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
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
