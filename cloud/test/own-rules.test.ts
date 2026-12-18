import { describe, expect, it } from "vitest";
import { filterCounts, roundedDown } from "../src/filter/counts";
import { TEMPLATES } from "../src/filter/template";
import { evaluate, type Item } from "../src/filter/match";
import { ownBase, ownRules, STRICTNESS_COUNT } from "../src/filter/own/rules";
import { mainRecipe } from "../src/filter/mains";
import { parse } from "../src/filter/parse";
import { applyRecipe, tierLists } from "../src/filter/recipe";
import { CONDITIONS, validate } from "../src/filter/validate";

const levels = Array.from({ length: STRICTNESS_COUNT }, (_, i) => i);
const shown = (level: number, item: Partial<Item>) => !evaluate(parse(ownBase(level)), { baseType: "", class: "", rarity: "Normal", areaLevel: 80, ...item }).style.hide;
const gear = { class: "Body Armours", baseType: "Vile Robe", height: 3, width: 2, itemLevel: 70 };

describe("the site's own base rules", () => {
  it("are valid filter syntax at every strictness, using only conditions the game documents", () => {
    for (const level of levels) {
      // The one warning is the last rule, which catches every item no other rule knows.
      expect(validate(ownBase(level)).map((p) => p.message)).toEqual(["This rule has no conditions: it matches every item"]);
      for (const r of ownRules(level)) if ("conds" in r) for (const c of r.conds) expect(CONDITIONS).toContain(c.split(" ")[0]);
    }
  });

  it("never hide mirrored, twice corrupted or enchanted gear, or Vaal uniques", () => {
    for (const level of levels) {
      expect(shown(level, { ...gear, rarity: "Magic" })).toBe(false);
      expect(shown(level, { ...gear, rarity: "Magic", mirrored: true })).toBe(true);
      expect(shown(level, { ...gear, rarity: "Magic", twiceCorrupted: true })).toBe(true);
      expect(shown(level, { ...gear, rarity: "Magic", anyEnchantment: true })).toBe(true);
      expect(shown(level, { ...gear, rarity: "Unique", isVaalUnique: true })).toBe(true);
    }
  });

  it("show a big stack of a currency the strictness hides", () => {
    const scroll = { class: "Stackable Currency", baseType: "Scroll of Wisdom" };
    expect(shown(6, { ...scroll, stackSize: 1 })).toBe(false);
    expect(shown(6, { ...scroll, stackSize: 10 })).toBe(true);
    const shard = { class: "Stackable Currency", baseType: "Regal Shard" };
    expect(shown(4, { ...shard, stackSize: 2 })).toBe(false);
    expect(shown(4, { ...shard, stackSize: 5 })).toBe(true);
  });

  it("make a stack of one currency one rank louder than a single piece, at every strictness", () => {
    const rankOf = (level: number, item: Partial<Item>) => {
      const nodes = parse(ownBase(level));
      const at = evaluate(nodes, { class: "Stackable Currency", rarity: "Normal", areaLevel: 80, baseType: "", ...item }).decided;
      const n = at === null ? null : nodes[at];
      return n && n.kind === "block" ? /\+rank:(\w)/.exec(n.rest)?.[1] : undefined;
    };
    for (const level of levels) {
      expect(rankOf(level, { baseType: "Exalted Orb", stackSize: 1 })).toBe("B");
      expect(rankOf(level, { baseType: "Exalted Orb", stackSize: 3 })).toBe("A");
      expect(rankOf(level, { baseType: "Regal Orb", stackSize: 3 })).toBe("B");
      expect(rankOf(level, { baseType: "Orb of Augmentation", stackSize: 5 })).toBe("C");
      expect(rankOf(level, { baseType: "Scroll of Wisdom", stackSize: 10 })).toBe("D");
    }
  });

  it("show a tier's single-drop rule, not its stack rule, as the tier's look in the editor", () => {
    const nodes = parse(applyRecipe("", { v: 1, base: { level: 3, style: "NORMAL" }, look: { id: "ember" } }).text);
    const b = tierLists(nodes).get("currency")!.find((t) => t.tier === "b")!;
    expect(b.blocks.length).toBe(2);
    expect(b.blocks[0].lines.join("\n")).not.toMatch(/StackSize/);
    expect(b.blocks[0].rest).toMatch(/\[currency B\]/);
  });

  it("keep top bases visible longer than other gear in maps", () => {
    const rare = { ...gear, rarity: "Rare" as const, itemLevel: 82 };
    expect(shown(5, { ...rare, dropLevel: 40 })).toBe(false);
    expect(shown(5, { ...rare, dropLevel: 70 })).toBe(true);
    expect(shown(6, { ...rare, dropLevel: 70 })).toBe(false);
    expect(shown(3, { ...gear, rarity: "Normal", itemLevel: 82, dropLevel: 70 })).toBe(true);
    expect(shown(3, { ...gear, rarity: "Normal", itemLevel: 82, dropLevel: 40 })).toBe(false);
  });

  it("show corrupted and finished high gems and corrupted top waystones", () => {
    expect(shown(6, { class: "Skill Gems", baseType: "Spark", gemLevel: 20 })).toBe(true);
    expect(shown(6, { class: "Support Gems", baseType: "Brutality", corrupted: true })).toBe(true);
    expect(shown(6, { class: "Waystones", baseType: "Waystone (Tier 15)", waystoneTier: 15, corrupted: true })).toBe(true);
  });
});

describe("filter syntax check: everything the game's filter page lists", () => {
  it("accepts the newer conditions, None values and Import", () => {
    const ok = ['Import "extra.filter" Optional', "", "Show", "\tVestigial True", "\tExceptional True", "\tSockets >= 2", "\tSockets 3RGB", "\tHasSearingExarchImplicit >= 4", "\tPlayAlertSound None", '\tCustomAlertSound "None"', "\tMinimapIcon -1", "\tPlayEffect None"].join("\n");
    expect(validate(ok)).toEqual([]);
    expect(validate("Import extra.filter")[0]).toMatchObject({ level: "error" });
  });
});

describe("headline counts", () => {
  it("are counted from the real lists, with 300+ looks and a Pro family in several text sizes", () => {
    const c = filterCounts();
    expect(c.looks).toBe(TEMPLATES.length);
    expect(c.looks).toBeGreaterThanOrEqual(300);
    expect(c.filters).toBe(c.looks * c.strictness * c.classes);
    expect(c.variants).toBe(c.filters * c.sizes);
    expect(roundedDown(19215)).toBe("19,000+");
    const pro = TEMPLATES.filter((t) => t.family === "pro");
    expect(pro.length).toBeGreaterThanOrEqual(6);
    expect(new Set(pro.map((t) => t.sizes.join())).size).toBe(pro.length);
  });
});

describe("text size on a main filter", () => {
  const sizes = (size: string) => applyRecipe("", mainRecipe({ look: "ember", level: 3, size })).text.split("\n").filter((l) => /SetFontSize/.test(l)).map((l) => Number(l.trim().split(" ")[1]));
  it("moves every label, inside what the game allows, and an unknown size changes nothing", () => {
    const base = sizes(""), large = sizes("large"), small = sizes("small");
    expect(large.length).toBe(base.length);
    expect(large.every((v, i) => v === Math.min(45, base[i] + 4))).toBe(true);
    expect(small.every((v, i) => v === Math.max(18, base[i] - 4))).toBe(true);
    expect(sizes("huge")).toEqual(base);
  });
});
