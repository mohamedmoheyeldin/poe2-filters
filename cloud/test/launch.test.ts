import { describe, expect, it } from "vitest";
import { applyRecipe, fitClasses, type CustomRule, type Recipe } from "../src/filter/recipe";
import { CLASS_BLURB, CLASS_GLYPH } from "../src/shared/class-emblems";
import { CLASSES, CLASSES_1_0, CLASS_WEAPONS_1_0, LAUNCH_1_0 } from "../src/shared/lists";
import { MINI } from "./fixtures/mini-filter";

const rule = (conds: string[]): CustomRule => ({ id: "r", on: true, name: "Test rule", action: "Hide", conds, style: {}, cont: false });

describe("PoE2 1.0 launch prep", () => {
  it("keeps the Duelist and Shadow behind the launch flag, with emblems ready", () => {
    // On for good: a Worker's clock reads 1970 while modules load, so it must not depend on the time.
    expect(LAUNCH_1_0).toBe(true);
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

  it("turns a saved rule's old \"Shields\" class into the three 1.0 shield classes", () => {
    const base = `Show\n\tClass == "Tower Shields" "Crest Shields" "Targes" "Bows"\n`;
    const out = fitClasses([rule([`Class == "Shields" "Bows"`]), rule([`Class == "Shields"`])], base);
    expect(out.map((r) => r.conds[0])).toEqual([`Class == "Tower Shields" "Crest Shields" "Targes" "Bows"`, `Class == "Tower Shields" "Crest Shields" "Targes"`]);
  });

  it("applies to whole filters in both layouts", () => {
    // An item class the game doesn't have is never written, whatever the look.
    const r: Recipe = { v: 1, base: { level: 3, style: "NORMAL" }, rules: [rule(["Rarity <= Magic", `Class == "Future Glaives" "Laser Swords"`])] };
    for (const look of [undefined, { id: "ember" }]) {
      const { text } = applyRecipe(MINI, { ...r, look }, "x");
      expect(text).not.toContain('"Future Glaives"');
      expect(text).not.toContain('"Laser Swords"');
    }
  });

  it("uses the game's 1.0 item classes: swords, daggers, traps and the three shield classes", () => {
    const { text } = applyRecipe(MINI, { v: 1, base: { level: 3, style: "NORMAL" }, look: { id: "ember" } }, "x");
    for (const c of ["One Hand Swords", "Two Hand Swords", "Daggers", "Traps", "Tower Shields", "Crest Shields", "Targes", "Bucklers"]) expect(text).toContain(`"${c}"`);
    // Early Access's single "Shields" class is gone in 1.0.
    expect(text).not.toMatch(/"Shields"/);
  });
});
