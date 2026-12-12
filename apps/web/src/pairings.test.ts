import { describe, expect, it } from "vitest";
import { KNOWLEDGE, findItem, pairingsFor, sourceOf, substitutesFor } from "./knowledge";

describe("pairings and substitutes", () => {
  it("warns about fasteners for treated wood", () => {
    const ids = pairingsFor("pressure_treated_lumber").map((p) => p.id);
    expect(ids).toContain("treated-wood-fasteners");
  });

  it("offers cement board in place of moisture-resistant drywall", () => {
    const others = substitutesFor("drywall_moisture").map(({ item }) => item.id);
    expect(others).toContain("cement_board");
  });

  it("names known items and cites known pages", () => {
    for (const pairing of KNOWLEDGE.pairings) {
      for (const id of pairing.items) expect(findItem(id)).toBeDefined();
      for (const id of pairing.sources) expect(sourceOf(id).url).toMatch(/^https:\/\//);
    }
    for (const substitute of KNOWLEDGE.substitutes) {
      expect(findItem(substitute.item)).toBeDefined();
      expect(findItem(substitute.instead)).toBeDefined();
    }
  });
});
