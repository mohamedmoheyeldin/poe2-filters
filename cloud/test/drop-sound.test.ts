import { describe, expect, it } from "vitest";
import { dropAlerts, DROP_SOUNDS_MAX } from "../src/filter/drop-sound";

describe("the sounds of a whole drop (New drop)", () => {
  it("plays each alert once, loudest, in drop order, and skips hidden and silent items", () => {
    expect(dropAlerts([
      { sound: { id: "6", vol: 200 } },
      { sound: null },
      { hide: true, sound: { id: "1", vol: 300 } },
      { sound: { id: "2", vol: 150 } },
      { sound: { id: "6", vol: 300 } },
      { sound: { id: "3", file: "mine.mp3" } },
      {},
    ])).toEqual([{ id: "6", vol: 300 }, { id: "2", vol: 150 }]);
  });
  it("keeps a big pile short", () => {
    const many = Array.from({ length: 16 }, (_, i) => ({ sound: { id: String(i + 1), vol: 300 } }));
    expect(dropAlerts(many)).toHaveLength(DROP_SOUNDS_MAX);
  });
});
