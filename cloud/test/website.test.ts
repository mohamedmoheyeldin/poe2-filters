import { describe, expect, it } from "vitest";
import { request, world } from "./helpers";

const PAGES = ["/", "/dashboard", "/privacy", "/terms", "/contact"];
const NOTICE = "This site is fan-made and not affiliated with Grinding Gear Games in any way.";

describe("website", () => {
  for (const path of PAGES) {
    it(`${path}: served, with the GGG notice, no inline script/style and nothing third-party`, async () => {
      const w = await world();
      const res = await request(w, path);
      expect(res.status).toBe(200);
      const html = await res.text();
      expect(html.replaceAll("&#39;", "'")).toContain(NOTICE);
      expect(html).not.toMatch(/<script(?![^>]*\bsrc=")(?![^>]*type="application\/ld\+json")[^>]*>/); // only external same-origin scripts (JSON-LD data is not a script)
      expect(html).not.toMatch(/\sstyle="/);
      expect(html).not.toMatch(/<(script|link)(?![^>]*rel="(?:canonical|alternate)")[^>]+(src|href)="https?:\/\//); // no third-party scripts/styles/fonts (canonical and hreflang links are the site's own addresses)
      expect(res.headers.get("content-security-policy")).toContain("script-src 'self'");
    });
  }

  it("the landing page's no-JavaScript text is its own and links the main pages", async () => {
    const w = await world();
    const html = await (await request(w, "/")).text();
    const noscript = /<noscript>([\s\S]*?)<\/noscript>/.exec(html)![1];
    expect(noscript).toContain("<h1>Free Path of Exile 2 Loot Filters, Always Up to Date</h1>");
    expect(noscript).toContain('href="/filters"');
    expect(noscript).not.toContain("NeverSink");
    expect(noscript).not.toContain('action="/beta"');
  });

  it("unknown pages get the 404 page", async () => {
    const w = await world();
    expect((await request(w, "/nope")).status).toBe(404);
  });
});
