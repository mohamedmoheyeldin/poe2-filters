/**
 * Search and sharing: robots.txt, sitemap.xml, and the <head> of every page (title, description,
 * canonical link, Open Graph and Twitter cards, JSON-LD). The React app is one HTML shell, so
 * crawlers and chat apps (Discord, Reddit, Slack) that don't run JavaScript would otherwise see
 * the same title on every page. The Worker writes the right tags into the shell as it serves it.
 */
import { APP_RELEASES } from "./shared/app-releases";
import type { Env } from "./types";
import { starters } from "./community/listed";
import { betaOn } from "./util/beta";
import { faqFor } from "./shared/guide";
import { HTML_LANG, isTranslated, LANGS, localPath, OG_LOCALE, PAGE_META, splitLang, TRANSLATED_PAGES, type Lang } from "./shared/i18n";

export const SITE_NAME = "PoE2 Filters";
const SHARE_IMAGE = "/img/share-card.jpg";
const DEFAULT_DESC =
  "Free Path of Exile 2 loot filters: pick one, preview it like in game, customize every rule and keep it up to date.";

export interface PageMeta {
  title: string;
  description: string;
  /** Path of the page's one address (no query). */
  canonical: string;
  noindex?: boolean;
  type?: "website" | "article" | "profile";
  jsonLd?: Record<string, unknown>[];
  /** The page's language (shared/i18n.ts); English when not set. */
  lang?: Lang;
  /** The same page in every language (hreflang), for the translated pages. */
  alternates?: { lang: string; path: string }[];
}

/** Pages people should find in search, with their title and description. */
export const STATIC_PAGES: Record<string, { title: string; description: string; priority: number }> = {
  "/": { title: `${SITE_NAME} - Free Path of Exile 2 Loot Filters, Always Up to Date`, description: DEFAULT_DESC, priority: 1 },
  "/filters": {
    title: `Browse Path of Exile 2 loot filters - ${SITE_NAME}`,
    description: "Hundreds of ready-made PoE2 loot filters for every class, stage and strictness, NeverSink's own filters, and filters shared by players. Preview any of them before you download.",
    priority: 0.9,
  },
  "/editor": {
    title: `PoE2 loot filter editor - ${SITE_NAME}`,
    description: "Make your own Path of Exile 2 loot filter in the browser: presets for your class and stage, tier lists, colors, sounds, beams and a live loot preview. Free, no account needed.",
    priority: 0.9,
  },
  "/guide": {
    title: `How to install a Path of Exile 2 loot filter, and which strictness to pick - ${SITE_NAME}`,
    description: "Install a PoE2 loot filter on Windows, Mac, Linux, Steam Deck, PlayStation or Xbox, pick the right strictness for your wealth, and keep your filter up to date. Plain steps and answers.",
    priority: 0.8,
  },
  "/lootsync": {
    title: `LootSync: a PoE2 loot filter that changes as you level - ${SITE_NAME}`,
    description: "Pick any Path of Exile 2 loot filter once. The free desktop app keeps it updated and changes its strictness as you go from the campaign into maps. How it works, and how it stays inside GGG's rules.",
    priority: 0.9,
  },
  "/desktop": {
    title: `Desktop app for Windows, Mac and Linux - ${SITE_NAME}`,
    description: "A free app for Windows, Mac and Linux that installs PoE2 loot filters into your game folder, keeps them updated and changes their strictness as you level.",
    priority: 0.8,
  },
  "/desktop/whats-new": {
    title: `What's new in the desktop app - ${SITE_NAME}`,
    description: "Release notes for the PoE2 Filters desktop app: what changed in each version, newest first, starting with Beta V1.",
    priority: 0.5,
  },
  "/console": {
    title: `Loot filters on PlayStation and Xbox - ${SITE_NAME}`,
    description: "How to put a poe2filters.com filter on your Path of Exile account and pick it in game on console.",
    priority: 0.7,
  },
  "/charts": {
    title: `Top Path of Exile 2 loot filters - ${SITE_NAME}`,
    description: "The most downloaded, best rated and trending PoE2 loot filters this week, by class and purpose.",
    priority: 0.7,
  },
  "/about": {
    title: `About - ${SITE_NAME}`,
    description: "Who makes PoE2 Filters, where the filters come from, and the credits.",
    priority: 0.4,
  },
  "/contact": { title: `Contact - ${SITE_NAME}`, description: "Report a problem or ask a question about PoE2 Filters.", priority: 0.2 },
  "/privacy": { title: `Privacy - ${SITE_NAME}`, description: "What PoE2 Filters stores, and what it doesn't. No ads, no tracking cookies.", priority: 0.2 },
  "/terms": { title: `Terms - ${SITE_NAME}`, description: "Terms of use for PoE2 Filters.", priority: 0.2 },
};

