import { afterEach, describe, expect, it, vi } from "vitest";

/** A fresh copy of the module each time: it remembers the site file and a failed data address. */
async function load(routes: Record<string, () => Response | Promise<Response>>) {
  vi.resetModules();
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    calls.push(url);
    const hit = routes[url];
    if (!hit) return new Response("{}", { status: 404 });
    return hit();
  }));
  const { publicFetch } = await import("@shared/public-fetch");
  return { publicFetch, calls };
}
const json = (o: unknown) => new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } });
const site = (dataOrigin: string | null) => () => json({ dataOrigin });

describe("public data as files", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads the file, without touching the API", async () => {
    const { publicFetch, calls } = await load({
      "/app/data/site.json": site("https://data.example.com"),
      "https://data.example.com/v1/catalog.json": () => json({ from: "file" }),
    });
    expect(await (await publicFetch("/api/catalog")).json()).toEqual({ from: "file" });
    expect(calls).toEqual(["/app/data/site.json", "https://data.example.com/v1/catalog.json"]);
  });

  it("asks the API when there's no data address, or the path has no file", async () => {
    const off = await load({ "/app/data/site.json": site(null), "/api/catalog": () => json({ from: "api" }) });
    expect(await (await off.publicFetch("/api/catalog")).json()).toEqual({ from: "api" });
    const on = await load({ "/app/data/site.json": site("https://data.example.com"), "/api/filters?q=dark": () => json({ from: "api" }) });
    expect(await (await on.publicFetch("/api/filters?q=dark")).json()).toEqual({ from: "api" });
    expect(on.calls).not.toContain("https://data.example.com/v1/filters.json");
  });

  it("falls back to the API when the file isn't there yet, and keeps trying other files", async () => {
    const { publicFetch, calls } = await load({
      "/app/data/site.json": site("https://data.example.com"),
      "/api/editor/base?level=3&style=NORMAL": () => new Response("Show", { status: 200 }),
      "https://data.example.com/v1/catalog.json": () => json({ from: "file" }),
    });
    expect(await (await publicFetch("/api/editor/base?level=3&style=NORMAL")).text()).toBe("Show");
    expect(await (await publicFetch("/api/catalog")).json()).toEqual({ from: "file" });
    expect(calls).toContain("https://data.example.com/v1/base/3-NORMAL.filter");
  });

  it("stops using the data address for the visit once it fails outright", async () => {
    const { publicFetch, calls } = await load({
      "/app/data/site.json": site("https://data.example.com"),
      "https://data.example.com/v1/catalog.json": () => { throw new TypeError("blocked"); },
      "/api/catalog": () => json({ from: "api" }),
      "/api/icons": () => json({ from: "api" }),
    });
    expect(await (await publicFetch("/api/catalog")).json()).toEqual({ from: "api" });
    expect(await (await publicFetch("/api/icons")).json()).toEqual({ from: "api" });
    expect(calls.filter((c) => c.startsWith("https://data.example.com/"))).toHaveLength(1);
  });
});
