/**
 * PoE2 1.0 load check: every filter the site, the editor's presets, the starters and the desktop
 * app get must name only item classes and item names the 1.0 game knows. The game refuses the
 * WHOLE filter over one unknown Class or BaseType (that is how every filter broke at 1.0: the old
 * "Shields" class was split in three). This test builds every look at every strictness, every
 * class, every sound choice and every starter, and fails on any name not in game-names.ts.
 * A new name goes into game-names.ts only after it is checked against the game's own list
 * (cloud/scripts/check-item-names.mjs on a PC) or seen loading in the game.
 */
import { describe, expect, it } from "vitest";
import { TEMPLATES, SOUND_PACKS } from "../src/filter/template";
import { mainRecipe } from "../src/filter/mains";
import { applyRecipe } from "../src/filter/recipe";
import { starters } from "../src/community/listed";
import { CLASS_NAMES, CLASS_WEAPONS } from "../src/shared/lists";
import { ENDGAME_GEAR } from "../src/filter/presets";
import { SOUND_LIBRARY } from "../src/filter/sound-library";
import { GAME_BASE_NAMES, GAME_BASE_PARTS, GAME_CLASSES, GAME_KEYWORDS, REMOVED_IN_1_0 } from "../src/filter/own/game-names";
import { validate } from "../src/filter/validate";
import pack from "../../data/adaptive/pack.json";

interface Used { classes: Set<string>; names: Set<string>; parts: Set<string>; keywords: Set<string>; errors: string[] }

function scan(text: string, label: string, u: Used): void {
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#") || /^(Show|Hide|Minimal)\b/.test(t)) continue;
    const kw = t.split(/\s+/)[0];
    u.keywords.add(kw);
    const values = [...t.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    if (kw === "Class") values.forEach((v) => u.classes.add(v));
    if (kw === "BaseType") values.forEach((v) => (/^BaseType\s*==/.test(t) ? u.names : u.parts).add(v));
  }
  for (const p of validate(text)) if (p.level === "error") u.errors.push(`${label} line ${p.line}: ${p.message}`);
}

function everyFilter(): Used {
  const u: Used = { classes: new Set(), names: new Set(), parts: new Set(), keywords: new Set(), errors: [] };
  for (const t of TEMPLATES) for (let level = 0; level < 7; level++) scan(applyRecipe("", mainRecipe({ look: t.id, level })).text, `${t.id}/${level}`, u);
  for (const cls of CLASS_NAMES) for (let level = 0; level < 7; level++) scan(applyRecipe("", mainRecipe({ look: "ember", level, cls })).text, `ember/${level}/${cls}`, u);
  for (const p of SOUND_PACKS) scan(applyRecipe("", mainRecipe({ look: "ember", level: 3, pack: p.id })).text, `pack ${p.id}`, u);
  for (const l of SOUND_LIBRARY) scan(applyRecipe("", mainRecipe({ look: "ember", level: 3, library: l.id })).text, `library ${l.id}`, u);
  for (const s of starters()) scan(applyRecipe("", s.recipe).text, s.id, u);
  return u;
}

const missing = (used: Set<string>, ok: Set<string>) => [...used].filter((x) => !ok.has(x)).sort();

describe("every filter loads in PoE2 1.0", () => {
  const used = everyFilter();

  it("has no syntax errors", () => expect(used.errors.slice(0, 20)).toEqual([]));
  it("names only item classes the game has", () => expect(missing(used.classes, GAME_CLASSES)).toEqual([]));
  it("names only items the game has", () => expect(missing(used.names, GAME_BASE_NAMES)).toEqual([]));
  it("matches parts of names only where the game has such an item", () => expect(missing(used.parts, GAME_BASE_PARTS)).toEqual([]));
  it("uses only filter keywords the game reads", () => expect(missing(used.keywords, GAME_KEYWORDS)).toEqual([]));
  it("never names an item 1.0 removed or renamed", () => {
    expect([...used.names].filter((n) => REMOVED_IN_1_0.has(n))).toEqual([]);
    expect([...GAME_BASE_NAMES].filter((n) => REMOVED_IN_1_0.has(n))).toEqual([]);
  });
  it("lists only real classes for presets and the desktop app's Adaptive Filtering", () => {
    const lists = [ENDGAME_GEAR, ...Object.values(CLASS_WEAPONS), pack.defence_classes, pack.weapon_classes];
    for (const c of Object.values(pack.classes)) if (c.weapons) lists.push(c.weapons);
    expect(missing(new Set(lists.flat()), GAME_CLASSES)).toEqual([]);
  });
});
