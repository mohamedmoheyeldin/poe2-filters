import { describe, expect, it } from "vitest";
import { tierMoves } from "../src/github/moved";

const v1 = `Show # $type->currency $tier->a
\tBaseType == "Divine Orb" "Exalted Orb"
Show # $type->currency $tier->b
\tBaseType == "Chance Shard" "Old Orb"`;
const v2 = `Show # $type->currency $tier->a
\tBaseType == "Divine Orb"
Show # $type->currency $tier->b
\tBaseType == "Chance Shard" "Exalted Orb" "New Orb"`;

describe("tierMoves", () => {
  it("lists items that changed tier, arrived or left", () => {
    expect(tierMoves(v1, v2)).toEqual([
      { type: "currency", item: "Exalted Orb", from: "a", to: "b" },
      { type: "currency", item: "New Orb", from: null, to: "b" },
      { type: "currency", item: "Old Orb", from: "b", to: null },
    ]);
  });
  it("is empty for the same file", () => {
    expect(tierMoves(v1, v1)).toEqual([]);
  });
});
