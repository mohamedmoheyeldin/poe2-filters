import { describe, expect, it } from "vitest";
import { syncListed } from "../src/community/listed";
import { latestCatalog } from "../src/github/release";
import { handleFetch } from "../src/index";
import { mirrorFilterTexts, mirrorPublicData, queueMirror } from "../src/publicdata";
import { filterTextKey, filterTextUrl, mirrorKey, mirrorUrl, MIRRORED_PATHS } from "../src/shared/mirror";
import { isMirror } from "../src/types";
import { csp } from "../src/util/http";
import { MINI } from "./fixtures/mini-filter";
import { release, request, world } from "./helpers";

describe("public data as files", () => {
  it("names a file only for answers that are the same for everyone", () => {
    expect(mirrorKey("/api/charts")).toBe("v1/charts.json");
    expect(mirrorKey("/api/icons")).toBe("v1/icons.json");
    expect(mirrorKey("/api/catalog")).toBe("v1/catalog.json");
    expect(mirrorKey("/api/prices")).toBe("v1/prices.json");
    expect(mirrorKey("/api/filters?kind=filter")).toBe("v1/filters.json");
    expect(mirrorKey("/api/filters")).toBe("v1/filters.json");
    expect(mirrorKey("/api/filters?kind=filter&sort=top&page=0")).toBe("v1/filters.json");
    expect(mirrorKey("/api/editor/base?level=3&style=NORMAL")).toBe("v1/base/3-NORMAL.filter");
    expect(mirrorKey("/api/editor/base?level=3&style=darkmode")).toBe("v1/base/3-DARKMODE.filter");
    // Searches, other pages, skins, one filter, anything personal: the API.
    for (const p of ["/api/filters?kind=filter&q=dark", "/api/filters?kind=filter&page=1", "/api/filters?kind=skin", "/api/filters?kind=filter&sort=new",
      "/api/filters/flt_x", "/api/filters/flt_x/text", "/api/me", "/api/publishers/me", "/api/editor/base?level=../x&style=NORMAL", "/api/charts?x=1"]) {
      expect(mirrorKey(p), p).toBeNull();
    }
    for (const p of MIRRORED_PATHS) expect(mirrorKey(p), p).not.toBeNull();
    expect(mirrorUrl("https://data.example.com/", "/api/charts")).toBe("https://data.example.com/v1/charts.json");
    expect(mirrorUrl("", "/api/charts")).toBeNull();
    expect(mirrorUrl("https://data.example.com", "/api/me")).toBeNull();
  });

  it("copies each answer into the bucket exactly as the API gives it", async () => {
    const w = await world();
    await release(w, "a".repeat(40), "0.10.4");
    const c = (await latestCatalog(w.env))!;
    for (const e of c.entries) await w.env.FILTERS.put(e.r2_key, MINI);
    await syncListed(w.env, w.deps);
    const bucket = w.env.PUBLIC_DATA!;

    await queueMirror(w.env);
    expect(w.queue.sent.filter(isMirror).map((m) => m.part)).toEqual(["api", "bases", "texts"]);

    await mirrorPublicData(w.env, w.deps, handleFetch, "api");
    for (const path of ["/api/charts", "/api/catalog", "/api/filters?kind=filter"]) {
      const file = await bucket.get(mirrorKey(path)!);
      expect(file, path).not.toBeNull();
      expect(JSON.parse(await file!.text()), path).toEqual(await (await request(w, path)).json());
      expect(file!.httpMetadata?.contentType).toContain("application/json");
      expect(file!.httpMetadata?.cacheControl).toBe("public, max-age=300");
    }
    // An answer that isn't there (no item pictures stored yet) leaves no file behind.
    expect((await request(w, "/api/icons")).status).toBe(404);
    expect(await bucket.get("v1/icons.json")).toBeNull();

    // NeverSink's base filters: a few per run, then it queues itself until they're all there.
    const before = w.queue.sent.filter(isMirror).length;
    await mirrorPublicData(w.env, w.deps, handleFetch, "bases");
    const normal = c.entries.find((e) => e.style === "NORMAL")!;
    expect(await (await bucket.get(`v1/base/${normal.level}-NORMAL.filter`))!.text()).toBe(MINI);
    const copied = (await bucket.list({ prefix: "v1/base/" })).objects.length;
    expect(copied).toBeGreaterThan(0);
    if (copied < c.entries.length) expect(w.queue.sent.filter(isMirror).length).toBe(before + 1);
    for (let i = 0; i < 20; i++) await mirrorPublicData(w.env, w.deps, handleFetch, "bases");
    expect((await bucket.list({ prefix: "v1/base/" })).objects.length).toBe(c.entries.length);
    // All there: another run copies nothing and queues nothing.
    const settled = w.queue.sent.length;
    await mirrorPublicData(w.env, w.deps, handleFetch, "bases");
    expect(w.queue.sent.length).toBe(settled);
  });

  it("copies every listed filter's file for downloads when the Worker can't answer, and keeps it current", async () => {
    expect(filterTextKey("flt_abc123")).toBe("v1/text/flt_abc123.filter");
    expect(filterTextKey("../x")).toBeNull();
    expect(filterTextUrl("https://data.example.com/", "flt_abc123")).toBe("https://data.example.com/v1/text/flt_abc123.filter");
    expect(filterTextUrl(null, "flt_abc123")).toBeNull();

    const w = await world();
    await release(w, "b".repeat(40), "0.10.4");
    const c = (await latestCatalog(w.env))!;
    for (const e of c.entries) await w.env.FILTERS.put(e.r2_key, MINI);
    await syncListed(w.env, w.deps);
    const bucket = w.env.PUBLIC_DATA!;
    const live = (await w.env.DB.prepare("SELECT id FROM filters WHERE status NOT IN ('removed', 'hidden')").all<{ id: string }>()).results.map((r) => r.id);
    expect(live.length).toBeGreaterThan(0);

    for (let i = 0; i < 60; i++) await mirrorFilterTexts(w.env);
    const ns = (await w.env.DB.prepare("SELECT id FROM filters WHERE source = 'neversink' AND status = 'live' LIMIT 1").first<{ id: string }>())!.id;
    const file = await bucket.get(filterTextKey(ns)!);
    expect(await file!.text()).toBe(MINI);
    expect(file!.httpMetadata?.contentType).toContain("text/plain");
    // Settled: nothing changes, nothing is queued.
    const settled = w.queue.sent.length;
    expect(await mirrorFilterTexts(w.env)).toBe(0);
    expect(w.queue.sent.length).toBe(settled);

    // A filter that's taken down loses its file.
    await w.env.DB.prepare("UPDATE filters SET status = 'removed' WHERE id = ?").bind(ns).run();
    await mirrorFilterTexts(w.env);
    expect(await bucket.get(filterTextKey(ns)!)).toBeNull();
  });

  it("lets pages read from the data address, and only a plain https one", () => {
    expect(csp(false, false, "https://data.poe2filters.com")).toContain("connect-src 'self' https://cloudflareinsights.com https://data.poe2filters.com;");
    expect(csp(false, false, "")).toContain("connect-src 'self' https://cloudflareinsights.com;");
    expect(csp(false, false, "https://x.com; script-src *")).not.toContain("x.com");
  });
});
