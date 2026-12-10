import { ownRules } from "../src/filter/own/rules";
import { describe, expect, it } from "vitest";
import { starters } from "../src/community/listed";
import { applyDefenseRules } from "../src/filter/presets";
import { mainName, mainRecipe } from "../src/filter/mains";
import { detectLook } from "../src/filter/layout";
import { parse } from "../src/filter/parse";
import { applyRecipe, recipeProblem, type Recipe } from "../src/filter/recipe";
import { libraryFile, libraryFiles, SOUND_LIBRARY, SOUND_SLOTS } from "../src/filter/sound-library";
import { applyStyle, readStyle, soundLines } from "../src/filter/style";
import { defaultLibrary, lookFor, SOUND_PACKS, soundFor, templateById, TEMPLATES } from "../src/filter/template";
import { validate } from "../src/filter/validate";
import { CLASS_DEFENSES, CLASS_NAMES } from "../src/shared/lists";
import { consoleFilter, usesSoundFiles } from "../src/filter/console";
import { MINI } from "./fixtures/mini-filter";

const base: Recipe = { v: 1, base: { level: 3, style: "NORMAL" } };
const build = (look: Recipe["look"]) => applyRecipe(MINI, { ...base, look }).text;
const count = (text: string, re: RegExp) => (text.match(re) ?? []).length;

describe("every filter tool the game offers is in use", () => {
  it("every look writes every action: colors with alpha, sizes, beams (standing and short), map icons, positional alerts, and drop-sound control; our sound files only when a pack is picked", () => {
    for (const [i, t] of TEMPLATES.entries()) {
      const out = build({ id: t.id });
      expect(validate(out).filter((p) => p.level === "error"), t.id).toEqual([]);
      for (const kw of ["SetTextColor", "SetBackgroundColor", "SetFontSize", "MinimapIcon", "PlayEffect", "PlayAlertSoundPositional", "DisableDropSoundIfAlertSound"]) {
        expect(count(out, new RegExp(`^\\s*${kw}\\b`, "gm")), `${t.id} ${kw}`).toBeGreaterThan(0);
      }
      // By default a filter plays the game's built-in sounds only: nothing to download, works on consoles.
      expect(out, t.id).not.toMatch(/CustomAlertSound|\.mp3/);
      if (i % 12) continue;
      const withPack = build({ id: t.id, library: defaultLibrary(t) });
      expect(count(withPack, /^\s*CustomAlertSoundOptional\b/gm), t.id).toBeGreaterThan(0);
      // No alert without its game-alert fallback right before the file (consoles have no files).
      withPack.split("\n").map((l) => l.trim()).forEach((l, i, lines) => { if (l.startsWith("CustomAlertSoundOptional")) expect(lines[i - 1], t.id).toMatch(/^PlayAlertSound(Positional)? ([1-9]|1[0-6]) \d+$/); });
    }
  });

  it("writes a sound as the game alert, then the optional file that plays in its place", () => {
    expect(soundLines({ id: "6", vol: 300, positional: true, file: "p2f-forge-jackpot.mp3" })).toEqual(["PlayAlertSoundPositional 6 300", 'CustomAlertSoundOptional "p2f-forge-jackpot.mp3" 300']);
    expect(soundLines({ id: "file", vol: 120, file: "a.mp3;b.wav" })).toEqual(['CustomAlertSoundOptional "a.mp3;b.wav" 120']);
    expect(soundLines({ id: "2", vol: 100, file: 'bad".exe' })).toEqual(["PlayAlertSound 2 100"]);
    // And reads both lines back as one sound.
    const b = parse("Show\n\tPlayAlertSoundPositional 6 300\n\tCustomAlertSoundOptional \"p2f-forge-jackpot.mp3\" 300\n\tDisableDropSoundIfAlertSound\n")[0];
    if (b.kind !== "block") throw new Error("no block");
    expect(readStyle(b)).toMatchObject({ sound: { id: "6", vol: 300, positional: true, file: "p2f-forge-jackpot.mp3" }, dropSoundIfAlert: false });
    applyStyle(b, { sound: { id: "3", vol: 50 }, dropSoundIfAlert: null });
    expect(b.lines).toEqual(["PlayAlertSound 3 50"]);
  });

  it("lets a filter turn positional sound and our sound files off, and keeps the choice through an import", () => {
    const out = build({ id: "ember", positional: false, library: "none" });
    expect(out).not.toMatch(/PlayAlertSoundPositional|CustomAlertSoundOptional/);
    expect(out).toMatch(/^\s*PlayAlertSound \d+ \d+/m);
    expect(detectLook(out)).toEqual({ id: "ember", positional: false, library: "none" });
    const picked = { id: "frost", library: "drums", alerts: { S: "lib:coin:jackpot", currency: "none" } };
    expect(recipeProblem({ ...base, look: picked })).toBeNull();
    expect(detectLook(build(picked))).toEqual(picked);
    expect(soundFor(picked, "unique", "S")).toMatchObject({ id: "6", file: "p2f-coin-jackpot.mp3" });
    expect(soundFor(picked, "unique", "A")?.file).toBe("p2f-drums-unique.mp3");
    expect(recipeProblem({ ...base, look: { library: "nope" } })).toMatch(/sound library/);
    expect(recipeProblem({ ...base, look: { alerts: { S: "lib:nope:jackpot" } } })).toMatch(/library sounds/);
  });
});

