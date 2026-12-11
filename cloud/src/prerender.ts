/**
 * Pre-built pages. The pages most visitors open (home, /filters, /guide, the editor...) are written
 * as plain HTML files at build time, with their title, description and share cards already in the
 * <head>, so Cloudflare serves them straight from the asset store without running the Worker.
 * Requests served that way are free and don't count against the Workers Free plan's 100,000
 * requests a day. This module only plans the work (pure, so it's tested); scripts/prerender.mjs
 * writes the files:
 *   - public/app/pages/<name>.html   one per page
 *   - public/_redirects              "/filters /app/pages/filters 200" (a rewrite, not a redirect)
 *   - public/_headers                the security headers the Worker would have added
 *   - public/app/data/site.json      what the pages used to ask the API on every visit
 * wrangler.jsonc must list every pre-built page under run_worker_first with a "!" (workerFirst
 * below; test/prerender.test.ts checks the three stay in step).
 *
 * The site's own filters ("made by poe2filters.com", ids flt_p2f...) get a pre-built page each
 * too: their names and descriptions are in the code (community/listed.ts), and they're the filter
 * pages most visitors open.
 *
 * Not pre-built: filter pages whose title comes from the database, /admin (few visits), and
 * everything under /api. Those still run the Worker, which also still answers for every pre-built page if a
 * request ever reaches it.
 */
import { KINDS } from "./routes/download";
import { SITE_OWNER, starters } from "./community/listed";
import { filterMetaFrom, headTags, noscriptHtml, STATIC_PAGES, staticPageMeta, type PageMeta } from "./seo";
import { HTML_LANG } from "./shared/i18n";
import { csp, SECURITY_HEADERS } from "./util/http";

/** The settings the pages depend on (the "vars" of wrangler.jsonc). */
export interface BuildVars { PUBLIC_ORIGIN?: string; FEATURE_POE_SYNC?: string; TURNSTILE_SITE_KEY?: string; BETA_GATE?: string; DATA_ORIGIN?: string }

export interface PrebuiltPage {
  /** The address, e.g. "/filters". */
  route: string;
  /** File name under public/app/pages, without ".html". */
  name: string;
  /** Which HTML shell it's made from: the React app's, or the editor's. */
  shell: "app" | "editor";
  /** Null: the shell as it is (the Worker doesn't write tags into this page either). */
  meta: PageMeta | null;
  /** Shown in a frame on this site (the editor's preview). */
  frameable?: boolean;
}

/** Private pages that are pre-built too (plain React pages, kept out of search). */
const EXTRA = ["/design", "/design-system", "/embed/preview"];

export function prebuiltPages(): PrebuiltPage[] {
  return [...Object.keys(STATIC_PAGES), ...EXTRA].map((route) => ({
    route,
    name: route === "/" ? "home" : route.slice(1).replaceAll("/", "-"),
    shell: route === "/editor" ? "editor" : "app",
    meta: staticPageMeta(route, { PUBLIC_ORIGIN: "" }),
    frameable: route.startsWith("/embed/"),
  }));
}

/** Ids of the site's own filters all start like this (community/listed.ts), and nothing else does. */
export const OWN_FILTER_PREFIX = "flt_p2f";

/**
 * A page per filter the site makes itself, at /f/<id>. Made as if PoE2 1.0 were out (see
 * LAUNCH_1_0 in shared/lists.ts), so the new classes' pages are there before their filters are.
 * A page whose filter isn't live yet simply says so, like any filter that can't be loaded.
 */
export function filterPages(): PrebuiltPage[] {
  return starters().map((s) => {
    if (!s.id.startsWith(OWN_FILTER_PREFIX) || !/^[a-z0-9_]+$/.test(s.id)) throw new Error(`Unexpected starter id ${s.id}`);
    return { route: `/f/${s.id}`, name: `f/${s.id}`, shell: "app" as const, meta: filterMeta(s, { PUBLIC_ORIGIN: "" }) };
  });
}

