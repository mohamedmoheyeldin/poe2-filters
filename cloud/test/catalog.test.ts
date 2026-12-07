import { describe, expect, it } from "vitest";
import { buildCatalog, defaultName, filterVersion, parseStrictness, styleOf } from "../src/github/catalog";

describe("catalog (built from the repo tree, nothing hard-coded)", () => {
  it("parses strictness from file names", () => {
    expect(parseStrictness("NeverSink's filter 2 - 2-SEMI-STRICT (darkmode) .filter")).toEqual({ strictness: "2-SEMI-STRICT", level: 2 });
    expect(parseStrictness("NeverSink's filter 2 - 6-UBER-PLUS-STRICT.filter")).toEqual({ strictness: "6-UBER-PLUS-STRICT", level: 6 });
    expect(parseStrictness("README.md")).toBeNull();
  });

  it("maps folders to styles and ignores other folders", () => {
    expect(styleOf("NeverSink's filter 2 - 0-SOFT.filter")).toBe("NORMAL");
    expect(styleOf("(STYLE) DARKMODE/x.filter")).toBe("DARKMODE");
    expect(styleOf("(STYLE) Some New Style/x.filter")).toBe("SOME NEW STYLE");
    expect(styleOf("ADDITIONAL-FILES/Deprecated/x.filter")).toBeNull();
  });

  it("builds sorted entries with keys, blobs, names and R2 keys, including unknown new styles", () => {
    const c = buildCatalog("abc", [
      { path: "(STYLE) DARKMODE/NeverSink's filter 2 - 1-REGULAR (darkmode) .filter", sha: "b2" },
      { path: "NeverSink's filter 2 - 1-REGULAR.filter", sha: "b1" },
      { path: "(STYLE) BRANDNEW/NeverSink's filter 2 - 0-SOFT (brandnew) .filter", sha: "b3" },
      { path: "ADDITIONAL-FILES/NeverSink's filter 2 - 1-REGULAR.filter", sha: "b4" },
      { path: "CHANGELOG.md", sha: "b5" },
    ]);
    expect(c.entries.map((e) => e.key)).toEqual(["0-SOFT|BRANDNEW", "1-REGULAR|NORMAL", "1-REGULAR|DARKMODE"]);
    const dark = c.entries[2];
    expect(dark).toMatchObject({ blob: "b2", default_name: "NeverSink 1 Regular (Dark Mode)", r2_key: "filters/abc/1-REGULAR|DARKMODE.filter" });
    expect(defaultName("1-REGULAR", "NORMAL")).toBe("NeverSink 1 Regular");
  });

  it("reads NeverSink's version from the filter header, else uses the short SHA", () => {
    expect(filterVersion("#   VERSION:  0.10.4a\n", "abcdef123")).toBe("0.10.4a");
    expect(filterVersion("Show\n", "abcdef123")).toBe("abcdef1");
  });
});