// The translated pages (shared/i18n.ts): /pt, /pt/desktop, /pt/guide... A little lower in the
// sitemap than their English page.
for (const lang of LANGS) {
  if (lang === "en") continue;
  for (const page of TRANSLATED_PAGES) STATIC_PAGES[localPath(page, lang)] = { ...PAGE_META[lang][page], priority: Math.max(0.1, STATIC_PAGES[page].priority - 0.1) };
}

/** Pages that work but shouldn't show up in search. */
const PRIVATE = /^\/(admin|publisher|publish|embed\/|design|design-system|beta|dashboard)(\/|$|\.html$)/;

/** Browser-tab titles for those pages (they stay out of search). */
const PRIVATE_TITLES: Record<string, string> = {
  "/publish": `Publish a filter - ${SITE_NAME}`,
  "/publisher": `Your publisher profile - ${SITE_NAME}`,
  "/admin": `Admin - ${SITE_NAME}`,
  "/design": `Design - ${SITE_NAME}`,
  "/design-system": `Design system - ${SITE_NAME}`,
  "/beta": `Private beta - ${SITE_NAME}`,
};

/** The site's "Page not found" (unknown addresses, and filters or creators that don't exist). */
export const NOT_FOUND_META: PageMeta = {
  title: `Page not found - ${SITE_NAME}`,
  description: "This page doesn't exist. Find a Path of Exile 2 loot filter on PoE2 Filters instead.",
  canonical: "/",
  noindex: true,
};

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= n ? t : t.slice(0, n - 1).replace(/\s\S*$/, "") + "…";
};

const normal = (path: string) => {
  const p = path.replace(/\.html$/, "").replace(/\/index$/, "/");
  return p.length > 1 ? p.replace(/\/$/, "") : "/";
};

type Row = Record<string, string | number | null>;

/** The title, description and cards for a page that doesn't need the database (also used at
 *  build time for the pre-built pages: src/prerender.ts). Null for every other path. */
export function staticPageMeta(path: string, env: Pick<Env, "PUBLIC_ORIGIN">): PageMeta | null {
  const p = normal(path);
  const fixed = STATIC_PAGES[p];
  if (fixed) {
    const { lang, path: base } = splitLang(p);
    const meta: PageMeta = { title: fixed.title, description: fixed.description, canonical: p };
    if (base === "/") meta.jsonLd = [siteLd(env, lang), orgLd(env)];
    if (base === "/guide") meta.jsonLd = [faqLd(lang)];
    if (base === "/desktop") meta.jsonLd = [desktopLd(env, lang)];
    if (isTranslated(base)) {
      meta.lang = lang;
      meta.alternates = [...LANGS.map((l) => ({ lang: HTML_LANG[l], path: localPath(base, l) })), { lang: "x-default", path: base }];
    }
    return meta;
  }
  if (PRIVATE.test(p)) return { title: PRIVATE_TITLES[p] ?? SITE_NAME, description: DEFAULT_DESC, canonical: p, noindex: true };
  return null;
}

/** The title, description and cards for a page. Null for paths that aren't pages. */
export async function pageMeta(env: Env, path: string): Promise<PageMeta | null> {
  const p = normal(path);
  const fixed = staticPageMeta(p, env);
  if (fixed) return fixed;
  const f = /^\/f\/([^/]+)$/.exec(p);
  if (f) return filterMeta(env, decodeURIComponent(f[1]));
  const pub = /^\/p\/(pub_[a-z0-9]{10})$/.exec(p);
  if (pub) return publisherMeta(env, pub[1]);
  return null;
}

async function filterMeta(env: Env, idOrSlug: string): Promise<PageMeta | null> {
  const r = await env.DB.prepare(
    `SELECT f.id, f.slug, f.name, f.description, f.kind, f.source, f.strictness, f.classes, f.purpose, f.downloads,
            f.rating_sum, f.rating_count, f.created_at, f.updated_at, f.owner_uuid, u.account_name AS author
     FROM filters f JOIN users u ON u.account_uuid = f.owner_uuid
     WHERE (f.id = ?1 OR f.slug = ?1) AND f.status NOT IN ('removed', 'hidden') ORDER BY f.score DESC LIMIT 1`,
  ).bind(idOrSlug).first<Row>().catch(() => null);
  return r ? filterMetaFrom(env, r) : null;
}

