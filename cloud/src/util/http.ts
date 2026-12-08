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
export function withSecurityHeaders(res: Response, frameable = false, turnstile = false): Response {
  const r = new Response(res.body, res);
  const h = r.headers;
  const cf = turnstile ? " https://challenges.cloudflare.com" : "";
  const analytics = " https://static.cloudflareinsights.com";
  h.set(
    "content-security-policy",
    `default-src 'self'; script-src 'self'${analytics}${cf}; frame-src 'self'${cf}; style-src 'self'; img-src 'self' data: https://web.poecdn.com; connect-src 'self' https://cloudflareinsights.com; ` +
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
