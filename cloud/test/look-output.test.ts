/**
 * Every look really draws itself in the game. look-distinct.test.ts compares the looks' designs;
 * this test reads the built .filter files, the way the game will, and checks for every look at
 * every strictness (plus every text size, class, sound choice and starter):
 *   - every shown label sets its own text color, background and size (no rule falls back to the
 *     game's plain gray-on-black because the look forgot it);
 *   - each label's text, frame, fill, size, beam, map icon and alert are exactly the look's
 *     design for that kind of drop and rank (lookFor), so no base rule's old style leaks through;
 *   - every value is one the game accepts (colors 0-255, font 1-45, beam/icon colors and shapes,
 *     icon size 0-2, alert 1-16 at volume 0-300);
 *   - no two looks build the same file, and any two looks differ on at least half the labels.
 */
import { describe, expect, it } from "vitest";
import { mainRecipe } from "../src/filter/mains";
import { applyRecipe, type Recipe } from "../src/filter/recipe";
import { parse, type Block } from "../src/filter/parse";
import { COLORS, readStyle, SHAPES, type Style } from "../src/filter/style";
import { lookFor, SOUND_PACKS, templateById, TEMPLATES, type Group, type Rank } from "../src/filter/template";
import { SOUND_LIBRARY } from "../src/filter/sound-library";
import { TEXT_SIZES } from "../src/filter/counts";
import { CLASS_NAMES } from "../src/shared/lists";
import { starters } from "../src/community/listed";

const TAG = /^\s*#\s*\[([a-z]+) ([SABCDEF])\]/;
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const KEYS = ["text", "border", "bg", "effect", "icon", "sound"] as const;

/** Problems in one built filter; `labels` collects each rule's look, for comparing looks. */
function audit(label: string, recipe: Recipe, labels?: Map<string, string>): string[] {
  const out: string[] = [];
  const t = templateById(recipe.look?.id)!;
  const shift = recipe.fontShift ?? 0;
  // Starters with whole-filter edits (recipe.global: bigger labels, sizes squeezed) set sizes on purpose.
  const ownSizes = !recipe.global;
  for (const b of parse(applyRecipe("", recipe).text).filter((n): n is Block => n.kind === "block")) {
    const s = readStyle(b);
    const where = `${label}: ${b.rest.trim().slice(0, 60)}`;
    if (labels) {
      // Keyed by the rule's header (numbered when it repeats), so looks that add rules still line up.
      let key = b.rest.trim();
      for (let n = 2; labels.has(key); n++) key = `${b.rest.trim()} #${n}`;
      labels.set(key, JSON.stringify([s.text, s.border, s.bg, s.size, s.effect, s.icon]));
    }
    // Values the game accepts (one bad value and the game refuses the whole filter).
    for (const c of [s.text, s.border, s.bg]) if (c && c.some((v) => !Number.isInteger(v) || v < 0 || v > 255)) out.push(`${where} color ${c}`);
    if (s.size != null && !(Number.isInteger(s.size) && s.size >= 1 && s.size <= 45)) out.push(`${where} font ${s.size}`);
    if (s.effect && !COLORS.includes(s.effect.color)) out.push(`${where} beam ${s.effect.color}`);
    if (s.icon && (!COLORS.includes(s.icon.color) || !SHAPES.includes(s.icon.shape) || ![0, 1, 2].includes(s.icon.size))) out.push(`${where} icon ${JSON.stringify(s.icon)}`);
    if (s.sound && (!/^([1-9]|1[0-6])$/.test(s.sound.id) || s.sound.vol < 0 || s.sound.vol > 300)) out.push(`${where} sound ${JSON.stringify(s.sound)}`);
    if (b.action !== "Show") continue;
    // Every shown label is fully styled.
    if (!s.text || !s.bg || s.size == null) out.push(`${where} falls back to the game's default look`);
    const m = TAG.exec(b.rest);
    if (!m || b.lines.some((l) => /^\s*Continue\b/.test(l))) continue;
    // ...and styled exactly as the look designs it.
    const want: Style = lookFor(t, m[1] as Group, m[2] as Rank, recipe.look ?? {});
    const rarity = b.lines.some((l) => /^\s*Rarity\s+(==?\s+)?(Normal|Magic|Rare|Unique)\s*$/.test(l));
    for (const k of KEYS) {
      if (k === "text" && rarity) continue; // gear for one rarity keeps the game's rarity color
      if (!same(s[k], want[k])) out.push(`${where} ${k} ${JSON.stringify(s[k])}, look wants ${JSON.stringify(want[k])}`);
    }
    const size = want.size == null ? null : Math.max(18, Math.min(45, want.size + shift));
    if (ownSizes && !same(s.size, size)) out.push(`${where} size ${s.size}, look wants ${size}`);
  }
  return out;
}

describe("every look draws its own design in the built filter", () => {
  const byLevel: Map<string, Map<string, string>>[] = [];

  it("styles every label as designed, at every strictness", () => {
    const bad: string[] = [];
    for (let level = 0; level < 7; level++) {
      byLevel[level] = new Map();
      for (const t of TEMPLATES) {
        const labels = new Map<string, string>();
        bad.push(...audit(`${t.id}/${level}`, mainRecipe({ look: t.id, level }), labels));
        byLevel[level].set(t.id, labels);
      }
    }
    expect(bad.slice(0, 20)).toEqual([]);
  }, 120_000);

  it("keeps every look as designed at every text size", () => {
    const bad: string[] = [];
    for (const t of TEMPLATES) for (const size of Object.keys(TEXT_SIZES)) bad.push(...audit(`${t.id}/${size}`, mainRecipe({ look: t.id, level: 3, size })));
    expect(bad.slice(0, 20)).toEqual([]);
  }, 120_000);

  it("keeps the look with every class, sound choice and starter", () => {
    const bad: string[] = [];
    for (const cls of CLASS_NAMES) for (const look of ["ember", "frost", "tide", "procompact", "herald"]) for (const size of ["", "xlarge"]) bad.push(...audit(`${look}/${cls}/${size}`, mainRecipe({ look, level: 3, cls, size })));
    for (const p of SOUND_PACKS) bad.push(...audit(`pack ${p.id}`, mainRecipe({ look: "ember", level: 3, pack: p.id })));
    for (const l of SOUND_LIBRARY) bad.push(...audit(`library ${l.id}`, mainRecipe({ look: "ember", level: 3, library: l.id })));
    for (const s of starters()) bad.push(...audit(s.id, s.recipe));
    expect(bad.slice(0, 20)).toEqual([]);
  }, 120_000);

  it("never builds two looks alike", () => {
    const close: string[] = [];
    for (let level = 0; level < 7; level++) {
      const looks = [...byLevel[level]];
      for (let i = 0; i < looks.length; i++) {
        for (let j = i + 1; j < looks.length; j++) {
          const a = looks[i][1], b = looks[j][1];
          let both = 0, differ = 0;
          for (const [key, v] of a) if (b.has(key)) { both++; if (b.get(key) !== v) differ++; }
          if (both < 100 || differ < both / 2) close.push(`${looks[i][0]}~${looks[j][0]} at ${level}: ${differ}/${both} labels differ`);
        }
      }
    }
    expect(close).toEqual([]);
  }, 120_000);
});
