import { describe, expect, it } from "vitest";
import { starters } from "../src/community/listed";
import { detectBase } from "../src/filter/diff";
import { mainName } from "../src/filter/mains";
import { applyRecipe } from "../src/filter/recipe";
import { slugPart, STRICTNESS, STRICTNESS_LABELS, STRICTNESS_NAMES, STRICTNESS_OLD_NAMES, strictnessLevel } from "../src/shared/lists";

/** The strictness levels were renamed on 2026-12-10 (Bonfire … Spark). Ids, links and old files must keep working. */
describe("strictness names", () => {
  it("are the site's own, with numerals in order, and the ids never changed", () => {
    expect(STRICTNESS).toEqual(["soft", "regular", "semi-strict", "strict", "very-strict", "uber-strict", "uber-plus-strict"]);
    expect(STRICTNESS.map((k) => STRICTNESS_LABELS[k])).toEqual(["I Bonfire", "II Brazier", "III Lantern", "IV Torch", "V Candle", "VI Ember", "VII Spark"]);
    // No current name is one of the old ones.
    const old = new Set(Object.values(STRICTNESS_OLD_NAMES));
    expect(Object.values(STRICTNESS_NAMES).some((n) => old.has(n))).toBe(false);
  });

  it("reads a level from a new name, a label, an old name or an id", () => {
    STRICTNESS.forEach((k, i) => {
      for (const n of [k, STRICTNESS_NAMES[k], STRICTNESS_LABELS[k], STRICTNESS_OLD_NAMES[k]]) expect(strictnessLevel(n)).toBe(i);
    });
    expect(strictnessLevel("nope")).toBe(-1);
  });

  it("new files carry the new name, and files written before the rename still open at their level", () => {
    const text = applyRecipe("", { v: 1, base: { level: 4, style: "NORMAL" }, look: { id: "ember" } }, mainName({ look: "ember", level: 4 })).text;
    expect(mainName({ look: "ember", level: 4 })).toBe("Emberforge Candle");
    expect(text.slice(0, 4000)).toMatch(/^#\s*strictness \.+ Candle$/m);
    expect(detectBase(text)).toEqual({ level: 4, style: "NORMAL" });
    const before = text.replace(/^(#\s*strictness \.+) Candle$/m, "$1 Very Strict");
    expect(before).not.toBe(text);
    expect(detectBase(before)).toEqual({ level: 4, style: "NORMAL" });
  });

  it("the site's own filters keep their ids and page addresses", () => {
    const ember = starters().find((s) => s.id === "flt_p2femberstrict")!;
    expect(ember.fields.name).toBe("Emberforge Torch");
    expect(ember.fields.strictness).toBe("strict");
    expect(slugPart(ember.slugName ?? ember.fields.name)).toBe("emberforge-strict");
    // Nothing a player reads still carries an old name.
    for (const s of starters()) expect(`${s.fields.name} ${s.fields.description}`).not.toMatch(/\b(Semi-Strict|Very Strict|Uber Strict|Uber Plus Strict|Regular strictness|Strict strictness|Soft strictness)\b/);
  });
});
