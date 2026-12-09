import { describe, expect, it } from "vitest";
import { parse, type Block } from "../src/filter/parse";
import { applyRecipe, recipeProblem, type Recipe } from "../src/filter/recipe";
import { readStyle } from "../src/filter/style";
import { validate } from "../src/filter/validate";
import { detectBase, diffToRecipe } from "../src/filter/diff";
import { detectLook, sectionOf } from "../src/filter/layout";
import { summaryFromRecipe } from "../src/filter/summary";
import { beamName, contrast, FAMILIES, soundFor, SOUND_PACKS, GROUP_SHAPE, groupOf, lookFor, rankOf, TEMPLATES, type Group, type Rank } from "../src/filter/template";
import { MINI } from "./fixtures/mini-filter";

const base: Recipe = { v: 1, base: { level: 3, style: "NORMAL" } };
const blockOf = (text: string, tier: string) => parse(text).find((n) => n.kind === "block" && n.tier === tier) as Block;

describe("poe2filters.com looks", () => {
  it("are the default: our header, layout and credits, NeverSink's notice kept", () => {
    const out = applyRecipe(MINI, { ...base, meta: { coauthor: "Exile#1234" } }, "Ranger league start").text;
    const head = out.slice(0, out.indexOf("\n\n"));
    expect(head).toMatch(/^#::\s+RANGER LEAGUE START$/m);
    expect(head).toMatch(/^#  made by \.+ poe2filters\.com with Exile#1234$/m);
    expect(head).toMatch(/Emberforge, an original poe2filters\.com look \[look:ember\]/);
    expect(head).toMatch(/^#  strictness \.+ Strict$/m);
    expect(head).not.toMatch(/AUTHOR:|another tool|patreon|NeverSink's Indepth Loot Filter - for/i);
    expect(out).toMatch(/^#:: 01 :: Gold$/m);
    expect(out).toMatch(/^#:: 02 :: Currency$/m);
    expect(out).not.toMatch(/\[\[\d+\]\]|^#={10,}/m);
    expect(out).toMatch(/#:: CREDITS[\s\S]*Copyright \(c\) 2026 NeverSink[\s\S]*permission notice shall be included/);
    expect(validate(out).filter((p) => p.level === "error")).toEqual([]);
    expect(detectBase(out)).toEqual({ level: 3, style: "NORMAL" });
    expect(detectLook(out)).toEqual({ id: "ember" });
  });

  it("replace every color, size, beam, icon and sound with their own, and keep the type and tier tags", () => {
    const out = applyRecipe(MINI, base).text;
    const s = blockOf(out, "s");
    expect(s.rest).toBe(" # [currency S] currency / s");
    expect(s.type).toBe("currency");
    expect(s.tier).toBe("s");
    expect(readStyle(s)).toMatchObject({ size: 45, bg: [255, 150, 44, 255], effect: { color: "Orange", temp: false }, icon: { size: 0, color: "Orange", shape: "Kite" }, sound: { id: "16", vol: 300 } });
    // NeverSink's own values are gone.
    expect(out).not.toMatch(/MinimapIcon 0 Red Star|PlayAlertSound 6 300|SetBackgroundColor 245 105 90/);
    expect(out).not.toMatch(/%[HD]\d|![a-z]+_[a-z0-9]+/);
    // Rank A gets a beam, icon and sound even where NeverSink's rule had none at that spot.
    expect(readStyle(blockOf(out, "a"))).toMatchObject({ effect: { color: "Orange", temp: false }, icon: { shape: "Kite" } });
    // Uniques and gold have their own shapes.
    expect(readStyle(blockOf(out, "t1")).icon?.shape).toBe("UpsideDownHouse");
    expect(readStyle(blockOf(out, "stack3")).effect).toEqual({ color: "Yellow", temp: true });
  });

  it("write every rule in our own format: tag, four-space indent, match first, look in a fixed order", () => {
    const out = applyRecipe(MINI, base).text;
    expect(out).not.toMatch(/\$type->|\$tier->|^\t/m);
    const blocks = parse(out).filter((n): n is Block => n.kind === "block");
    expect(blocks.length).toBeGreaterThan(5);
    for (const b of blocks) {
      expect(b.rest, b.rest).toMatch(/^ # (\[[a-z]+ [SABCDEF]\] )?\S+ \/ \S+/);
      expect(b.indent).toBe("    ");
      const kws = b.lines.map((l) => l.split(" ")[0]);
      const look = ["SetTextColor", "SetBorderColor", "SetBackgroundColor", "SetFontSize", "MinimapIcon", "PlayEffect", "PlayAlertSound"];
      const at = kws.map((k) => look.indexOf(k)).filter((i) => i >= 0);
      expect(at, b.rest).toEqual([...at].sort((x, y) => x - y));
      const firstLook = kws.findIndex((k) => look.includes(k));
      if (firstLook >= 0) expect(kws.slice(firstLook).every((k) => look.includes(k) || /Sound|^Continue$/.test(k)), b.rest).toBe(true);
      if (kws.includes("Continue")) expect(kws[kws.length - 1]).toBe("Continue");
    }
    // The same rules as NeverSink's, line for line, only in another order.
    const ns = parse(applyRecipe(MINI, { ...base, look: { id: "neversink" } }).text).filter((n): n is Block => n.kind === "block");
    expect(blocks.map((b) => `${b.type}/${b.tier}`)).toEqual(ns.map((b) => `${b.type}/${b.tier}`));
    for (let i = 0; i < blocks.length; i++) {
      const cond = (b: Block) => b.lines.filter((l) => !/^(Set|Play|Minimap|Custom|Disable|Enable)/.test(l)).sort();
      expect(cond(blocks[i])).toEqual(cond(ns[i]));
    }
  });

  it("let players pick a sound pack and their own alerts, and keep them through an import", () => {
    // Every alert plays from where the drop fell, with our own sound file in front of the game's alert.
    expect(soundFor({ pack: "onetone" }, "currency", "A")).toEqual({ id: "6", vol: 210, positional: true, file: "p2f-forge-currency.mp3" });
    expect(soundFor({ pack: "onetone", positional: false, library: "none" }, "currency", "A")).toEqual({ id: "6", vol: 210 });
    expect(soundFor({ pack: "bigonly" }, "currency", "A")).toBeNull();
    expect(soundFor({ pack: "bykind" }, "unique", "A")?.id).toBe("13");
    // A kind beats a rank, "none" silences, and a pick sounds even where the look is silent.
    expect(soundFor({ alerts: { A: "4", currency: "2" } }, "currency", "A")?.id).toBe("2");
    expect(soundFor({ alerts: { A: "4" } }, "unique", "A")?.id).toBe("4");
    expect(soundFor({ alerts: { unique: "none" } }, "unique", "S")).toBeNull();
    expect(soundFor({ alerts: { B: "5" } }, "gear", "B")?.id).toBe("5");
    expect(soundFor({}, "gear", "B")).toBeNull();
    for (const p of SOUND_PACKS) expect(recipeProblem({ ...base, look: { pack: p.id } }), p.id).toBeNull();
    expect(recipeProblem({ ...base, look: { pack: "nope" } })).toMatch(/sound pack/);
    expect(recipeProblem({ ...base, look: { alerts: { S: "17" } } })).toMatch(/1 to 16/);
    const look = { id: "metrodark", pack: "bykind", alerts: { S: "6", currency: "none" } };
    const out = applyRecipe(MINI, { ...base, look }).text;
    expect(validate(out).filter((p) => p.level === "error")).toEqual([]);
    expect(detectLook(out)).toEqual(look);
    expect(readStyle(blockOf(out, "s")).sound).toBeFalsy();
    expect(out).toMatch(/Colors from the Tokyo Night theme/);
  });

  it("all validate and all look different", () => {
    const seen = new Set<string>();
    for (const t of TEMPLATES) {
      const out = applyRecipe(MINI, { ...base, look: { id: t.id } }).text;
      expect(validate(out).filter((p) => p.level === "error"), t.id).toEqual([]);
      seen.add(JSON.stringify(readStyle(blockOf(out, "s"))));
    }
    expect(seen.size).toBe(TEMPLATES.length);
  });

  it("are many, each in a family, with unique ids and names", () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(25);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    expect(new Set(TEMPLATES.map((t) => t.name)).size).toBe(TEMPLATES.length);
    const fams = new Set<string>(FAMILIES.map((f) => f.id));
    for (const t of TEMPLATES) expect(fams.has(t.family), t.id).toBe(true);
    for (const f of FAMILIES) expect(TEMPLATES.some((t) => t.family === f.id), f.id).toBe(true);
  });

  it("keep every label's text readable: at least 4.5:1 against its label on a dark ground", () => {
    const bad: string[] = [];
    for (const t of TEMPLATES) {
      for (const g of Object.keys(GROUP_SHAPE) as Group[]) {
        for (const r of ["S", "A", "B", "C", "D", "E"] as Rank[]) {
          const s = lookFor(t, g, r);
          const a = s.bg![3] / 255;
          const bg = [0, 1, 2].map((i) => Math.round(s.bg![i] * a + 30 * (1 - a))).concat(255) as [number, number, number, number];
          const cr = contrast(s.text!, bg);
          if (cr < 4.45) bad.push(`${t.id} ${g} ${r} ${cr.toFixed(2)}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("Parchment has light, solid labels with dark text", () => {
    const p = TEMPLATES.find((t) => t.id === "parchment")!;
    const c = lookFor(p, "currency", "C");
    expect(c.bg![3]).toBe(255);
    expect(c.bg![0] + c.bg![1] + c.bg![2]).toBeGreaterThan(500);
    expect(c.text![0] + c.text![1] + c.text![2]).toBeLessThan(300);
  });

  it("pick the nearest beam color name", () => {
    expect(beamName([255, 40, 40])).toBe("Red");
    expect(beamName([255, 170, 0])).toBe("Orange");
    expect(beamName([60, 230, 255])).toBe("Cyan");
    expect(beamName([250, 250, 255])).toBe("White");
    expect(beamName([120, 120, 120])).toBe("Grey");
    expect(beamName([255, 60, 200])).toBe("Pink");
  });

  it("quiet, loud and minimal options change sounds and beams", () => {
    const t = TEMPLATES[0];
    expect(lookFor(t, "currency", "A", { sounds: "quiet" }).sound).toBeNull();
    expect(lookFor(t, "gear", "B", { sounds: "loud" }).sound?.vol).toBe(300);
    expect(lookFor(t, "currency", "B", { minimal: true }).effect).toBeNull();
    const out = applyRecipe(MINI, { ...base, look: { id: "frost", minimal: true, sounds: "quiet" } }).text;
    expect(detectLook(out)).toEqual({ id: "frost", minimal: true, sounds: "quiet" });
  });

  it("keep the game's rarity colors on gear text, and always sound for unknown items", () => {
    const text = `${MINI}\nShow # %D6 $type->rr $tier->x !gear_highlightdrop2\n\tRarity Rare\n\tClass == "Rings"\n\tSetTextColor 10 10 10 255\n\tSetFontSize 40\n`;
    const t = readStyle(blockOf(applyRecipe(text, base).text, "x")).text!;
    expect(t[0]).toBeGreaterThan(240);
    expect(t[1]).toBeGreaterThan(240);
    expect(t[2]).toBeLessThan(200); // yellow, like the game's rares
    expect(lookFor(TEMPLATES[0], "unknown", "A", { sounds: "quiet" }).sound).not.toBeNull();
  });

  it("leave rules that only mark items for later rules (Continue) marking, in their own colors", () => {
    const text = `${MINI}\nShow # $type->decorators->rareeg $tier->corrupted !exotics_corrupt\n\tCorrupted True\n\tSetBorderColor 120 0 0 240\n\tContinue\n`;
    const b = blockOf(applyRecipe(text, base).text, "corrupted");
    expect(b.lines.filter((l) => /^Set|^Play|^Minimap/.test(l))).toEqual(["SetBorderColor 124 172 255 255"]);
    expect(b.lines).toContain("Continue");
  });

  it("let the player's own changes win, and NeverSink's look stays available", () => {
    const out = applyRecipe(MINI, { ...base, styles: { "currency|s": { bg: [1, 2, 3, 255] } } }).text;
    expect(readStyle(blockOf(out, "s")).bg).toEqual([1, 2, 3, 255]);
    const ns = applyRecipe(MINI, { ...base, look: { id: "neversink" } }).text;
    expect(ns).toMatch(/^# Original filter by NeverSink, customized with poe2filters\.com$/m);
    expect(ns).toMatch(/^# ORIGINAL:\s+NeverSink's Indepth Loot Filter/m);
    expect(readStyle(blockOf(ns, "s")).icon).toEqual({ size: 0, color: "Red", shape: "Star" });
  });

  it("are recovered on import, so the look alone doesn't count as changes", () => {
    const r: Recipe = { ...base, look: { id: "arcane" }, tiers: { currency: { "Chaos Orb": "s" } } };
    const back = diffToRecipe(MINI, applyRecipe(MINI, r).text, base.base).recipe;
    expect(back.look).toEqual({ id: "arcane" });
    expect(back.tiers).toEqual({ currency: { "Chaos Orb": "s" } });
    expect(back.styles).toBeUndefined();
  });

  it("are named first in what a filter changes", () => {
    expect(summaryFromRecipe(MINI, { ...base, look: { id: "clear" } })[0]).toEqual({ area: "Look", change: expect.stringMatching(/^Clear Sight: poe2filters\.com's own/) });
    expect(summaryFromRecipe(MINI, { ...base, look: { id: "neversink" } })).toEqual([]);
  });

  it("are checked in recipes", () => {
    expect(recipeProblem({ ...base, look: { id: "nope" } })).toMatch(/Unknown look/);
    expect(recipeProblem({ ...base, look: { id: "ember", sounds: "loudest" } })).toMatch(/quiet, normal or loud/);
    expect(recipeProblem({ ...base, look: { id: "neversink" } })).toBeNull();
  });

  it("read groups and ranks from NeverSink's tags and from ours", () => {
    const b = blockOf(MINI, "stack3");
    expect([groupOf(b), rankOf(b)]).toEqual(["gold", "B"]);
    expect(rankOf({ ...b, rest: " # $type->x $tier->y +rank:A +group:map" })).toBe("A");
    expect(groupOf({ ...b, rest: " # $type->x $tier->y +rank:A +group:map" })).toBe("map");
    expect(sectionOf("#:: 07 :: Uniques")).toEqual({ level: 1, num: "07", title: "Uniques" });
    expect(sectionOf("#   -- 07.2 -- Tier 1 uniques")).toEqual({ level: 2, num: "07.2", title: "Tier 1 uniques" });
    expect(sectionOf("# [[2900]] Uniques")).toEqual({ level: 1, num: "2900", title: "Uniques" });
  });
});