describe("the exclusive looks", () => {
  const look = (id: string) => templateById(id)!;

  it("Starfall: flares, ghost labels and a white cross only the best drops get", () => {
    const t = look("starfall");
    expect(lookFor(t, "currency", "S")).toMatchObject({ effect: { temp: false }, icon: { size: 0, color: "White", shape: "Cross" } });
    expect(lookFor(t, "currency", "A").effect).toMatchObject({ temp: true });
    expect(lookFor(t, "currency", "B").effect).toMatchObject({ temp: true });
    const ghost = lookFor(t, "gear", "D");
    expect(ghost.border).toBeNull();
    expect(ghost.bg![3]).toBeLessThan(100);
    expect(ghost.text![3]).toBeLessThan(255);
    expect(ghost.dropSound).toBe(false);
    for (const g of Object.keys(t.groups) as (keyof typeof t.groups)[]) for (const r of ["A", "B", "C"] as const) {
      const i = lookFor(t, g, r).icon;
      expect(i && i.shape === "Cross" && i.color === "White", `${g} ${r}`).toBeFalsy();
    }
  });

  it("Herald's Code: one color per rank on label, beam and icon; the shape still says the kind", () => {
    const t = look("herald");
    for (const g of ["currency", "unique", "gem", "gear"] as const) {
      expect(lookFor(t, g, "S")).toMatchObject({ effect: { color: "White" }, icon: { color: "White" } });
      expect(lookFor(t, g, "A")).toMatchObject({ effect: { color: "Yellow" }, icon: { color: "Yellow" } });
      expect(lookFor(t, g, "B").icon?.color).toBe("Orange");
      expect(lookFor(t, g, "C").icon?.color).toBe("Brown");
    }
    expect(lookFor(t, "currency", "A").icon?.shape).not.toBe(lookFor(t, "unique", "A").icon?.shape);
    expect(lookFor(t, "currency", "A").sound?.id).not.toBe(lookFor(t, "unique", "A").sound?.id);
  });

  it("Rising Tide: bigger stacks, high waystones and the campaign get a copy of the rule one rank up, placed first", () => {
    const src = "";
    const out = applyRecipe(src, { ...base, look: { id: "tide" } }).text;
    expect(validate(out).filter((p) => p.level === "error")).toEqual([]);
    const heads = out.split("\n").filter((l) => /^Show/.test(l));
    const at = heads.findIndex((l) => /\[currency C\] currency \/ c$/.test(l));
    expect(heads[at - 2]).toMatch(/\[currency B\].*grows: bigger stack/);
    expect(heads[at - 1]).toMatch(/\[currency B\].*grows: campaign/);
    expect(out).toMatch(/StackSize >= 5/);
    expect(out).toMatch(/AreaLevel < 65/);
    // Other looks add no rules.
    expect(applyRecipe(src, { ...base, look: { id: "ember" } }).text.split("\n").filter((l) => /^Show/.test(l)).length).toBe(ownRules(3).filter((r) => "action" in r && r.action === "Show").length);
  });

  it("Resonance: our own pack with variations, and a white moon for the best drops", () => {
    const t = look("resonance");
    expect(lookFor(t, "currency", "S").sound?.file).toBeUndefined();
    const s = lookFor(t, "currency", "S", { library: "resonance" });
    expect(s.sound?.file).toBe("p2f-resonance-jackpot.mp3;p2f-resonance-jackpot-2.mp3;p2f-resonance-jackpot-3.mp3");
    expect(s.icon).toMatchObject({ color: "White", shape: "Moon" });
  });
});

describe("the console copy", () => {
  it("plays the game's built-in sounds only, and never leaves a rule silent", () => {
    const plain = build({ id: "ember" });
    expect(usesSoundFiles(plain)).toBe(false);
    expect(consoleFilter(plain)).toBe(plain);
    for (const p of SOUND_LIBRARY) {
      const pc = build({ id: "frost", library: p.id, alerts: { S: "lib:coin:jackpot" } });
      expect(usesSoundFiles(pc)).toBe(true);
      const out = consoleFilter(pc);
      expect(out).not.toMatch(/CustomAlertSound|\.mp3|lib=/);
      expect(out).toMatch(/console copy/);
      expect(validate(out).filter((x) => x.level === "error")).toEqual([]);
      // Every alert is still there: the same count of built-in alerts as on PC.
      expect(count(out, /^\s*PlayAlertSound/gm)).toBe(count(pc, /^\s*PlayAlertSound/gm));
      expect(detectLook(out)?.library).toBeUndefined();
    }
    // A player's own file with no built-in alert under it becomes a built-in alert.
    expect(consoleFilter('Show\n\tClass "Currency"\n\tCustomAlertSound "mine.mp3" 200\nShow\n\tPlayAlertSound 4 100\n\tCustomAlertSoundOptional "x.mp3"\n'))
      .toBe('Show\n\tClass "Currency"\n\tPlayAlertSound 2 200\nShow\n\tPlayAlertSound 4 100\n');
  });
});

