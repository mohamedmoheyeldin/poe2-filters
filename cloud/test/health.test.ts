import { describe, expect, it } from "vitest";
import { request, world } from "./helpers";

describe("health", () => {
  it("answers ok with the latest SHA and strict security headers", async () => {
    const w = await world();
    const res = await request(w, "/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, latest_sha: null, prices: { league: null, stale: true } });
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
});
