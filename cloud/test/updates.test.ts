import { describe, expect, it } from "vitest";
import { setMeta } from "../src/db/meta";
import { request, world } from "./helpers";

describe("/api/updates (footer: when the site and the app last changed)", () => {
  it("gives the deploy time and the newest app release", async () => {
    const w = await world({ CF_VERSION_METADATA: { id: "v1", tag: "", timestamp: "2026-12-07T20:00:00Z" } });
    await setMeta(w.env, "app_release", JSON.stringify({ at: Math.floor(w.clock.now / 1000), tag: "v0.2.0", publishedAt: "2026-11-30T10:00:00Z", assets: [] }));
    const r = await request(w, "/api/updates");
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      site: { updatedAt: "2026-12-07T20:00:00Z" },
      app: { version: "0.2.0", publishedAt: "2026-11-30T10:00:00Z", url: "https://github.com/mohamedmoheyeldin/poe2filters.com/releases/tag/v0.2.0" },
    });
  });

  it("leaves out what it can't know", async () => {
    const w = await world();
    w.gh.handle = async () => new Response("nope", { status: 500 });
    const body = (await (await request(w, "/api/updates")).json()) as { site: unknown; app: unknown };
    expect(body.app).toBeNull();
    const none = await world({ CF_VERSION_METADATA: undefined });
    none.gh.handle = w.gh.handle;
    expect(await (await request(none, "/api/updates")).json()).toEqual({ site: null, app: null });
  });
});
