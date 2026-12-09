import { describe, expect, it } from "vitest";
import { starters } from "../src/community/listed";
import { filterPages, headersFile, prebuiltPages, redirectsFile, renderPage, siteInfo, workerFirst } from "../src/prerender";
import { withPageMeta } from "../src/seo";
import { withSecurityHeaders } from "../src/util/http";

const SHELL = `<!doctype html><html><head>
    <title>Old title</title>
    <meta name="description" content="old">
    <script type="module" src="/app/assets/index-AAAAAAAA.js"></script>
  </head><body><div id="root"></div></body></html>`;
const vars = { PUBLIC_ORIGIN: "https://poe2filters.com", TURNSTILE_SITE_KEY: "", FEATURE_POE_SYNC: "off" };

describe("pre-built pages", () => {
  it("covers the pages most visitors open, and nothing that needs the database or the robot check", () => {
    const routes = prebuiltPages().map((p) => p.route);
    for (const r of ["/", "/filters", "/editor", "/guide", "/desktop", "/console", "/charts", "/about"]) expect(routes).toContain(r);
    for (const r of ["/publish", "/publisher", "/admin"]) expect(routes).not.toContain(r);
    expect(routes.some((r) => r.startsWith("/f/") || r.startsWith("/p/") || r.startsWith("/api"))).toBe(false);
    expect(new Set(prebuiltPages().map((p) => p.name)).size).toBe(routes.length);
  });

  it("writes the same <head> the Worker writes", async () => {
    const env = { PUBLIC_ORIGIN: vars.PUBLIC_ORIGIN, BETA_GATE: "off" } as never;
    for (const page of prebuiltPages().filter((p) => p.meta)) {
      const built = renderPage(SHELL, page, vars);
      const served = await (await withPageMeta(new Response(SHELL, { headers: { "content-type": "text/html" } }), env, page.route, vars.PUBLIC_ORIGIN)).text();
      const head = (h: string) => h.slice(h.indexOf("<head>"), h.indexOf("</head>")).replace(/\s+/g, " ");
      expect(head(built), page.route).toBe(head(served));
    }
    const home = renderPage(SHELL, prebuiltPages()[0], vars);
    expect(home).toContain('<link rel="canonical" href="https://poe2filters.com/">');
    expect(home).toContain("application/ld+json");
    expect(home).not.toContain("Old title");
  });

  it("rewrites each address to its file and keeps the Worker out of the way", () => {
    const redirects = redirectsFile();
    expect(redirects).toContain("\n/ /app/pages/home 200\n");
    expect(redirects).toContain("\n/desktop/whats-new /app/pages/desktop-whats-new 200\n");
    for (const p of prebuiltPages()) expect(workerFirst()).toContain(`!${p.route}`);
    expect(workerFirst()).toContain("!/app/data/*");
  });

  it("pre-builds a page for each of the site's own filters, and only those", () => {
    const pages = filterPages();
    expect(pages.length).toBe(starters().length);
    expect(pages.every((p) => /^\/f\/flt_p2f[a-z0-9]+$/.test(p.route))).toBe(true);
    const ember = pages.find((p) => p.route === "/f/flt_p2femberstrict")!;
    const html = renderPage(SHELL, ember, vars);
    expect(html).toContain("<title>Emberforge Strict by PoE2 Filters - PoE2 loot filter - PoE2 Filters</title>");
    expect(html).toContain('<link rel="canonical" href="https://poe2filters.com/f/flt_p2femberstrict">');
    expect(html).toContain('<meta property="og:type" content="article">');
    expect(html).toContain('<meta name="description" content="Warm charcoal');
    // One rewrite rule and one Worker exception cover them; NeverSink's and players' filters still reach the Worker.
    expect(redirectsFile()).toContain("\n/f/:id /app/pages/f/:id 200\n");
    expect(workerFirst()).toContain("!/f/flt_p2f*");
    expect(headersFile(vars)).toMatch(/\n\/f\/\*\n  Content-Security-Policy: /);
  });

  it("gives pre-built pages the Worker's security headers", () => {
    const fromWorker = withSecurityHeaders(new Response("")).headers;
    const text = headersFile(vars);
    const block = text.slice(text.indexOf("\n/filters\n"));
    for (const k of ["content-security-policy", "permissions-policy", "cross-origin-opener-policy"]) {
      expect(block.toLowerCase(), k).toContain(`${k}: ${fromWorker.get(k)!.toLowerCase()}`);
    }
    for (const k of ["strict-transport-security", "x-content-type-options", "referrer-policy"]) {
      expect(text.toLowerCase(), k).toContain(`${k}: ${fromWorker.get(k)!.toLowerCase()}`);
    }
    // Only the editor's preview may be framed, and only by this site.
    const embed = text.slice(text.indexOf("\n/embed/preview\n"));
    expect(embed).toContain("frame-ancestors 'self'");
    expect(block.slice(0, block.indexOf("\n\n"))).toContain("frame-ancestors 'none'");
    // With the robot check on, its script is allowed.
    expect(headersFile({ ...vars, TURNSTILE_SITE_KEY: "0x4AAA" })).toContain("https://challenges.cloudflare.com");
  });

  it("puts features, update dates and app downloads in one file", () => {
    const rel = { tag_name: "v0.3.0", published_at: "2026-12-08T01:00:00Z", assets: [
      { name: "PoE2-Filter_0.3.0_x64-setup.exe", size: 5 }, { name: "PoE2-Filter_0.3.0_universal.dmg", size: 7 }, { name: "latest.json", size: 1 },
    ] };
    const info = siteInfo(vars, "2026-12-08T12:00:00Z", rel, "o/r");
    expect(info.features).toEqual({ poeSync: false, turnstileSiteKey: null });
    expect(info.updates).toEqual({ site: { updatedAt: "2026-12-08T12:00:00Z" }, app: { version: "0.3.0", publishedAt: "2026-12-08T01:00:00Z", url: "https://github.com/o/r/releases/tag/v0.3.0" } });
    expect(info.download).toEqual({ version: "0.3.0", publishedAt: "2026-12-08T01:00:00Z", files: { windows: { name: "PoE2-Filter_0.3.0_x64-setup.exe", size: 5, url: expect.stringMatching(/\/releases\/download\/v0\.3\.0\/PoE2-Filter_0\.3\.0_x64-setup\.exe$/) }, mac: { name: "PoE2-Filter_0.3.0_universal.dmg", size: 7, url: expect.stringMatching(/_universal\.dmg$/) } } });
    // GitHub not reached at build time: the pages ask the API instead.
    expect(siteInfo(vars, "x", null, "o/r").download).toBeNull();
  });
});
