import { describe, expect, it } from "vitest";
import { setItemTier } from "../src/filter/recipe";

describe("setItemTier", () => {
  it("moves an item and drops the change when it goes back to its base tier", () => {
    const r: { tiers?: Record<string, Record<string, string>> } = {};
    setItemTier(r, "currency", "Divine Orb", "t1", "t2");
    expect(r.tiers).toEqual({ currency: { "Divine Orb": "t1" } });
    setItemTier(r, "currency", "Divine Orb", "t2", "t2");
    expect(r.tiers).toEqual({ currency: {} });
  });

  it("refuses keys that would reach Object.prototype", () => {
    const r: { tiers?: Record<string, Record<string, string>> } = {};
    for (const bad of ["__proto__", "constructor", "prototype"]) {
      setItemTier(r, bad, "x", "t1", undefined);
      setItemTier(r, "currency", bad, "t1", undefined);
    }
    expect(r.tiers).toBeUndefined();
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
});
