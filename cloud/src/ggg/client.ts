/**
 * HTTP to GGG. Every request goes through the throttle and carries the mandatory
 * User-Agent `OAuth <clientId>/<version> (contact: <email>)` (spec §2.7).
 * Errors are branched on `error.code`, never on the message.
 */
import type { Deps, Env } from "../types";
import { afterCall, beforeCall } from "./ratelimit";

export const gggApiBase = (env: Env) => (env.GGG_API_BASE || "https://api.pathofexile.com").replace(/\/$/, "");
export const gggOAuthBase = (env: Env) => (env.GGG_OAUTH_BASE || "https://www.pathofexile.com/oauth").replace(/\/$/, "");

export function userAgent(env: Env): string {
  return `OAuth ${env.GGG_CLIENT_ID}/${env.APP_VERSION} (contact: ${env.GGG_CONTACT})`;
}

export class GggError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    public readonly retryAfter: number | null,
  ) {
    super(`GGG ${status} ${code}`);
  }
}

export interface GggResponse<T> {
  status: number;
  body: T;
}

async function readError(res: Response): Promise<GggError> {
  let code = String(res.status);
  try {
    const b = (await res.json()) as { error?: { code?: unknown } | string };
    if (b && typeof b.error === "object" && b.error && b.error.code != null) code = String(b.error.code);
    else if (typeof b.error === "string") code = b.error; // OAuth errors: {"error": "invalid_grant"}
  } catch {
    /* no JSON body */
  }
  const ra = res.headers.get("retry-after");
  return new GggError(res.status, code, ra ? Number(ra) : null);
}

/** Call GGG's API with a bearer token. Throws GggError for any non-2xx. */
export async function gggApi<T>(
  env: Env,
  deps: Deps,
  opts: { method: "GET" | "POST"; path: string; token: string; body?: unknown; policyKey: string },
): Promise<GggResponse<T>> {
  await beforeCall(env, deps, opts.policyKey);
  const res = await deps.fetch(gggApiBase(env) + opts.path, {
    method: opts.method,
    headers: {
      "user-agent": userAgent(env),
      authorization: `Bearer ${opts.token}`,
      accept: "application/json",
      ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  await afterCall(env, deps, opts.policyKey, res);
  if (!res.ok) throw await readError(res);
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : {}) as T };
}

/** POST a form to GGG's OAuth token endpoint (also throttled). */
export async function gggTokenRequest<T>(env: Env, deps: Deps, form: Record<string, string>): Promise<T> {
  await beforeCall(env, deps, "oauth");
  const res = await deps.fetch(`${gggOAuthBase(env)}/token`, {
    method: "POST",
    headers: { "user-agent": userAgent(env), "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams(form).toString(),
  });
  await afterCall(env, deps, "oauth", res);
  if (!res.ok) throw await readError(res);
  return (await res.json()) as T;
}
