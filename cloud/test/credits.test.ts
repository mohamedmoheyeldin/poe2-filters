import { describe, expect, it } from "vitest";
import { FAMILIES, TEMPLATES } from "../src/filter/template";
import { PALETTE_CREDITS } from "../src/shared/credits";

describe("credits", () => {
  it("list every palette a look uses on the credits page", () => {
    const listed = new Set(PALETTE_CREDITS.flatMap((c) => c.looks));
    for (const t of TEMPLATES.filter((t) => t.credit)) expect(listed, t.id).toContain(t.id);
    for (const id of listed) expect(TEMPLATES.find((t) => t.id === id)?.credit, id).toBeTruthy();
  });

  it("keep outside names out of look names, taglines and descriptions (footer and /about#credits only)", () => {
    const outside = /\bMIT\b|licen[cs]e|poe\.ninja|Okabe|Dracula|Tokyo Night|Solarized|\bNord\b|Gruvbox|Catppuccin|One Dark|One Light|Rosé Pine|Everforest|Kanagawa|Night Owl|\bAyu\b|Shades of Purple|Cobalt2|SynthWave '84/;
    for (const t of TEMPLATES) for (const text of [t.name, t.tagline, t.description]) expect(text ?? "", t.id).not.toMatch(outside);
    for (const f of FAMILIES) expect(f.text, f.id).not.toMatch(outside);
  });
});
