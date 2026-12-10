/**
 * A filter with a class on top builds "<look> for <class>" (GET /api/main-filter?look=&cls=&level=).
 * This scans every look with every class and proves the class filters really behave differently:
 * while leveling, plain weapons the class can't use are hidden and its own are not; in maps, rare
 * weapons the class uses always show. "Any class" (no class, "all", or Auto before the first
 * level-up) has none of these rules.
 */
import { describe, expect, it } from "vitest";
import { mainName, mainRecipe } from "../src/filter/mains";
import { evaluate, type Item } from "../src/filter/match";
import { parse } from "../src/filter/parse";
import { applyRecipe } from "../src/filter/recipe";
import { TEMPLATES } from "../src/filter/template";
import { validate } from "../src/filter/validate";
import { CLASS_WEAPONS } from "../src/shared/lists";
import { MINI } from "./fixtures/mini-filter";

const CLASSES = Object.keys(CLASS_WEAPONS);
const ALL_WEAPONS = [...new Set(Object.values(CLASS_WEAPONS).flat())];
const item = (cls: string, rarity: Item["rarity"], areaLevel: number): Item => ({ baseType: "Test Base", class: cls, rarity, areaLevel, itemLevel: areaLevel });
const build = (look: string, cls: string, level: number) => parse(applyRecipe(MINI, mainRecipe({ look, cls, level }), mainName({ look, cls, level })).text);

describe("class filters (class from the game or a picked class)", () => {
  it("every look builds a different, working filter for every class, in the campaign and in maps", () => {
    let checked = 0;
    for (const [i, t] of TEMPLATES.entries()) {
      // Every look gets two classes (all classes are covered many times over), at both strictnesses older app versions ask for.
      for (const cls of [CLASSES[i % CLASSES.length], CLASSES[(i + 3) % CLASSES.length]]) {
        const own = CLASS_WEAPONS[cls];
        const other = ALL_WEAPONS.find((w) => !own.includes(w))!;
        const campaign = build(t.id, cls, 1);
        const maps = build(t.id, cls, 3);
        const where = `${t.id} / ${cls}`;
        // Leveling (area 30): a plain weapon the class can't use is hidden by the class rule...
        const hidden = evaluate(campaign, item(other, "Magic", 30));
        expect(hidden.style.hide, `${where}: magic ${other} while leveling`).toBe(true);
        expect((campaign[hidden.decided!] as { lines: string[] }).lines.join("\n"), where).toContain(other);
        // ...and the class rule doesn't decide the class's own weapons.
        for (const w of own) {
          const mine = evaluate(campaign, item(w, "Magic", 30));
          const by = mine.decided === null ? "" : (campaign[mine.decided] as { lines: string[] }).lines.join("\n");
          expect(by.includes("Rarity <= Magic") && by.includes(`"${other}"`), `${where}: own ${w} hidden by the class rule`).toBe(false);
        }
        // Maps (area 70): a rare weapon the class uses always shows, even at IV Torch.
        for (const w of own) expect(evaluate(maps, item(w, "Rare", 70)).style.hide, `${where}: rare ${w} in maps`).toBe(false);
        checked++;
      }
    }
    expect(checked).toBe(TEMPLATES.length * 2);
  });

  it("each class gets its own rules, and Any class gets none of them", () => {
    const text = (cls: string, level = 1) => applyRecipe(MINI, mainRecipe({ look: "frost", cls, level })).text;
    const any = text("");
    expect(text("all")).toBe(any); // "Any class" as the share link writes it
    expect(text("auto")).toBe(any); // class Auto before the game has named the class
    expect(any).not.toContain("Leveling: hide weapons");
    const seen = new Set<string>([any]);
    for (const cls of CLASSES) {
      const out = text(cls);
      expect(seen.has(out), `${cls} repeats another class's filter`).toBe(false);
      seen.add(out);
      expect(out).toContain(`Leveling: hide weapons a ${cls} can't use`);
      expect(validate(out).filter((p) => p.level === "error"), cls).toEqual([]);
      expect(mainName({ look: "frost", cls, level: 1 })).toBe(`Frostbound Brazier (${cls})`);
      expect(mainName({ look: "frost", cls, level: 1, auto: true })).toBe(`Frostbound Auto (${cls})`);
    }
  });
});
