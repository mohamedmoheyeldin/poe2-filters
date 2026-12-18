import { describe, expect, it } from "vitest";
import { parse, serialize, tokens, type Block } from "../src/filter/parse";
import { applyChanges, applyRecipe, HIDDEN, itemTiers, recipeHash, recipeProblem, tierLists, type ApplyReport, type Recipe } from "../src/filter/recipe";
import { readStyle } from "../src/filter/style";
import { checkLine, validate } from "../src/filter/validate";
import { evaluate, parseCopiedItem } from "../src/filter/match";
import { detectBase, diffToRecipe } from "../src/filter/diff";
import { blockDistance, fingerprint, newBlocks, normalize } from "../src/filter/fingerprint";
import { summaryFromRecipe, summaryFromText, typeTitles } from "../src/filter/summary";
import { BROKEN, MINI } from "./fixtures/mini-filter";

/** These tests check the recipe mechanics on a small set of tagged rules. The looks: see template.test.ts. */
const base: Recipe = { v: 1, base: { level: 3, style: "NORMAL" } };
const changes = (text: string, r: Recipe) => {
  const report: ApplyReport = { skipped: [] };
  return { text: serialize(applyChanges(parse(text), r, report)), report };
};
const currency = (text: string) => itemTiers(tierLists(parse(text)).get("currency")!);
const item = { class: "Stackable Currency", rarity: "Normal" as const, areaLevel: 80, stackSize: 1 };

describe("parse", () => {
  it("round-trips the filter text exactly", () => {
    expect(serialize(parse(MINI))).toBe(MINI);
  });
  it("reads type and tier tags", () => {
    const b = parse(MINI).find((n) => n.kind === "block" && n.tier === "a") as Block;
    expect(b.type).toBe("currency");
    expect(b.lines[1]).toBe('BaseType == "Chaos Orb" "Orb of Annulment"');
  });
  it("tokenizes quoted values and drops comments", () => {
    expect(tokens('BaseType == "Divine Orb" "Mirror" # note')).toEqual(["BaseType", "==", "Divine Orb", "Mirror"]);
  });
});

