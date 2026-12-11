import { describe, expect, it } from "vitest";
import { APP_RELEASES } from "../src/shared/app-releases";
import { syncListed } from "../src/community/listed";
import { buildListed, release, request, world } from "./helpers";

describe("search and sharing", () => {
  it("robots.txt is closed during the beta and points to the sitemap after", async () => {
    const closed = await world({ BETA_GATE: "on" } as never);
    expect(await (await request(closed, "/robots.txt")).text()).toContain("Disallow: /\n");
    const w = await world();
    const txt = await (await request(w, "/robots.txt")).text();
    expect(txt).toContain("Sitemap: https://poe2fu.test/sitemap.xml");
    expect(txt).toContain("Disallow: /api/");
  });

  it("the sitemap lists the public pages and every live filter", async () => {
    const w = await world();
    await release(w, "a".repeat(40), "0.10.4");
    await syncListed(w.env, w.deps);
    await buildListed(w, 6);
    const res = await request(w, "/sitemap.xml");
    expect(res.headers.get("content-type")).toContain("application/xml");
    const xml = await res.text();
    expect(xml).toContain("<loc>https://poe2fu.test/guide</loc>");
    expect(xml).not.toContain("/prices");
    expect(xml).not.toContain("/admin");
    // Every live filter, except the site's own looks at their
    // other strictness levels (near-copies of the look's main page, linked from it).
    const { sitemapSkips } = await import("../src/seo");
    const live = await w.env.DB.prepare("SELECT id, source FROM filters WHERE status = 'live'").all<{ id: string; source: string }>();
    expect(live.results.length).toBeGreaterThan(0);
    for (const r of live.results) {
      const listed = xml.includes(`/f/${encodeURIComponent(r.id)}</loc>`);
      expect(listed, r.id).toBe(!sitemapSkips().has(r.id));
    }
    expect(sitemapSkips().has("flt_p2femberregular")).toBe(true);
    expect(sitemapSkips().has("flt_p2femberstrict")).toBe(false);
  });

  it("pages get their own title, description and share card", async () => {
    const w = await world();
    const html = await (await request(w, "/", { headers: { accept: "text/html" } })).text();
    expect(html).toContain('property="og:image" content="https://poe2fu.test/img/share-card.jpg"');
    expect(html).toContain('<link rel="canonical" href="https://poe2fu.test/">');
    expect(html).toContain('"@type":"WebSite"');
    expect(html.match(/<meta name="description"/g)).toHaveLength(1);
  });

  it("a filter page's card names the filter", async () => {
    const w = await world();
    await release(w, "a".repeat(40), "0.10.4");
    await syncListed(w.env, w.deps);
    await buildListed(w);
    const row = await w.env.DB.prepare("SELECT id, name FROM filters WHERE status = 'live' LIMIT 1").first<{ id: string; name: string }>();
    const { pageMeta, headTags } = await import("../src/seo");
    const meta = (await pageMeta(w.env, `/f/${row!.id}`))!;
    expect(meta.title).toContain(row!.name);
    const tags = headTags(w.env, meta);
    expect(tags).toContain('og:type" content="article"');
    expect(tags).toContain('"@type":"CreativeWork"');
    expect(await pageMeta(w.env, "/f/does-not-exist")).toBeNull();
    expect((await pageMeta(w.env, "/admin"))!.noindex).toBe(true);
  });

  it("missing pages are real 404s with their own title and no index", async () => {
    const w = await world();
    const html = { headers: { accept: "text/html" } };
    for (const path of ["/no-such-page", "/f/does-not-exist"]) {
      const res = await request(w, path, html);
      expect(res.status, path).toBe(404);
      const body = await res.text();
      if (body.includes("<head>")) {
        expect(body).toContain("<title>Page not found - PoE2 Filters</title>");
        expect(body).toContain('<meta name="robots" content="noindex">');
        expect(body).not.toContain('rel="canonical"');
      }
    }
    const { pageMeta } = await import("../src/seo");
    expect((await pageMeta(w.env, "/admin"))!.title).toBe("Admin - PoE2 Filters");
    expect(await pageMeta(w.env, "/publish")).toBeNull();
  });
});

describe("the desktop app page", () => {
  it("describes the app for search engines: free, three systems, the release name players see", async () => {
    const { staticPageMeta } = await import("../src/seo");
    const ld = staticPageMeta("/desktop", { PUBLIC_ORIGIN: "https://poe2filters.com" })!.jsonLd![0] as Record<string, unknown>;
    expect(ld["@type"]).toBe("SoftwareApplication");
    expect(ld.operatingSystem).toContain("macOS");
    expect(ld.offers).toEqual({ "@type": "Offer", price: "0", priceCurrency: "USD" });
    expect(ld.softwareVersion).toBe(APP_RELEASES[0]!.name); // the newest release in docs/CHANGELOG.md
    expect(ld.dateModified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(ld.releaseNotes).toBe("https://poe2filters.com/desktop/whats-new");
    expect(ld).not.toHaveProperty("aggregateRating"); // no made-up ratings
    expect((ld.featureList as string[]).length).toBeGreaterThan(1);
  });
});
