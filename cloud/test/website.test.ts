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
      expect(html.replace(/&#39;/g, "'")).toContain(NOTICE);
      expect(html).not.toMatch(/<script(?![^>]*\bsrc=")(?![^>]*type="application\/ld\+json")[^>]*>/); // only external same-origin scripts (JSON-LD data is not a script)
      expect(html).not.toMatch(/\sstyle="/);
      expect(html).not.toMatch(/<(script|link)(?![^>]*rel="(?:canonical|alternate)")[^>]+(src|href)="https?:\/\//); // no third-party scripts/styles/fonts (canonical and hreflang links are the site's own addresses)
      expect(res.headers.get("content-security-policy")).toContain("script-src 'self'");
    });
  }

  it("credits NeverSink on the landing page and links the connect flow", async () => {
    const w = await world();
    const html = await (await request(w, "/")).text();
    expect(html).toContain("https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2");
    expect(html).toContain('href="/oauth/start?flow=web"');
  });

  it("unknown pages get the 404 page", async () => {
    const w = await world();
    expect((await request(w, "/nope")).status).toBe(404);
  });
});