/** A filter page's title, description and cards from its row (also used at build time for the
 *  site's own filters, whose pages are pre-built: src/prerender.ts). */
export function filterMetaFrom(env: Pick<Env, "PUBLIC_ORIGIN">, r: Row): PageMeta {
  const name = String(r.name);
  const author = r.source === "neversink" ? "NeverSink" : r.source === "poe2filters" ? SITE_NAME : String(r.author ?? "a player");
  const kind = r.kind === "module" ? "loot filter module" : "loot filter";
  const facts = [r.strictness ? `${r.strictness} strictness` : "", String(r.classes ?? "").split(",").filter(Boolean).slice(0, 3).join(", ")].filter(Boolean).join(" · ");
  const desc = clip(String(r.description || `A Path of Exile 2 ${kind} by ${author}.`) + (facts ? ` ${facts}.` : ""), 200);
  const canonical = `/f/${encodeURIComponent(String(r.id))}`;
  const ratingCount = Number(r.rating_count) || 0;
  const ld: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name,
    description: desc,
    url: abs(env, canonical),
    author: { "@type": r.source === "poe2filters" ? "Organization" : "Person", name: author },
    genre: `Path of Exile 2 ${kind}`,
    dateCreated: iso(r.created_at),
    dateModified: iso(r.updated_at),
    interactionStatistic: { "@type": "InteractionCounter", interactionType: "https://schema.org/DownloadAction", userInteractionCount: Number(r.downloads) || 0 },
  };
  if (ratingCount >= 3) {
    ld.aggregateRating = { "@type": "AggregateRating", ratingValue: Math.round((Number(r.rating_sum) / ratingCount) * 10) / 10, ratingCount, bestRating: 5, worstRating: 1 };
  }
  // NeverSink's filters are listed here exactly as NeverSink publishes them on GitHub: copies of
  // someone else's page, so they stay out of search (they're still listed, credited and linked).
  const noindex = r.source === "neversink" || undefined;
  return { title: `${name} by ${author} - PoE2 ${kind} - ${SITE_NAME}`, description: desc, canonical, type: "article", jsonLd: [ld], noindex };
}

async function publisherMeta(env: Env, id: string): Promise<PageMeta | null> {
  const r = await env.DB.prepare(
    `SELECT p.display_name, p.tag, (SELECT COUNT(*) FROM filters f WHERE f.owner_uuid = p.id AND f.status = 'live') AS n
     FROM publishers p WHERE p.id = ? AND p.key_hash NOT LIKE 'deleted:%'`,
  ).bind(id).first<Row>().catch(() => null);
  if (!r) return null;
  const who = `${r.display_name} #${r.tag}`;
  const n = Number(r.n) || 0;
  return {
    title: `${who} - PoE2 loot filter creator - ${SITE_NAME}`,
    description: `${n} Path of Exile 2 loot filter${n === 1 ? "" : "s"} by ${who} on ${SITE_NAME}. Preview, rate and download them for free.`,
    canonical: `/p/${id}`,
    type: "profile",
    jsonLd: [{ "@context": "https://schema.org", "@type": "ProfilePage", name: who, url: abs(env, `/p/${id}`), mainEntity: { "@type": "Person", name: who } }],
  };
}

const iso = (s: unknown) => (Number(s) ? new Date(Number(s) * 1000).toISOString() : undefined);
const origin = (env: Pick<Env, "PUBLIC_ORIGIN">, fallback?: string) => (env.PUBLIC_ORIGIN || fallback || "https://poe2filters.com").replace(/\/$/, "");
const abs = (env: Pick<Env, "PUBLIC_ORIGIN">, path: string, fallback?: string) => origin(env, fallback) + path;

function siteLd(env: Pick<Env, "PUBLIC_ORIGIN">, lang: Lang = "en") {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: abs(env, localPath("/", lang)),
    inLanguage: HTML_LANG[lang],
    description: lang === "en" ? DEFAULT_DESC : PAGE_META[lang]["/"].description,
    potentialAction: { "@type": "SearchAction", target: `${abs(env, "/filters")}?q={search_term_string}`, "query-input": "required name=search_term_string" },
  };
}