/** The same title, description and cards the Worker writes for a filter page (seo.ts filterMetaFrom). */
function filterMeta(s: ReturnType<typeof starters>[number], env: { PUBLIC_ORIGIN: string }): PageMeta {
  const f = s.fields;
  return filterMetaFrom(env, {
    id: s.id, name: f.name, description: f.description, kind: "filter", source: "poe2filters", strictness: f.strictness,
    classes: `,${f.classes.join(",")},`, owner_uuid: SITE_OWNER, downloads: 0, rating_sum: 0, rating_count: 0, created_at: null, updated_at: null,
  });
}

/** One link per filter page the site makes itself, grouped for the list at the foot of /filters
 *  and the "same look" links on each filter page (public/app/data/filter-pages.json). Without it,
 *  nothing on the site links to these pages and search engines only see them in the sitemap. */
export interface FilterPageLink { id: string; name: string; group: string; main?: boolean }

export function filterIndex(): FilterPageLink[] {
  return starters().map((s) => ({
    id: s.id,
    name: s.fields.name,
    group: s.look ?? (s.id.endsWith("endgame") && s.fields.ascendancies?.length ? "Ascendancies" : /(campaign|maps)$/.test(s.id) && s.fields.classes[0] !== "Any" ? "Classes" : "More filters"),
    ...(s.lookMain ? { main: true } : {}),
  }));
}

const escHtml = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** The shell without its first tag that starts with `open`, and without that tag's indent and line break. */
function dropTag(html: string, open: string): string {
  const at = html.indexOf(open);
  const close = at < 0 ? -1 : html.indexOf(">", at);
  if (close < 0) return html;
  let start = at;
  while (start > 0 && (html[start - 1] === " " || html[start - 1] === "\t")) start--;
  const end = html[close + 1] === "\n" ? close + 2 : close + 1;
  return html.slice(0, start) + html.slice(end);
}

