/**
 * A filter with the Adaptive Filtering layer on top (written by the desktop app's engine) must
 * pass the site's own syntax check. The sample is made with:
 *   cd src-tauri/adaptive && cargo run --example layer -- tests/fixtures/look-regular.filter "Blood Mage" 72 70 3 > /tmp/layered.filter
 * and then put that text into test/fixtures/adaptive-layered.ts (a JSON string).
 */
import { describe, expect, it } from "vitest";
import { validate } from "../src/filter/validate";
import { ADAPTIVE_LAYERED as text } from "./fixtures/adaptive-layered";

describe("Adaptive Filtering layer", () => {
  it("is valid filter syntax", () => {
    expect(validate(text).filter((p) => p.level === "error")).toEqual([]);
  });
  it("marks every part and never names what it must not touch", () => {
    const parts = text.split("#>>> Adaptive Filtering").slice(1).map((p) => p.split("#<<< Adaptive Filtering")[0]);
    expect(parts.length).toBeGreaterThan(1);
    const rules = parts.join("\n").split("\n").filter((l) => !l.startsWith("#"));
    expect(rules.join("\n")).not.toMatch(/Rings|Amulets|Belts|Jewels|Currency|Waystones|Flasks|Charms|Gems|Unique|Rare/);
  });
});