/** Who runs the site: the name and logo search engines show next to it. */
function orgLd(env: Pick<Env, "PUBLIC_ORIGIN">) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: abs(env, "/"),
    logo: abs(env, "/img/icon-512.png"),
    email: "contact@poe2filters.com",
    sameAs: ["https://github.com/mohamedmoheyeldin/poe2-filters"],
  };
}

/** /desktop: the app as a free download for Windows, Mac and Linux. Version is the release name players see. */
function desktopLd(env: Pick<Env, "PUBLIC_ORIGIN">, lang: Lang = "en") {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: `${SITE_NAME} desktop app`,
    url: abs(env, localPath("/desktop", lang)),
    inLanguage: HTML_LANG[lang],
    description: lang === "en" ? STATIC_PAGES["/desktop"].description : PAGE_META[lang]["/desktop"].description,
    applicationCategory: "GameApplication",
    applicationSubCategory: "Path of Exile 2 loot filter manager",
    operatingSystem: "Windows 10, Windows 11, macOS, Linux",
    softwareVersion: APP_RELEASES[0]?.name,
    downloadUrl: abs(env, "/desktop"),
    image: abs(env, "/img/app/app-top.webp"),
    screenshot: ["app-top", "app-site", "app-updates"].map((n) => abs(env, `/img/app/${n}.webp`)),
    isAccessibleForFree: true,
    license: "https://opensource.org/licenses/MIT",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    author: { "@type": "Organization", name: SITE_NAME, url: abs(env, "/") },
  };
}

