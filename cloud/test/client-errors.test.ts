import { describe, expect, it } from "vitest";
import { browserName } from "../src/ops/client-errors";
import { request, world } from "./helpers";

const report = (body: unknown, origin?: string): RequestInit => ({ method: "POST", body: JSON.stringify(body), headers: origin ? { origin } : undefined });

describe("errors players hit in their browser", () => {
  it("keeps one row per distinct error with a count, from this site only", async () => {
    const w = await world();
    const e = { app: "site", message: "TypeError: x is undefined", stack: "at a.js:1:2", source: "at Home", page: "/filters?q=secret#x" };
    expect((await request(w, "/api/client-error", report(e))).status).toBe(204);
    expect((await request(w, "/api/client-error", report(e))).status).toBe(204);
    expect((await request(w, "/api/client-error", report({ ...e, app: "editor", message: "Error: other" }))).status).toBe(204);
    expect((await request(w, "/api/client-error", report(e, "https://evil.example"))).status).toBe(403);
    expect((await request(w, "/api/client-error", report({ ...e, stack: "x".repeat(5000) }))).status).toBe(413);

    const rows = (await w.env.DB.prepare("SELECT app, message, page, count FROM client_errors ORDER BY message").all()).results;
    expect(rows).toEqual([
      { app: "editor", message: "Error: other", page: "/filters", count: 1 },
      { app: "site", message: "TypeError: x is undefined", page: "/filters", count: 2 },
    ]);
  });

  it("only the admin can read the list", async () => {
    const w = await world();
    expect((await request(w, "/api/admin/client-errors")).status).toBe(403);
  });

  it("keeps only the browser's name and system, not the whole user agent", () => {
    expect(browserName("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).toBe("Chrome 131 on Windows");
    expect(browserName("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15")).toBe("Safari 17 on Mac");
    expect(browserName("Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0")).toBe("Firefox 133 on Linux");
    expect(browserName("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0")).toBe("Edge 131 on Windows");
  });
});
