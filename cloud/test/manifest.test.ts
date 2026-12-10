import { describe, expect, it } from "vitest";
import { bumpVersion, checkFields, makeSlug, manifestProblem, SCHEMA_VERSION, type PublishFields } from "../src/shared/manifest";

const good: PublishFields = {
  name: "Deadeye Leveling - Bonfire",
  description: "Clean leveling filter for bow builds, shows every useful rune.",
  purpose: ["leveling"],
  classes: ["Ranger"],
  ascendancies: ["Deadeye"],
  buildTags: ["bow", "lightning"],
  strictness: "soft",
  gameVersion: "0.5",
};

describe("manifest fields", () => {
  it("accepts a complete form", () => {
    expect(checkFields(good)).toEqual([]);
  });
  it("explains each missing or bad field", () => {
    const p = checkFields({ ...good, name: "x", description: "short", purpose: [], classes: ["Ranger"], ascendancies: ["Titan"], strictness: "loose" as never, gameVersion: "new" });
    expect(p.map((x) => x.field).sort()).toEqual(["ascendancies", "description", "gameVersion", "name", "purpose", "strictness"]);
  });
  it("makes slugs from the fields", () => {
    expect(makeSlug(good)).toBe("deadeye-bow-leveling-soft");
    expect(makeSlug({ ...good, ascendancies: [], classes: ["Any"], buildTags: [] })).toBe("all-classes-leveling-soft");
    expect(makeSlug({ ...good, ascendancies: ["Smith of Kitava"], classes: ["Warrior"] })).toBe("smith-of-kitava-bow-leveling-soft");
  });
  it("bumps versions", () => {
    expect(bumpVersion("1.2.3")).toBe("1.2.4");
    expect(bumpVersion("1.2.3", "minor")).toBe("1.3.0");
    expect(bumpVersion("1.2.3", "major")).toBe("2.0.0");
  });
  it("checks stored manifests", () => {
    expect(manifestProblem({})).toMatch(/version/);
    const m = { ...good, schemaVersion: SCHEMA_VERSION, id: "flt_1", slug: "s", version: "1.0.0", contentHash: "sha256:x", blockHashes: [], diffSummary: [] };
    expect(manifestProblem(m)).toBeNull();
  });
});