/** The shell with this page's title and tags (the same ones the Worker writes: seo.ts withPageMeta). */
export function renderPage(shell: string, page: PrebuiltPage, vars: BuildVars): string {
  const env = { PUBLIC_ORIGIN: vars.PUBLIC_ORIGIN ?? "" };
  const own = page.route.startsWith("/f/") ? starters().find((s) => `/f/${s.id}` === page.route) : undefined;
  const meta = own ? filterMeta(own, env) : staticPageMeta(page.route, env);
  if (!meta) return shell;
  const out = dropTag(dropTag(shell, '<meta name="description"'), '<link rel="canonical"')
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escHtml(meta.title)}</title>`)
    .replace(/<noscript>[\s\S]*?<\/noscript>/, () => `<noscript>${noscriptHtml(meta, vars.BETA_GATE === "on")}</noscript>`);
  if (!out.includes("</head>")) throw new Error(`No </head> in the ${page.shell} shell`);
  return out.replace(/<html lang="[^"]*"/, `<html lang="${HTML_LANG[meta.lang ?? "en"]}"`).replace("</head>", `${headTags(env, meta)}</head>`);
}

/** Paths that must be listed with "!" under run_worker_first in wrangler.jsonc. */
export function workerFirst(): string[] {
  return [...prebuiltPages().map((p) => `!${p.route}`), `!/f/${OWN_FILTER_PREFIX}*`, "!/app/data/*"];
}

/** public/_redirects: each page's address answers with its file (status 200 = rewrite). */
export function redirectsFile(): string {
  return [
    "# Generated by scripts/prerender.mjs from src/prerender.ts. Don't edit by hand.",
    "# Pre-built pages: the address on the left is answered with the file on the right, without the Worker.",
    ...prebuiltPages().map((p) => `${p.route} /app/pages/${p.name} 200`),
    "# The site's own filters (ids flt_p2f...): one file each. Other filter pages never get here: the Worker answers them.",
    "/f/:id /app/pages/f/:id 200",
    "",
  ].join("\n");
}

const title = (k: string) => k.replace(/(^|-)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
// Fonts never change in place (a new font gets a new file name), so browsers keep them for a year.
const YEAR = "public, max-age=31536000, immutable";
// Sounds keep their names and almost never change: a month, and after that the old copy is still
// used at once while the new one is fetched in the background.
const MONTH = "public, max-age=2592000, stale-while-revalidate=31536000";
// Pictures keep their names and do change (app screenshots with each app version): a week.
const WEEK = "public, max-age=604800, stale-while-revalidate=2592000";

/** public/_headers: headers for everything served without the Worker. */
export function headersFile(vars: BuildVars): string {
  const basic = ["x-content-type-options", "strict-transport-security", "referrer-policy"];
  const lines = [
    "# Generated by scripts/prerender.mjs from src/prerender.ts. Don't edit by hand.",
    "# Headers for what's served without the Worker (run_worker_first in wrangler.jsonc): plain files",
    "# and the pre-built pages. Everything else gets its headers from the Worker (src/util/http.ts).",
    "# The React build's scripts and styles (/app/assets) have their content's hash in the file name,",
    "# so they are kept for a year and never asked for again. Local watch builds, which reuse file",
    "# names, go to /app/dev instead (web/vite.config.ts) and keep the default cache.",
    "",
    "/*",
    ...basic.map((k) => `  ${title(k)}: ${SECURITY_HEADERS[k]}`),
    "",
    "/fonts/*", `  Cache-Control: ${YEAR}`, "",
    ...["/img/*", "/favicon.ico"].flatMap((p) => [p, `  Cache-Control: ${WEEK}`, ""]),
    "# The preview's ground pictures are asked for with their content's hash (?v=...): a year.",
    "/img/ground-tex/*", `  ! Cache-Control`, `  Cache-Control: ${YEAR}`, "",
    "/sounds/*", `  Cache-Control: ${MONTH}`, "",
    "/app/assets/*",
    "  Cache-Control: public, max-age=31536000, immutable",
    "",
    "# What the pages ask for on every visit (features, last update, app downloads): rebuilt on each deploy.",
    "/app/data/*",
    "  Cache-Control: public, max-age=300",
    "",
    "# Pre-built pages: the page-only security headers.",
  ];
  for (const p of [...prebuiltPages(), { route: "/f/*", frameable: false }]) {
    lines.push(p.route, `  Content-Security-Policy: ${csp(p.frameable, !!vars.TURNSTILE_SITE_KEY, vars.DATA_ORIGIN)}`);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!basic.includes(k)) lines.push(`  ${title(k)}: ${v}`);
    lines.push("");
  }
  return lines.join("\n");
}

/** GitHub's "latest release" answer, as far as it's used here. */
export interface GithubRelease { tag_name: string; published_at?: string; html_url?: string; assets: { name: string; size: number }[] }

/** What /api/features, /api/updates and /download/info answer, in one file made at build time. */
export interface SiteInfo {
  /** Where the public data files are read from (shared/mirror.ts); null until the bucket's address is connected. */
  dataOrigin: string | null;
  features: { poeSync: boolean; turnstileSiteKey: string | null };
  updates: { site: { updatedAt: string } | null; app: { version: string; publishedAt: string | null; url: string } | null };
  /** Null when GitHub couldn't be asked at build time: the pages then ask the API as before. */
  download: { version: string; publishedAt: string | null; files: Record<string, { name: string; size: number; url?: string }> } | null;
}

export function siteInfo(vars: BuildVars, builtAt: string, release: GithubRelease | null, repo: string): SiteInfo {
  const version = release?.tag_name.replace(/^v/, "") ?? "";
  const files: Record<string, { name: string; size: number; url?: string }> = {};
  for (const [kind, k] of Object.entries(KINDS)) {
    const a = release?.assets.find((x) => k.suffix.test(x.name));
    // url: the file on GitHub, so the download button works even when the Worker can't answer.
    if (a && release) files[kind] = { name: a.name, size: a.size, url: `https://github.com/${repo}/releases/download/${encodeURIComponent(release.tag_name)}/${encodeURIComponent(a.name)}` };
  }
  return {
    dataOrigin: vars.DATA_ORIGIN || null,
    features: { poeSync: vars.FEATURE_POE_SYNC === "on", turnstileSiteKey: vars.TURNSTILE_SITE_KEY || null },
    updates: {
      site: { updatedAt: builtAt },
      app: release ? { version, publishedAt: release.published_at ?? null, url: `https://github.com/${repo}/releases/tag/${release.tag_name}` } : null,
    },
    download: release ? { version, publishedAt: release.published_at ?? null, files } : null,
  };
}
