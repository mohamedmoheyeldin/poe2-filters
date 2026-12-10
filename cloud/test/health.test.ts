import { describe, expect, it } from "vitest";
import { request, world } from "./helpers";

describe("health", () => {
  it("answers ok with the latest SHA and strict security headers", async () => {
    const w = await world();
    const res = await request(w, "/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, latest_sha: expect.stringMatching(/^own-/) });
    expect(res.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(res.headers.get("content-security-policy")).toContain("script-src 'self'");
    expect(res.headers.get("strict-transport-security")).toContain("max-age=");
  });

  it("serves the website with the same headers", async () => {
    const w = await world();
    const res = await request(w, "/");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  });

  it("lets Cloudflare Web Analytics load and report, plus the site's own data files, and nothing else from outside", async () => {
    const w = await world();
    const csp = (await request(w, "/")).headers.get("content-security-policy") || "";
    expect(csp).toContain("script-src 'self' https://static.cloudflareinsights.com;");
    expect(csp).toContain("connect-src 'self' https://cloudflareinsights.com https://data.poe2filters.com;");
  });
});

describe("static file caching", async () => {
  const { staticCache } = await import("../src/index");
  it("keeps hashed app files for a year, pictures and fonts for a day, and pages revalidate", () => {
    expect(staticCache("/app/assets/index-B1x2_yZ9.js")).toBe("public, max-age=31536000, immutable");
    expect(staticCache("/img/app.png")).toContain("max-age=86400");
    expect(staticCache("/fonts/inter.woff2")).toContain("max-age=86400");
    expect(staticCache("/favicon.ico")).toContain("max-age=86400");
    for (const p of ["/", "/site.css", "/home.js", "/editor.js", "/app/", "/app/index.html", "/api/features", "/filters"]) expect(staticCache(p)).toBeNull();
  });
});
