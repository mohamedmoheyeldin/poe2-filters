import { describe, expect, it } from "vitest";
import { draftChangelog, suggest } from "./autofill";

describe("publish autofill", () => {
  const recipe = { v: 1, base: { level: 1, style: "NORMAL" }, prefs: { stage: 0, cls: "Ranger", endgame: "Bows,Quivers" } } as never;
  const summary = [{ area: "Look", change: "Emberforge" }, { area: "Currency", change: "Exalted Orb moved to S" }];

  it("fills every field it can and says where from", () => {
    const s = suggest(recipe, "My bow filter", summary);
    expect(s.fields.name).toBe("My bow filter");
    expect(s.fields.purpose).toEqual(["leveling"]);
    expect(s.fields.classes).toEqual(["Ranger"]);
    expect(s.fields.buildTags).toEqual(["bows", "quivers"]);
    expect(s.fields.strictness).toBe("regular");
    expect(s.fields.description).toMatch(/Regular strictness, for the campaign, for Ranger players\. Changes: Currency: Exalted Orb moved to S\./);
    expect(s.fields.description!.length).toBeGreaterThanOrEqual(20);
    expect(s.from.classes).toBe("your campaign class");
  });

  it("prefers the player's own description and the published version", () => {
    const own = { ...(recipe as object), meta: { description: "My own words about this filter." } } as never;
    const s = suggest(own, "x", summary, { name: "Published name", purpose: ["mapping"], gameVersion: "0.6" });
    expect(s.fields.description).toBe("My own words about this filter.");
    expect(s.fields.name).toBe("Published name");
    expect(s.fields.purpose).toEqual(["mapping"]);
    expect(s.fields.gameVersion).toBe("0.6");
  });

  it("writes what's new since the published version", () => {
    const text = draftChangelog([{ area: "A", change: "New thing" }, { area: "B", change: "Same" }], [{ area: "B", change: "Same" }, { area: "C", change: "Gone" }]);
    expect(text).toBe("A: New thing\nNo longer: C, Gone");
  });
});
