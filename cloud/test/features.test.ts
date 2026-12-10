import { describe, expect, it } from "vitest";
import { request, world } from "./helpers";

describe("pathofexile.com sign-in switch (FEATURE_POE_SYNC)", () => {
  it("off: sign-in and the practice sign-in are closed, and the site says so", async () => {
    const w = await world({ FEATURE_POE_SYNC: "off", GGG_DEMO: "on" });
    expect(await (await request(w, "/api/features")).json()).toEqual({ poeSync: false, turnstileSiteKey: null });
    expect((await request(w, "/oauth/start?flow=web")).status).toBe(404);
    expect((await request(w, "/demo/authorize?client_id=x")).status).toBe(404);
    for (const p of ["/dashboard", "/dashboard.html", "/dashboard.js"]) expect((await request(w, p)).status).toBe(404);
  });
  it("on: sign-in works as before", async () => {
    const w = await world({ FEATURE_POE_SYNC: "on" });
    expect(await (await request(w, "/api/features")).json()).toEqual({ poeSync: true, turnstileSiteKey: null });
    expect((await request(w, "/oauth/start?flow=web")).status).toBe(302);
    expect((await request(w, "/dashboard")).status).toBe(200);
  });
});