describe("recipe", () => {
  it("leaves the rules unchanged apart from the header when there are no changes", () => {
    const out = changes(MINI, base).text;
    const body = (t: string) => t.slice(t.indexOf("\n\n"));
    expect(body(out)).toBe(body(MINI));
  });
  it("puts poe2filters.com's header and license on every filter, and nobody else's name", () => {
    const out = applyRecipe("", { ...base, meta: { coauthor: "Exile#1234" } }, "Ranger league start").text;
    expect(out).toMatch(/^#  filter \.+ Ranger league start$/m);
    expect(out).toMatch(/^#  version \.+ 0\.1\.0$/m);
    expect(out).toMatch(/^#  made by \.+ poe2filters\.com with Exile#1234$/m);
    expect(out).toContain("poe2filters.com's own item dictionary and rules");
    expect(out).toContain("Credit: poe2filters.com by Mohamed Moheyeldin");
    expect(out).toContain("https://creativecommons.org/licenses/by/4.0/");
    expect(out).not.toMatch(/patreon/i);
    expect(validate(out).filter((p) => p.level === "error")).toEqual([]);
    expect(detectBase(out)).toEqual({ level: 3, style: "NORMAL" });
    // The player's own version number is used as given.
    expect(applyRecipe("", { ...base, meta: { version: "2.3.1" } }).text).toMatch(/^#  version \.+ 2\.3\.1$/m);
    // A recipe from the time the retired look could be picked draws in the site's own look.
    expect(applyRecipe("", { ...base, look: { id: "neversink" } }).text).toBe(applyRecipe("", base).text);
  });
  it("moves items between tiers and hides items", () => {
    const r: Recipe = { ...base, tiers: { currency: { "Chaos Orb": "s", "Orb of Alchemy": HIDDEN } } };
    const out = changes(MINI, r);
    const where = currency(out.text);
    expect(where.get("Chaos Orb")).toBe("s");
    expect(where.get("Orb of Alchemy")).toBe("poe2filters_hidden");
    expect(evaluate(parse(out.text), { ...item, baseType: "Orb of Alchemy" }).style.hide).toBe(true);
    expect(out.report.skipped).toEqual([]);
  });
  it("comments out a tier whose last item moved away", () => {
    const r: Recipe = { ...base, tiers: { currency: { "Exalted Orb": "a", "Orb of Alchemy": "a" } } };
    const out = changes(MINI, r).text;
    expect(out).toMatch(/^# Show # %H6 \$type->currency \$tier->c/m);
    expect(validate(out).filter((p) => p.level === "error")).toEqual([]);
  });
  it("reports changes that no longer fit", () => {
    const r: Recipe = { ...base, tiers: { currency: { "Chaos Orb": "zz" } }, styles: { "nope|x": { size: 40 } } };
    expect(changes(MINI, r).report.skipped).toHaveLength(2);
  });
  it("changes looks, removes beams, and shifts all sizes", () => {
    const r: Recipe = { ...base, styles: { "currency|s": { bg: [0, 0, 255, 255], effect: null, sound: { id: "3", vol: 200 } } }, fontShift: -5 };
    const nodes = parse(changes(MINI, r).text);
    const s = nodes.find((n) => n.kind === "block" && n.tier === "s") as Block;
    const st = readStyle(s);
    expect(st.bg).toEqual([0, 0, 255, 255]);
    expect(st.effect).toBeUndefined();
    expect(st.sound).toEqual({ id: "3", vol: 200 });
    expect(st.size).toBe(40);
  });
  it("puts custom rules and free text first, so they win", () => {
    const r: Recipe = {
      ...base,
      top: 'Show\n\tBaseType == "Gold"\n\tSetFontSize 20',
      rules: [{ id: "r1", on: true, name: "Exalts big", action: "Show", conds: ['BaseType == "Exalted Orb"'], style: { size: 45, text: [1, 2, 3, 255] }, cont: false }],
      bottom: "Hide",
    };
    const text = applyRecipe("", r).text;
    const nodes = parse(text);
    const ex = evaluate(nodes, { ...item, baseType: "Exalted Orb" });
    expect((nodes[ex.decided!] as Block).tier).toBe("r1");
    expect(ex.style.text).toEqual([1, 2, 3, 255]);
    const gold = evaluate(nodes, { ...item, class: "Gold", baseType: "Gold", stackSize: 900 });
    expect(gold.style.size).toBe(20);
    expect(validate(text).filter((p) => p.level === "error")).toEqual([]);
  });
  it("hashes recipes stably regardless of key order", async () => {
    const a = await recipeHash({ v: 1, base: { level: 1, style: "VAAL" }, fontShift: 2 });
    const b = await recipeHash({ fontShift: 2, base: { style: "VAAL", level: 1 }, v: 1 } as Recipe);
    expect(a).toBe(b);
  });
  it("rejects bad recipes", () => {
    expect(recipeProblem({ v: 2 })).toMatch(/version/);
    expect(recipeProblem({ v: 1, base: { level: 1, style: "X" }, rules: [{ id: "bad id!", conds: [] }] })).toMatch(/id/);
    expect(recipeProblem(base)).toBeNull();
  });
});

describe("mod lists", () => {
  it("replaces a rule's mod list, and comments the rule out when emptied", () => {
    const out = changes(MINI, { ...base, mods: { "exoticmods|cmboots": ["Hellion's", "of the Sniper"] } });
    expect(out.text).toContain(`HasExplicitMod >=1 "Hellion's" "of the Sniper"`);
    expect(out.report.skipped).toEqual([]);
    const off = changes(MINI, { ...base, mods: { "exoticmods|cmboots": [] } }).text;
    expect(off).toMatch(/^# Show # %D6 \$type->exoticmods \$tier->cmboots/m);
    expect(changes(MINI, { ...base, mods: { "nope|x": ["a"] } }).report.skipped).toHaveLength(1);
  });
  it("is described and recovered on import", () => {
    const r: Recipe = { ...base, mods: { "exoticmods|cmboots": ["Merciless"] } };
    expect(summaryFromRecipe(MINI, r).map((l) => l.change)).toContain("cmboots: mods changed (1 mod)");
  });
});

describe("validate", () => {
  it("accepts the fixture", () => {
    expect(validate(MINI).filter((p) => p.level === "error")).toEqual([]);
  });
  it("explains every broken line", () => {
    const p = validate(BROKEN);
    const at = (n: number) => p.filter((x) => x.line === n).map((x) => x.level);
    expect(at(2)).toContain("error"); // color 300
    expect(at(3)).toContain("error"); // size 99
    expect(at(4)).toContain("error"); // beam color
    expect(at(5)).toContain("error"); // icon size
    expect(at(6)).toContain("error"); // missing quote
    expect(at(7)).toContain("error"); // rarity
    expect(at(8)).toContain("warning"); // unknown keyword
    expect(at(9)).toContain("error"); // not indented
    expect(at(11)).toContain("error"); // outside a rule
  });
  it("checks single lines for the rule builder", () => {
    expect(checkLine("AreaLevel >= 65")).toBeNull();
    expect(checkLine("Rarity <= Magic")).toBeNull();
    expect(checkLine("StackSize >= lots")?.level).toBe("error");
    expect(checkLine("DisableDropSound True")).toBeNull();
  });
});

describe("match", () => {
  const nodes = parse(MINI);
  it("uses the first matching rule", () => {
    const r = evaluate(nodes, { ...item, baseType: "Chaos Orb" });
    expect((nodes[r.decided!] as Block).tier).toBe("a");
  });
  it("adds the look of Continue rules", () => {
    const r = evaluate(nodes, { class: "Rings", rarity: "Rare", baseType: "Ruby Ring", areaLevel: 80, itemLevel: 84 });
    expect(r.continued).toHaveLength(1);
    expect(r.style.border).toEqual([200, 200, 200, 255]);
  });
  it("reads an item copied in game", () => {
    const it = parseCopiedItem("Item Class: Stackable Currency\nRarity: Currency\nDivine Orb\n--------\nStack Size: 3/20\n", ["Divine Orb"]);
    expect(it).toMatchObject({ class: "Stackable Currency", baseType: "Divine Orb", stackSize: 3, rarity: "Normal" });
    const ring = parseCopiedItem("Item Class: Rings\nRarity: Magic\nGlowing Ruby Ring of the Whale\n--------\nItem Level: 79\nCorrupted\n", ["Ruby Ring", "Ring"]);
    expect(ring).toMatchObject({ baseType: "Ruby Ring", itemLevel: 79, corrupted: true });
  });
});

describe("import (.filter -> recipe)", () => {
  it("finds the base and recovers moves and looks", () => {
    expect(detectBase(MINI)).toEqual({ level: 3, style: "NORMAL" });
    const r: Recipe = { ...base, tiers: { currency: { "Chaos Orb": "s" } }, styles: { "currency|a": { size: 30 } } };
    const made = applyRecipe("", r).text;
    const back = diffToRecipe("", made, base.base).recipe;
    expect(back.tiers).toEqual({ currency: { "Chaos Orb": "s" } });
    expect(back.styles).toEqual({ "currency|a": { size: 30 } });
  });
  it("reads a tier's look from its plain rule, not the louder copy for stacks", () => {
    const made = applyRecipe("", base).text;
    const nodes = parse(made);
    const plain = nodes.find((n): n is Block => n.kind === "block" && n.type === "currency" && n.tier === "b" && !n.lines.some((l) => l.startsWith("StackSize")));
    const stack = nodes.find((n): n is Block => n.kind === "block" && n.type === "currency" && n.tier === "b" && n.lines.some((l) => l.startsWith("StackSize")));
    expect(stack && plain && nodes.indexOf(stack) < nodes.indexOf(plain)).toBe(true);
    plain!.lines = plain!.lines.map((l) => (l.startsWith("SetFontSize") ? "SetFontSize 19" : l));
    const back = diffToRecipe("", serialize(nodes), base.base).recipe;
    expect(back.styles?.["currency|b"]).toEqual({ size: 19 });
  });
});

describe("fingerprint", () => {
  it("ignores comments, spacing and line order inside a rule", async () => {
    const a = 'Show\n\tBaseType == "A"\n\tSetFontSize 40 # big\n';
    const b = 'Show # same rule\n\tSetFontSize   40\n\tBaseType == "A"\n';
    expect((await fingerprint(a)).contentHash).toBe((await fingerprint(b)).contentHash);
  });
  it("counts moving a rule as a change", async () => {
    const x = 'Show\n\tBaseType == "A"\n\nHide\n\tBaseType == "B"\n';
    const y = 'Hide\n\tBaseType == "B"\n\nShow\n\tBaseType == "A"\n';
    const fx = await fingerprint(x);
    const fy = await fingerprint(y);
    expect(fx.contentHash).not.toBe(fy.contentHash);
    expect(newBlocks(fx.blockHashes, fy.blockHashes)).toBe(0);
    expect(blockDistance(fx.blockHashes, fy.blockHashes)).toBe(2);
  });
  it("normalizes every enabled rule", () => {
    expect(normalize(MINI)).toHaveLength(10);
  });
});

describe("summary", () => {
  it("describes recipe changes in plain words", () => {
    const lines = summaryFromRecipe(MINI, {
      ...base,
      tiers: { currency: { "Chaos Orb": "s", "Orb of Alchemy": HIDDEN } },
      styles: { "currency|s": { sound: { id: "2", vol: 300 }, effect: null } },
      rules: [{ id: "x", on: true, name: "Mine", action: "Hide", conds: ['BaseType == "Scroll of Wisdom"'], style: {}, cont: false }],
    });
    const text = lines.map((l) => `${l.area}: ${l.change}`).join("\n");
    expect(text).toContain("Chaos Orb moved from A tier to S tier");
    expect(text).toContain("Orb of Alchemy hidden (was C tier)");
    expect(text).toContain("S tier: sound changed, light beam removed");
    expect(text).toContain("Hides Scroll of Wisdom");
    expect(lines.map((l) => l.area)).toContain("Currency");
  });
  it("counts rule changes between two texts", () => {
    const changed = "Hide\n\tAreaLevel < 2\n\n" + changes(MINI, { ...base, styles: { "currency|s": { size: 30 } } }).text;
    const s = summaryFromText(MINI, changed);
    expect(s).toContainEqual({ area: "Currency", change: "1 rule changed" });
    expect(s).toContainEqual({ area: "New rules", change: "1 rule added" });
  });
  it("names sections", () => {
    expect(typeTitles(parse(MINI)).get("uniques")).toBe("Uniques");
  });
});
