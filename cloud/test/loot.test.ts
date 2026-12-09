import { describe, expect, it } from "vitest";
import { parse } from "../src/filter/parse";
import { classOf, rollLoot } from "../src/filter/loot";

const FILTER = `Show # $type->currency $tier->s
    Class == "Stackable Currency"
    BaseType == "Divine Orb" "Mirror of Kalandra"
Show # $type->currency $tier->c
    Class == "Stackable Currency"
    BaseType == "Chaos Orb"
Show # $type->rr $tier->t1
    BaseType == "Heavy Belt" "Akoyan Spear" "Vaal Gloves"
Show # $type->uniques $tier->t1
    Rarity Unique
    BaseType == "Heavy Belt"
`;

describe("rollLoot", () => {
  const nodes = parse(FILTER);
  it("gives the same drop for the same seed, and another for a new one", () => {
    const a = rollLoot(nodes, { seed: 5, areaLevel: 80, scenario: "area" });
    expect(rollLoot(nodes, { seed: 5, areaLevel: 80, scenario: "area" })).toEqual(a);
    expect(rollLoot(nodes, { seed: 6, areaLevel: 80, scenario: "area" })).not.toEqual(a);
  });
  it("uses the filter's own items and sizes each scenario", () => {
    const juiced = rollLoot(nodes, { seed: 1, areaLevel: 82, scenario: "juiced" });
    expect(juiced.length).toBeGreaterThan(40);
    const names = new Set(juiced.map((i) => i.baseType));
    expect([...names].some((n) => ["Divine Orb", "Mirror of Kalandra", "Chaos Orb"].includes(n))).toBe(true);
    for (const i of juiced) expect(i.class).toBeTruthy();
  });
  it("rolls a fully random drop of any size", () => {
    const sizes = new Set([1, 2, 3, 4, 5].map((seed) => rollLoot(nodes, { seed, areaLevel: 80, scenario: "random" }).length));
    expect(sizes.size).toBeGreaterThan(1);
    for (const n of sizes) { expect(n).toBeGreaterThanOrEqual(24); expect(n).toBeLessThanOrEqual(72); }
  });
  it("leaves waystones out of the campaign", () => {
    const camp = rollLoot(nodes, { seed: 3, areaLevel: 30, scenario: "boss" });
    expect(camp.some((i) => i.class === "Waystones")).toBe(false);
  });
  it("knows gear classes from base names", () => {
    expect(classOf("Akoyan Spear")).toBe("Spears");
    expect(classOf("Vaal Gloves")).toBe("Gloves");
    expect(classOf("Siege Crossbow")).toBe("Crossbows");
    expect(classOf("Ultimate Mana Flask")).toBe("Mana Flasks");
  });
});