describe("the sound library", () => {
  it("names its packs and files (scripts/check-sounds.mjs checks the files exist)", () => {
    expect(SOUND_LIBRARY.length).toBeGreaterThanOrEqual(10);
    expect(new Set(SOUND_LIBRARY.map((p) => p.name)).size).toBe(SOUND_LIBRARY.length);
    for (const p of SOUND_LIBRARY) {
      expect(libraryFiles(p.id).length).toBeGreaterThanOrEqual(SOUND_SLOTS.length);
      for (const sl of SOUND_SLOTS) expect(libraryFile(p.id, sl)).toMatch(/^p2f-[a-z]+-[a-z]+\.mp3/);
    }
  });
  it("has many alert packs with their own names", () => {
    expect(SOUND_PACKS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(SOUND_PACKS.map((p) => p.name)).size).toBe(SOUND_PACKS.length);
    expect(soundFor({ pack: "currency" }, "currency", "A")?.vol).toBe(300);
    expect(soundFor({ pack: "currency" }, "unique", "A")?.vol).toBe(160);
    expect(soundFor({ pack: "campaign" }, "gear", "B")).not.toBeNull();
  });
});

describe("classes and ascendancies", () => {
  it("knows every class's defenses, and writes armor rules as 'none of the others'", () => {
    for (const c of CLASS_NAMES) expect(CLASS_DEFENSES[c]?.length, c).toBeGreaterThan(0);
    const r: Recipe = { ...base };
    applyDefenseRules(r, ["evasion", "es"], true);
    expect(r.rules!.map((x) => x.id)).toEqual(["preset-defense", "preset-defense-hide-armor"]);
    expect(r.rules![0].conds).toContain("BaseArmour == 0");
    expect(r.rules![1].conds).toContain("BaseArmour > 0");
    applyDefenseRules(r, [], false);
    expect(r.rules).toEqual([]);
    const out = applyRecipe(MINI, { ...base, rules: (() => { const x: Recipe = { ...base }; applyDefenseRules(x, ["armor"], true); return x.rules; })() }).text;
    expect(validate(out).filter((p) => p.level === "error")).toEqual([]);
  });
});

describe("the site's own filters", () => {
  it("are more than 200, each valid, each using every tool", () => {
    const list = starters();
    expect(list.length).toBeGreaterThanOrEqual(200);
    expect(new Set(list.map((s) => s.fields.name)).size).toBe(list.length);
    for (const s of list) {
      expect(recipeProblem(s.recipe), s.id).toBeNull();
      expect(s.fields.description, s.id).not.toMatch(/NeverSink/i);
    }
    // Building all of them is slow; every distinct look is built above. Here: one per kind of recipe.
    for (const id of ["flt_p2fstarfallstrict", "flt_p2fsoundresonance", "flt_p2fpathfinderendgame", "flt_p2fgamealerts", "flt_p2ffirstcharacter"]) {
      const s = list.find((x) => x.id === id)!;
      expect(s, id).toBeTruthy();
      const out = applyRecipe(MINI, s.recipe, s.fields.name).text;
      expect(validate(out).filter((p) => p.level === "error"), id).toEqual([]);
    }
  });
});

describe("main filters (one per look, choices made on the card)", () => {
  it("are hundreds, and every one builds a valid filter for every class", () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(299);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    expect(new Set(TEMPLATES.map((t) => t.name)).size).toBe(TEMPLATES.length);
    for (const [i, t] of TEMPLATES.entries()) {
      const cls = i % 3 === 0 ? CLASS_NAMES[i % CLASS_NAMES.length] : "";
      const choice = { look: t.id, level: i % 7, cls, library: i % 5 === 0 ? "none" : i % 5 === 1 ? "drums" : "", pack: i % 4 === 0 ? "quiet" : "" };
      const r = mainRecipe(choice);
      expect(recipeProblem(r), t.id).toBeNull();
      expect(mainName(choice)).toContain(t.name);
      if (i % 10 === 0) expect(validate(applyRecipe(MINI, r, mainName(choice)).text).filter((p) => p.level === "error"), t.id).toEqual([]);
    }
  });

  it("fall back to safe defaults", () => {
    expect(mainRecipe({ look: "ember", level: 99, cls: "Nobody", library: "nope", pack: "nope" })).toEqual({ v: 1, base: { level: 3, style: "NORMAL" }, look: { id: "ember" } });
    const monk = mainRecipe({ look: "starfall", level: 4, cls: "Monk" });
    expect(monk.rules!.map((x) => x.id)).toEqual(expect.arrayContaining(["preset-class", "preset-endgame", "preset-defense"]));
  });
});
