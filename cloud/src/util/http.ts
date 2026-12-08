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

/** Strict security headers for every response (spec §11). The only outside scripts allowed are Cloudflare's own:
 *  Web Analytics (cookieless visit counts; the beacon loads from static.cloudflareinsights.com and reports to
 *  this site's /cdn-cgi/rum, or to cloudflareinsights.com if it's ever added by hand) and Turnstile below. */
/** `frameable`: pages under /embed/ may be shown in a frame on this same site (never elsewhere). */
/** `turnstile`: Cloudflare Turnstile is set up (TURNSTILE_SITE_KEY), so its script and frame may load. */
/** The Content-Security-Policy string (also written into public/_headers for pre-built pages: src/prerender.ts). */
/** `dataOrigin`: the public data bucket's address (DATA_ORIGIN), which pages may read from. */
export function csp(frameable = false, turnstile = false, dataOrigin?: string): string {
  const data = dataOrigin && /^https:\/\/[a-z0-9.-]+$/.test(dataOrigin) ? ` ${dataOrigin}` : "";
  const cf = turnstile ? " https://challenges.cloudflare.com" : "";
  const analytics = " https://static.cloudflareinsights.com";
  return (
    `default-src 'self'; script-src 'self'${analytics}${cf}; frame-src 'self'${cf}; style-src 'self'; img-src 'self' data: https://web.poecdn.com; connect-src 'self' https://cloudflareinsights.com${data}; ` +
    `font-src 'self'; frame-ancestors ${frameable ? "'self'" : "'none'"}; base-uri 'none'; form-action 'self'; object-src 'none'`
  );
}

/** The other security headers every response carries. */
export const SECURITY_HEADERS: Record<string, string> = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "cross-origin-opener-policy": "same-origin",
};

export function withSecurityHeaders(res: Response, frameable = false, turnstile = false, dataOrigin?: string): Response {
  const r = new Response(res.body, res);
  const h = r.headers;
  h.set("content-security-policy", csp(frameable, turnstile, dataOrigin));
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) h.set(k, v);
  return r;
}

export function clientIp(req: Request): string {
  return req.headers.get("cf-connecting-ip") || "local";
}
