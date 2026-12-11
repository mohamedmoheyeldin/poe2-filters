import { handleApi } from "./routes/api";
import { handleOAuth } from "./routes/oauth";
import { runQueueBatch } from "./sync/job";
import { queueMirror } from "./publicdata";
import { runScheduled } from "./sync/scheduler";
import { realDeps, type Deps, type Env, type QueueMessage } from "./types";
import { betaCookie, betaOn, checkPass, gatePage, passForCode, passFromRequest } from "./util/beta";
import { apiError, clientIp, json, withSecurityHeaders } from "./util/http";
import { log } from "./util/log";

/** pathofexile.com sign-in and account sync (parked until GGG approves). */
export const poeSyncOn = (env: Env) => env.FEATURE_POE_SYNC === "on";
import { demoDeps, demoEnv, demoOn, handleDemo } from "./demo/ggg";
import { handleDownload, updatesInfo } from "./routes/download";
import { downloadFilter } from "./community/routes";
import { authenticate } from "./db/sessions";
import { changelogFeed } from "./changelog-feed";
import { pageMeta, robots, sitemap, withPageMeta } from "./seo";

/** Every request: API and OAuth routes, otherwise the static website. */
export async function handleFetch(req: Request, env: Env, deps: Deps): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  const alias = aliasRedirect(url, env);
  if (alias) return withSecurityHeaders(alias);
  let res: Response;
  try {
    // /beta also works with the gate off: admins unlock the admin panel with their tester code there.
    const gate = betaOn(env) || path === "/beta" || path === "/api/beta" ? await betaGate(req, env, path) : null;
    if (gate instanceof Response) res = gate;
    else if (!poeSyncOn(env) && (path.startsWith("/oauth/") || path.startsWith("/demo/"))) res = apiError(404, "not_found", "Not found");
    // The account sync dashboard only exists while sign-in is on; otherwise it's an unknown page.
    else if (!poeSyncOn(env) && /^\/dashboard(?:\.html|\.js)?\/?$/.test(path)) {
      const app = await env.ASSETS.fetch(new Request(new URL("/app/", req.url), req));
      res = new Response(app.ok ? app.body : "Not found", { status: 404, headers: app.ok ? app.headers : { "content-type": "text/plain; charset=utf-8" } });
    }
    else if (path === "/api/updates" && req.method === "GET") res = await updatesInfo(env, deps);
    else if (path === "/api/features") res = json({ poeSync: poeSyncOn(env), turnstileSiteKey: env.TURNSTILE_SITE_KEY || null }, 200, { "cache-control": "public, max-age=300" });
    else if (path.startsWith("/demo/") && demoOn(env)) res = await handleDemo(req, env, deps);
    else if (path.startsWith("/download/filter/") && req.method === "GET") res = await downloadFilter(req, env, deps, path.slice("/download/filter/".length), await authenticate(req, env, deps));
    else if (path.startsWith("/download/") && req.method === "GET") res = await handleDownload(req, env, deps);
    // Pages of the retired publishing feature (docs/RETIRED-PUBLISHING.md): to the filters.
    else if (RETIRED_PAGES.test(path)) res = Response.redirect(new URL("/filters", url.origin).toString(), 301);
    // The Adaptive Filtering page's earlier addresses (Auto Strictness, then LootSync).
    else if (/^\/(?:(?:pt|es|de|ru|ko)\/)?(?:auto-strictness|lootsync)\/?$/.test(path)) res = Response.redirect(new URL(path.replace(/(?:auto-strictness|lootsync)\/?$/, "adaptive"), url.origin).toString(), 301);
    // The licenses, in full, live in the repository (LICENSING.md); the footer and the app link here.
    else if (path === "/licensing" && req.method === "GET") res = Response.redirect("https://github.com/mohamedmoheyeldin/poe2-filters/blob/main/LICENSING.md", 302);
    else if (path === "/robots.txt" && req.method === "GET") res = robots(env, url.origin);
    else if (path === "/sitemap.xml" && req.method === "GET") res = await sitemap(env, url.origin);
    else if (path === "/changelog.xml" && req.method === "GET") res = changelogFeed(env, url.origin);
    else if (path.startsWith("/api/")) res = await handleApi(req, env, deps);
    else if (path.startsWith("/oauth/")) res = await handleOAuth(req, env, deps);
    else if (REACT_ROUTES.test(path) && req.method === "GET") {
      // The React app (web/ build). If it isn't built (e.g. tests), fall back to the static page.
      res = await env.ASSETS.fetch(new Request(new URL("/app/", req.url), req));
      if (res.status === 404) res = await env.ASSETS.fetch(req);
      // A filter page whose filter doesn't exist (or was a player's, retired with publishing): same
      // page, but a real 404 so search engines don't index empty pages.
      else if (res.ok && /^\/f\//.test(path) && !(await pageMeta(env, path))) res = new Response(res.body, { status: 404, headers: res.headers });
    }
    else {
      res = await env.ASSETS.fetch(req);
      // Unknown page: the site's own "Page not found" (same header and footer), still a 404.
      if (res.status === 404 && req.method === "GET" && (req.headers.get("accept") || "").includes("text/html")) {
        const app = await env.ASSETS.fetch(new Request(new URL("/app/", req.url), req));
        if (app.ok) res = new Response(app.body, { status: 404, headers: app.headers });
      }
    }
    // Page title, description and share cards for crawlers and chat apps (cloud/src/seo.ts).
    if (req.method === "GET" && (res.status === 200 || res.status === 404)) res = await withPageMeta(res, env, path, url.origin);
    if (typeof gate === "string") {
      res = new Response(res.body, res);
      res.headers.append("set-cookie", gate);
    }
  } catch (e) {
    log("request_failed", { path, error: String(e) });
    res = apiError(500, "internal", "Something went wrong");
  }
  const out = withSecurityHeaders(res, path.startsWith("/embed/"), !!env.TURNSTILE_SITE_KEY, env.DATA_ORIGIN);
  // Not on a local dev server (wrangler dev), where files change without changing names.
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  const longCache = req.method === "GET" && out.status === 200 && !local ? staticCache(path) : null;
  if (longCache) out.headers.set("cache-control", longCache);
  const isPublic = OPEN.has(path) || OPEN_PREFIXES.some((p) => path.startsWith(p));
  if (betaOn(env) && !isPublic) out.headers.set("x-robots-tag", "noindex, nofollow");
  return out;
}

