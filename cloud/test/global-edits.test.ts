import { describe, expect, it } from "vitest";
import { parse, serialize } from "../src/filter/parse";
import { applyChanges, hasGlobal, mergeModule, recipeProblem, type Recipe } from "../src/filter/recipe";

const BASE = `Show # $type->currency $tier->s
\tBaseType == "Divine Orb"
\tSetFontSize 45
\tSetTextColor 255 0 0 255
\tSetBorderColor 255 0 0 255
\tSetBackgroundColor 255 255 255 255
\tPlayAlertSound 6 300
\tPlayEffect Red
\tMinimapIcon 0 Red Star

Show # $type->currency $tier->e
\tBaseType == "Scroll of Wisdom"
\tSetFontSize 18
\tSetBackgroundColor 0 0 0 200

Hide # $type->gear $tier->rest
\tRarity Normal
\tSetFontSize 30
`;
const run = (global: Recipe["global"]) => serialize(applyChanges(parse(BASE), { v: 1, base: { level: 3, style: "NORMAL" }, global }));

describe("modules", () => {
  it("add their changes on top, and win where both change the same thing", () => {
    const r: Recipe = { v: 1, base: { level: 3, style: "NORMAL" }, tiers: { currency: { "Chaos Orb": "a" } }, styles: { "currency|s": { size: 40, bg: null } },
      rules: [{ id: "x", on: true, name: "old", action: "Show", conds: [], style: {}, cont: false }] };
    mergeModule(r, { tiers: { currency: { "Chaos Orb": "s", "Exalted Orb": "a" } }, styles: { "currency|s": { size: 45 } },
      rules: [{ id: "x", on: true, name: "new", action: "Show", conds: [], style: {}, cont: false }], global: { noBeams: true } });
    expect(r.tiers!.currency).toEqual({ "Chaos Orb": "s", "Exalted Orb": "a" });
    expect(r.styles!["currency|s"]).toEqual({ size: 45, bg: null });
    expect(r.rules!.map((x) => x.name)).toEqual(["new"]);
    expect(r.global).toEqual({ noBeams: true });
  });
});

describe("global one-click edits", () => {
  it("removes sizes, colors, sounds, icons and beams back to the game's defaults", () => {
    const t = run({ noSizes: true, noBg: true, noBorder: true, noText: true, noSounds: true, noIcons: true, noBeams: true });
    for (const kw of ["SetFontSize", "SetBackgroundColor", "SetBorderColor", "SetTextColor", "PlayAlertSound", "MinimapIcon", "PlayEffect"]) expect(t).not.toContain(kw);
    expect(t).toContain('BaseType == "Divine Orb"');
  });

  it("changes sizes: shift, squeeze into a range, or maximize shown labels", () => {
    expect(run({ sizeShift: 3 })).toContain("SetFontSize 21");
    expect(run({ sizeShift: 3 })).toContain("SetFontSize 45"); // capped
    const squeezed = run({ sizeMin: 30 });
    expect(squeezed).toContain("SetFontSize 30"); // 18 -> 30
    expect(squeezed).toContain("SetFontSize 45"); // 45 stays
    const max = run({ maxSize: true });
    expect(max.match(/SetFontSize 45/g)).toHaveLength(2); // both shown rules
    expect(max).toContain("SetFontSize 30"); // the hidden rule is untouched
  });

  it("makes backgrounds more transparent", () => {
    const t = run({ bgOpacity: 50 });
    expect(t).toContain("SetBackgroundColor 255 255 255 128");
    expect(t).toContain("SetBackgroundColor 0 0 0 100");
  });

  it("comes first: the player's own looks still win", () => {
    const t = serialize(applyChanges(parse(BASE), { v: 1, base: { level: 3, style: "NORMAL" }, global: { noSizes: true }, styles: { "currency|s": { size: 40 } } }));
    expect(t).toContain("SetFontSize 40");
    expect(t.match(/SetFontSize/g)).toHaveLength(1);
  });

  it("is validated, and only counts when it changes something", () => {
    expect(recipeProblem({ v: 1, base: { level: 1, style: "NORMAL" }, global: { noSizes: "yes" } })).toMatch(/on or off/);
    expect(recipeProblem({ v: 1, base: { level: 1, style: "NORMAL" }, global: { evil: 1 } })).toMatch(/Unknown/);
    expect(recipeProblem({ v: 1, base: { level: 1, style: "NORMAL" }, global: { noBeams: true, bgOpacity: 60 } })).toBeNull();
    expect(hasGlobal({ bgOpacity: 100 })).toBe(false);
    expect(hasGlobal({ noBeams: true })).toBe(true);
  });
});
