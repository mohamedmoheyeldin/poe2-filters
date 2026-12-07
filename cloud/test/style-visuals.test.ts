import { describe, expect, it } from "vitest";
import { parse, type Block } from "../src/filter/parse";
import { applyStyle, cleanSoundFile, readStyle, styleLines } from "../src/filter/style";
import { validate } from "../src/filter/validate";

const block = (lines: string[]): Block => (parse(`Show\n${lines.map((l) => `\t${l}`).join("\n")}\n`).find((n) => n.kind === "block") as Block);

describe("every visual the game supports", () => {
  it("reads and writes 3D sounds, the player's own sound files and the game's drop sound", () => {
    const b = block(['BaseType == "Divine Orb"', "PlayAlertSoundPositional 6 250", "DisableDropSound"]);
    expect(readStyle(b)).toMatchObject({ sound: { id: "6", vol: 250, positional: true }, dropSound: false });
    const c = block(['BaseType == "Divine Orb"', 'CustomAlertSound "divine.mp3" 200', "EnableDropSound"]);
    expect(readStyle(c)).toMatchObject({ sound: { file: "divine.mp3", vol: 200 }, dropSound: true });

    const lines = styleLines({ text: [255, 255, 255, 180], border: [255, 0, 0, 120], sound: { id: "6", vol: 250, positional: true }, dropSound: false });
    expect(lines).toEqual(["SetTextColor 255 255 255 180", "SetBorderColor 255 0 0 120", "PlayAlertSoundPositional 6 250", "DisableDropSound"]);
    expect(styleLines({ sound: { id: "file", vol: 999, file: 'my "loud".mp3' } })).toEqual(['CustomAlertSoundOptional "my loud.mp3" 300']);
    // A changed sound replaces the old one, whichever kind it was; null drop sound goes back to the game's default.
    applyStyle(c, { sound: { id: "3", vol: 100 }, dropSound: null });
    expect(c.lines).toEqual(['BaseType == "Divine Orb"', "PlayAlertSound 3 100"]);
    expect(validate(`Show\n\t${lines.join("\n\t")}\n`).filter((p) => p.level === "error")).toEqual([]);
  });

  it("only accepts sound files the game can play", () => {
    expect(cleanSoundFile("  alert.WAV ")).toBe("alert.WAV");
    expect(cleanSoundFile("x.exe")).toBeNull();
    expect(cleanSoundFile('a"\nb.ogg')).toBe("ab.ogg");
  });
});