/** Browser caching for static files that rarely change. Everything else keeps the assets default
 *  (revalidate each time), so a deploy shows up at once for pages, site.css, home.js and editor.js. */
export function staticCache(path: string): string | null {
  // The React build's files carry a content hash in their name (vite, e.g. index-B1x2_yZ9.js): a new
  // build means a new name, so they can be kept for a year. (Local watch builds use plain names; local
  // dev is skipped by the caller.)
  if (/^\/app\/assets\/.+-[A-Za-z0-9_-]{8}\.[a-z0-9]+$/.test(path)) return "public, max-age=31536000, immutable";
  // Fonts and pictures: kept a day, then refreshed in the background for a week.
  if (/^\/(fonts|img)\/.+\.(woff2|png|jpe?g|webp|avif|svg|gif|ico)$/.test(path) || path === "/favicon.ico") {
    return "public, max-age=86400, stale-while-revalidate=604800";
  }
  return null;
}

/** www and misspelled domains: permanent redirect to the one public address. */
function aliasRedirect(url: URL, env: Env): Response | null {
  if (!env.PUBLIC_ORIGIN) return null;
  const canonical = new URL(env.PUBLIC_ORIGIN);
  if (url.host === canonical.host) return null;
  const aliases = (env.ALIAS_HOSTS || "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (!aliases.includes(url.host.toLowerCase())) return null;
  return new Response(null, { status: 301, headers: { location: canonical.origin + url.pathname + url.search } });
}

/**
 * Paths anyone may load while the beta gate is on: the health check, the stylesheet, and the
 * privacy and terms pages (GGG's reviewers and players should be able to read them). Nothing
 * of cloud sync itself is open.
 */
/** Pages rendered by the React app (web/, built into public/app). */
const REACT_ROUTES = /^\/(?:index\.html|(?:pt|es|de|ru|ko)(?:\/(?:guide|desktop|adaptive|report))?|guide|adaptive|report|changelog|design|design-system|desktop|desktop\/whats-new|console|filters|about|admin|embed\/preview|contact|privacy|terms|contact\.html|privacy\.html|terms\.html|f\/[^/]+)?\/?$/;

/** Addresses of the retired publishing feature and top lists (docs/RETIRED-PUBLISHING.md). */
const RETIRED_PAGES = /^\/(publish|publisher|charts|p\/[^/]+)\/?$/;

/** The public home page's pictures and the app downloads. */
const OPEN_PREFIXES = ["/img/", "/download/app", "/download/info", "/download/windows", "/download/mac", "/download/linux", "/fonts/", "/app/assets/"];
const OPEN = new Set([
  "/", "/index.html", "/home.js",
  "/api/health", "/api/features", "/api/updates", "/footer-updates.js", "/api/filter-changes", "/site.css", "/tokens.css", "/robots.txt",
  "/desktop", "/desktop/whats-new", "/console", "/privacy", "/privacy.html", "/terms", "/terms.html", "/contact", "/contact.html", "/about", "/app/",
]);

/**
 * Closed beta (see util/beta.ts). Returns the response to send instead of the normal one,
 * null to let the request through, or a cookie to add to the normal response: on the
 * desktop sign-in link the browser gets the pass as a cookie, so the OAuth callback gets
 * through too.
 */
async function betaGate(req: Request, env: Env, path: string): Promise<Response | string | null> {
  const url = new URL(req.url);
  if (OPEN.has(path) || OPEN_PREFIXES.some((p) => path.startsWith(p))) return null;

  if (path === "/beta" || path === "/api/beta") {
    if (req.method === "GET" && path === "/beta") return gatePage(false, 200, url.searchParams.get("next"));
    if (req.method !== "POST") return apiError(405, "method", "Method not allowed");
    // Strict limit on code attempts (a few per minute per IP), on top of the codes being unguessable.
    if (!(await env.BETA_LIMITER.limit({ key: `beta:${clientIp(req)}` })).success) {
      log("beta_rate_limited", {});
      return apiError(429, "rate_limited", "Too many tries. Wait a minute.", { "retry-after": "60" });
    }
    if (path === "/api/beta") {
      // Desktop app: { code } -> { name, pass }; the app stores the pass, not the code.
      let code = "";
      try {
        code = String(((await req.json()) as { code?: unknown }).code ?? "");
      } catch { /* empty */ }
      const hit = await passForCode(env, code.slice(0, 200));
      if (!hit) {
        log("beta_wrong_code", { via: "app" });
        return apiError(403, "beta", "That tester code isn't valid");
      }
      log("beta_unlock", { tester: hit.name, via: "app" });
      return json({ name: hit.name, pass: hit.pass });
    }
    const form = await req.formData().catch(() => null);
    const hit = await passForCode(env, String(form?.get("code") ?? "").slice(0, 200));
    if (!hit) {
      log("beta_wrong_code", { via: "web" });
      return gatePage(true, 403, String(form?.get("next") ?? ""));
    }
    log("beta_unlock", { tester: hit.name, via: "web" });
    const next = form?.get("next") === "/admin" ? "/admin" : "/dashboard";
    return new Response(null, { status: 303, headers: { location: next, "set-cookie": betaCookie(hit.pass) } });
  }

  const pass = passFromRequest(req, url);
  if (await checkPass(env, pass)) {
    if (path === "/oauth/start" && url.searchParams.get("beta")) return betaCookie(pass!);
    return null;
  }
  if (path.startsWith("/api/")) return apiError(401, "beta", "Cloud sync is in a private beta");
  return gatePage(false, 401);
}

/**
 * Secrets piped into `wrangler secret put` (e.g. from Get-Clipboard) can end in a line break,
 * which makes an HTTP header invalid. Trim the ones used in headers or decoded. SESSION_PEPPER
 * is left as is: it only has to stay the same, and trimming it would end every session.
 */
/**
 * Just the token out of whatever was pasted (stray line breaks, quotes, a second copy...).
 * GitHub tokens are `github_pat_…` or `ghp_…` style: letters, digits and underscores.
 */
function githubToken(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  const m = /\b(github_pat_[A-Za-z0-9_]+|gh[pousr]_[A-Za-z0-9]+)\b/.exec(raw);
  const token = m ? m[1] : raw.trim();
  if (!m || token.length !== raw.length) {
    // Never log the value; just what was off about it.
    log("github_token_cleaned", {
      matched: !!m,
      rawLength: raw.length,
      usedLength: token.length,
      lineBreaks: (raw.match(/[\r\n]/g) || []).length,
      otherBadChars: (raw.match(/[^\x21-\x7e\r\n ]/g) || []).length,
    });
  }
  return token;
}

function tidySecrets(env: Env): Env {
  const t = (v: string | undefined) => (v === undefined ? v : v.trim());
  return {
    ...env,
    GITHUB_TOKEN: githubToken(env.GITHUB_TOKEN),
    GGG_CLIENT_ID: t(env.GGG_CLIENT_ID) ?? "",
    GGG_CLIENT_SECRET: t(env.GGG_CLIENT_SECRET),
    TOKEN_KEY_V1: t(env.TOKEN_KEY_V1),
    TOKEN_KEY_V2: t(env.TOKEN_KEY_V2),
  };
}

/** Real GGG, or in demo mode (GGG_DEMO=on) the simulated API in src/demo/ggg.ts. */
export function wire(rawEnv: Env, deps: Deps = realDeps()): { env: Env; deps: Deps } {
  const env = tidySecrets(rawEnv);
  if (!demoOn(env)) return { env, deps };
  const e = demoEnv(env);
  return { env: e, deps: demoDeps(e, deps) };
}

export default {
  fetch(req, env, ctx) {
    const w = wire(env, { ...realDeps(), waitUntil: (p) => ctx.waitUntil(p) });
    return handleFetch(req, w.env, w.deps);
  },
  async scheduled(controller, env, _ctx) {
    const w = wire(env);
    await runScheduled(controller.cron, w.env, w.deps);
    // Public data as files, so most visits never run the Worker (publicdata.ts).
    await queueMirror(w.env).catch((e) => log("mirror_failed", { error: String(e) }));
  },
  async queue(batch, env, _ctx) {
    const w = wire(env);
    await runQueueBatch(batch, w.env, w.deps, handleFetch);
  },
} satisfies ExportedHandler<Env, QueueMessage>;