function faqLd(lang: Lang = "en") {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: HTML_LANG[lang],
    mainEntity: faqFor(lang).map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** JSON inside <script>: "<" can't close the tag. */
const ldJson = (o: unknown) => JSON.stringify(o).replace(/</g, "\\u003c");

/** The tags to add to <head>. */
export function headTags(env: Pick<Env, "PUBLIC_ORIGIN">, meta: PageMeta, reqOrigin?: string): string {
  const url = abs(env, meta.canonical, reqOrigin);
  const image = abs(env, SHARE_IMAGE, reqOrigin);
  const tags = [
    `<meta name="description" content="${esc(meta.description)}">`,
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta property="og:site_name" content="${SITE_NAME}">`,
    `<meta property="og:type" content="${meta.type ?? "website"}">`,
    `<meta property="og:title" content="${esc(meta.title)}">`,
    `<meta property="og:description" content="${esc(meta.description)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(image)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="PoE2 Filters: free Path of Exile 2 loot filters">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="theme-color" content="#0c0a09">`,
    `<meta property="og:locale" content="${OG_LOCALE[meta.lang ?? "en"]}">`,
  ];
  for (const a of meta.alternates ?? []) tags.push(`<link rel="alternate" hreflang="${esc(a.lang)}" href="${esc(abs(env, a.path, reqOrigin))}">`);
  if (meta.noindex) tags.push(`<meta name="robots" content="noindex">`);
  if (meta === NOT_FOUND_META) return tags.filter((t) => !t.includes('rel="canonical"') && !t.includes("og:url")).join("");
  for (const ld of meta.jsonLd ?? []) tags.push(`<script type="application/ld+json">${ldJson(ld)}</script>`);
  return tags.join("");
}

/** The main pages, linked from every page's no-JavaScript text so crawlers that don't run the
 *  React app still find them. */
const MAIN_LINKS: [string, string][] = [
  ["/", "Home"], ["/filters", "Browse loot filters"], ["/editor", "Filter editor"], ["/lootsync", "LootSync"],
  ["/guide", "Install guide and FAQ"], ["/desktop", "Desktop app"], ["/console", "PlayStation and Xbox"], ["/charts", "Top filters"], ["/about", "About"],
];

/** What's inside <noscript>: the page's own headline and summary, and links to the main pages.
 *  Never the same block on every page, so the bare HTML of each page says what it's about. */
export function noscriptHtml(meta: PageMeta, beta = false): string {
  const headline = meta.title.replace(new RegExp(`\\s+-\\s+${SITE_NAME}$`), "").replace(new RegExp(`^${SITE_NAME}\\s+-\\s+`), "");
  const links = MAIN_LINKS.map(([href, label]) => `<li><a href="${href}">${esc(label)}</a></li>`).join("");
  return (
    `<h1>${esc(headline)}</h1><p>${esc(meta.description)}</p>` +
    `<p>Previews and the editor need JavaScript. The pages below explain the rest, and the desktop app works without it: ` +
    `<a href="/download/windows">download it for Windows</a> or <a href="/download/linux-appimage">for Linux</a>.</p><ul>${links}</ul>` +
    (beta ? `<form method="post" action="/beta"><label>Tester code <input name="code" autocomplete="off"></label> <button type="submit">Open the private beta</button></form>` : "") +
    `<p>This site is fan-made and not affiliated with Grinding Gear Games in any way.</p>`
  );
}

/** Writes the page's title and tags into an HTML response. Other responses pass through. */
export async function withPageMeta(res: Response, env: Env, path: string, reqOrigin: string): Promise<Response> {
  if (!(res.headers.get("content-type") || "").includes("text/html")) return res;
  const meta = res.status === 404 ? NOT_FOUND_META : await pageMeta(env, path);
  if (!meta) return res;
  return new HTMLRewriter()
    .on("html", { element: (el) => void el.setAttribute("lang", HTML_LANG[meta.lang ?? "en"]) })
    .on("head > title", { element: (el) => void el.setInnerContent(meta.title) })
    .on('head > meta[name="description"]', { element: (el) => void el.remove() })
    .on('head > link[rel="canonical"]', { element: (el) => void el.remove() })
    .on("head", { element: (el) => void el.append(headTags(env, meta, reqOrigin), { html: true }) })
    .on("body > noscript", { element: (el) => void el.setInnerContent(noscriptHtml(meta, betaOn(env)), { html: true }) })
    .transform(res);
}

/** robots.txt: closed while the beta gate is on, open with the sitemap after. */
export function robots(env: Env, reqOrigin: string): Response {
  const body = betaOn(env)
    ? "User-agent: *\nDisallow: /\n"
    : [
        "User-agent: *",
        "Allow: /",
        "Disallow: /api/",
        "Disallow: /admin",
        "Disallow: /publisher",
        "Disallow: /embed/",
        "Disallow: /download/",
        "Disallow: /beta",
        "Disallow: /oauth/",
        "",
        `Sitemap: ${abs(env, "/sitemap.xml", reqOrigin)}`,
        "",
      ].join("\n");
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

/** sitemap.xml: the public pages, every live filter and every creator with a live filter. */
export async function sitemap(env: Env, reqOrigin: string): Promise<Response> {
  const urls: { loc: string; lastmod?: string; priority: number }[] = Object.entries(STATIC_PAGES).map(([p, m]) => ({ loc: p, priority: m.priority }));
  // Not every filter page: NeverSink's copies stay out of search (filterMetaFrom), and of the site's
  // own looks only one strictness each is listed (the others are near-copies, linked from it).
  const skip = sitemapSkips();
  const filters = await env.DB.prepare(
    "SELECT id, slug, updated_at FROM filters WHERE status = 'live' AND source IS NOT 'neversink' ORDER BY score DESC LIMIT 20000",
  ).all<Row>().catch(() => ({ results: [] as Row[] }));
  for (const r of filters.results) if (!skip.has(String(r.id))) urls.push({ loc: `/f/${encodeURIComponent(String(r.id))}`, lastmod: iso(r.updated_at)?.slice(0, 10), priority: 0.6 });
  const pubs = await env.DB.prepare(
    "SELECT p.id, MAX(f.updated_at) AS at FROM publishers p JOIN filters f ON f.owner_uuid = p.id AND f.status = 'live' WHERE p.key_hash NOT LIKE 'deleted:%' GROUP BY p.id LIMIT 5000",
  ).all<Row>().catch(() => ({ results: [] as Row[] }));
  for (const r of pubs.results) urls.push({ loc: `/p/${r.id}`, lastmod: iso(r.at)?.slice(0, 10), priority: 0.4 });
  const seen = new Set<string>();
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls
      .filter((u) => !seen.has(u.loc) && seen.add(u.loc))
      .map((u) => `  <url><loc>${esc(abs(env, u.loc, reqOrigin))}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}<priority>${u.priority.toFixed(1)}</priority></url>`)
      .join("\n") +
    `\n</urlset>\n`;
  return new Response(body, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

let skipsMemo: Set<string> | undefined;
/** The site's own look filters that aren't their look's main page (community/listed.ts lookMain). */
export function sitemapSkips(): Set<string> {
  return (skipsMemo ??= new Set(starters().filter((s) => s.look && !s.lookMain).map((s) => s.id)));
}
