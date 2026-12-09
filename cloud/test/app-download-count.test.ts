import { describe, expect, it } from "vitest";
import { siteInfo } from "../src/prerender";
import { request, world } from "./helpers";

describe("desktop app downloads that work without the Worker", () => {
  it("site.json points each button at the file on GitHub", () => {
    const info = siteInfo({} as never, "2026-12-09T00:00:00Z", { tag_name: "v0.3.0", assets: [{ name: "PoE2-Filter_0.3.0_x64-setup.exe", size: 5 }] }, "o/r");
    expect(info.download?.files.windows).toEqual({ name: "PoE2-Filter_0.3.0_x64-setup.exe", size: 5, url: "https://github.com/o/r/releases/download/v0.3.0/PoE2-Filter_0.3.0_x64-setup.exe" });
  });

  it("?count=1 only counts the download, without asking GitHub", async () => {
    const w = await world();
    const res = await request(w, "/download/windows?count=1");
    expect(res.status).toBe(204);
    expect((await request(w, "/download/nothing?count=1")).status).not.toBe(204);
  });
});
