import type { Env } from "../types";

export function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export function apiError(status: number, code: string, message: string, headers: HeadersInit = {}): Response {
  return json({ error: { code, message } }, status, headers);
}

export function publicOrigin(env: Env, req: Request): string {
  return (env.PUBLIC_ORIGIN || new URL(req.url).origin).replace(/\/$/, "");
}

/** Strict security headers for every response (spec §11). No third-party anything. */
/** `frameable`: pages under /embed/ may be shown in a frame on this same site (never elsewhere). */
export function withSecurityHeaders(res: Response, frameable = false): Response {
  const r = new Response(res.body, res);
  const h = r.headers;
  h.set(
    "content-security-policy",
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; " +
      `font-src 'self'; frame-ancestors ${frameable ? "'self'" : "'none'"}; base-uri 'none'; form-action 'self'; object-src 'none'`,
  );
  h.set("strict-transport-security", "max-age=31536000; includeSubDomains");
  h.set("x-content-type-options", "nosniff");
  h.set("referrer-policy", "no-referrer");
  h.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
  h.set("cross-origin-opener-policy", "same-origin");
  return r;
}

export function clientIp(req: Request): string {
  return req.headers.get("cf-connecting-ip") || "local";
}
