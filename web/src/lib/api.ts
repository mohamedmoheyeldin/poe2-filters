/** Talking to the Worker API from the React pages: JSON, sign-in state, CSRF for changes. */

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

let mePromise: Promise<Me | null> | null = null;
export function getMe(): Promise<Me | null> {
  mePromise ??= fetch("/api/me", { credentials: "same-origin" })
    .then((r) => (r.ok ? (r.json() as Promise<Me>) : null))
    .catch(() => null);
  return mePromise;
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {};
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
