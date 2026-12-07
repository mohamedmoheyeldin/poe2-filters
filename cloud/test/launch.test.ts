import { describe, expect, it } from "vitest";
import { applyRecipe, fitClasses, type CustomRule, type Recipe } from "../src/filter/recipe";
import { CLASS_BLURB, CLASS_GLYPH } from "../src/shared/class-emblems";
import { CLASSES, CLASSES_1_0, CLASS_WEAPONS_1_0, LAUNCH_1_0 } from "../src/shared/lists";
import { MINI } from "./fixtures/mini-filter";

const rule = (conds: string[]): CustomRule => ({ id: "r", on: true, name: "Test rule", action: "Hide", conds, style: {}, cont: false });

describe("PoE2 1.0 launch prep", () => {
  it("keeps the Duelist and Shadow behind the launch flag, with emblems ready", () => {
    expect(LAUNCH_1_0).toBe(Date.now() >= Date.UTC(2026, 11, 11, 8));
    for (const c of Object.keys(CLASSES_1_0)) {
      expect(Object.keys(CLASSES).includes(c)).toBe(LAUNCH_1_0);
      expect(CLASS_GLYPH[c]).toBeTruthy();
      expect(CLASS_BLURB[c]).toBeTruthy();
      expect(CLASS_WEAPONS_1_0[c].length).toBeGreaterThan(0);
    }
  });

  it("never writes an item class the base filter doesn't name", () => {
    const base = `Show\n\tClass == "Bows" "Wands"\n`;
    const out = fitClasses([rule(["AreaLevel < 65", `Class == "Bows" "Daggers" "One Hand Swords"`]), rule([`Class == "Traps"`]), rule(["Rarity == Rare"])], base);
    expect(out).toHaveLength(2);
    expect(out[0].conds[1]).toBe(`Class == "Bows"`);
    expect(out[1].conds).toEqual(["Rarity == Rare"]);
  });

  it("applies to whole filters in both layouts", () => {
    const r: Recipe = { v: 1, base: { level: 3, style: "NORMAL" }, rules: [rule(["Rarity <= Magic", `Class == "Daggers" "Traps"`])] };
    for (const look of [undefined, { id: "ember" }]) {
      const { text } = applyRecipe(MINI, { ...r, look }, "x");
      expect(text).not.toContain('"Daggers"');
      expect(text).not.toContain('"Traps"');
    }
  });
});
