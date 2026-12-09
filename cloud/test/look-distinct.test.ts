import { describe, expect, it } from "vitest";
import { contrast, DEFAULT_FORM, FAMILIES, hueFor, lookFor, TEMPLATES, type Group, type Rank, type TemplateLook } from "../src/filter/template";

const KEY: Group[] = ["currency", "unique", "map", "gem", "gear"];
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** How far apart two looks' colors are: ground, text and the main drop colors. */
const colourDist = (a: TemplateLook, b: TemplateLook) =>
  (dist(a.ink, b.ink) + dist(a.paper, b.paper) + KEY.reduce((s, k) => s + dist(a.groups[k].hue, b.groups[k].hue), 0)) / (2 + KEY.length);
/** How many ways two looks are built differently, beyond color. */
function shapeDist(a: TemplateLook, b: TemplateLook): number {
  const fa = a.form ?? DEFAULT_FORM, fb = b.form ?? DEFAULT_FORM;
  let n = 0;
  for (const k of ["frame", "fill", "text", "beams", "icons"] as const) if (fa[k] !== fb[k]) n++;
  if (a.solidTop !== b.solidTop) n++;
  if (a.sizes.join() !== b.sizes.join()) n++;
  if (a.sounds.S[0] !== b.sounds.S[0] || (a.sounds.A?.[0] ?? "") !== (b.sounds.A?.[0] ?? "")) n++;
  if (a.tags.includes("minimal") !== b.tags.includes("minimal")) n++;
  // The newer build options: flaring beams, ghost labels, a map mark, color by value, growing labels.
  for (const k of ["flare", "ghost", "value", "grow"] as const) if (!!fa[k] !== !!fb[k]) n++;
  if (JSON.stringify(fa.mark ?? null) !== JSON.stringify(fb.mark ?? null)) n++;
  return n;
}

describe("every look is its own", () => {
  it("has plenty of looks in every family, including famous themes and game moods", () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(85);
    for (const f of FAMILIES) expect(TEMPLATES.filter((t) => t.family === f.id).length, f.id).toBeGreaterThanOrEqual(f.id === "signature" ? 2 : f.id === "exclusive" ? 4 : 3);
  });

  it("differs from every other look in color and in how it's built", () => {
    const close: string[] = [];
    for (let i = 0; i < TEMPLATES.length; i++) {
      for (let j = i + 1; j < TEMPLATES.length; j++) {
        const a = TEMPLATES[i], b = TEMPLATES[j];
        const c = colourDist(a, b), s = shapeDist(a, b);
        // Light and dark versions of one theme share a build on purpose: their colors are far apart.
        const ok = s >= 3 || (s >= 2 && c >= 40) || (s >= 1 && c >= 120);
        if (!ok) close.push(`${a.id}~${b.id} (color ${Math.round(c)}, build ${s})`);
      }
    }
    expect(close).toEqual([]);
  });

  it("keeps the drop's color somewhere on every shown label, and readable text", () => {
    const ranks: Rank[] = ["S", "A", "B", "C"];
    for (const t of TEMPLATES) {
      for (const g of KEY) {
        for (const r of ranks) {
          const s = lookFor(t, g, r);
          const h = hueFor(t, g, r);
          const carries = [s.text, s.bg, s.border].some((c) => c && dist(c, t.ink) > 30 && dist(c, h) < dist(c, t.ink) + 60);
          expect(carries, `${t.id} ${g} ${r}`).toBe(true);
          const bg = s.bg ? [0, 1, 2].map((k) => Math.round(s.bg![k] * (s.bg![3] / 255) + 30 * (1 - s.bg![3] / 255))) : [30, 30, 30];
          expect(contrast(s.text!, [...bg, 255] as never), `${t.id} ${g} ${r}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});
