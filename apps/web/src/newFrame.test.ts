import { describe, expect, test } from "vitest";
import { FOOTPRINT, ROOMS } from "./house/model";
import { inventory } from "./inventory";
import { existingSection, findItem } from "./knowledge";
import {
  FRAME_LEGEND,
  NEW_HOUSE_FRAME,
  STUD_SPACING,
  TRUSS_SPACING,
  deckY,
  memberMatrix,
  memberSize,
  newFrameAmounts,
  truss,
  trussPositions,
} from "./newFrame";
import { MEMBERS, memberLength, structureAmounts } from "./structure";

const Z0 = FOOTPRINT.z;
const Z1 = FOOTPRINT.z + FOOTPRINT.depth;
const close = (a: number, b: number) => Math.abs(a - b) < 0.002;

describe("the frame of a new house", () => {
  test("trusses stand 600 mm apart across the house, one where each rafter was", () => {
    const xs = trussPositions();
    expect(xs.length).toBeGreaterThan(10);
    for (let i = 1; i < xs.length; i++)
      expect(close((xs[i] ?? 0) - (xs[i - 1] ?? 0), TRUSS_SPACING)).toBe(true);
    expect(xs.at(-1) ?? Infinity).toBeLessThan(FOOTPRINT.x + FOOTPRINT.width);
    const trusses = NEW_HOUSE_FRAME.filter((m) => m.part === "trusses");
    expect(trusses.length).toBe(xs.length * 9);
  });

  test("a truss spans wall to wall and its top chords meet the roof deck at the ridge", () => {
    const pieces = truss(3);
    const bottom = pieces.find((p) => p.kind === "bottom_chord");
    expect(bottom && close(bottom.a[2], Z0) && close(bottom.b[2], Z1)).toBe(true);
    const tops = pieces.filter((p) => p.kind === "top_chord");
    expect(tops).toHaveLength(2);
    const ridge = (Z0 + Z1) / 2;
    for (const top of tops) {
      const peak = top.a[2] === top.b[2] ? undefined : close(top.a[2], ridge) ? top.a : top.b;
      expect(peak).toBeDefined();
      // the chord's centre is half a 2x4 below the deck, so it stays under the roof
      expect(peak?.[1]).toBeLessThan(deckY(ridge));
      expect(peak?.[1]).toBeGreaterThan(deckY(ridge) - 0.089);
    }
    expect(pieces.filter((p) => p.kind === "web")).toHaveLength(4);
    expect(pieces.filter((p) => p.kind === "heel")).toHaveLength(2);
    expect(pieces.every((p) => p.size[0] === 0.038 && p.size[1] === 0.089)).toBe(true);
  });

  test("the trusses take the place of the ceiling joists, and the floor joists are I-joists", () => {
    expect(NEW_HOUSE_FRAME.some((m) => m.kind === "ceiling_joist")).toBe(false);
    const solid = MEMBERS.filter((m) => m.kind === "joist" || m.kind === "trimmer");
    const iJoists = NEW_HOUSE_FRAME.filter(
      (m) => (m.kind === "joist" || m.kind === "trimmer") && m.item === "i_joist",
    );
    expect(iJoists).toHaveLength(solid.length * 3);
    expect(findItem("i_joist")).toBeDefined();
    expect(findItem("roof_truss")).toBeDefined();
  });

  test("the outside wall studs are 2x6, no farther apart than the code allows", () => {
    const studs = NEW_HOUSE_FRAME.filter((m) => m.kind === "stud" && m.item === "lumber_2x6");
    expect(studs.length).toBeGreaterThan(20);
    expect(studs.every((m) => m.size.includes(0.14) && m.size.includes(0.038))).toBe(true);
    // Table 9.23.10.1 (NBC 2020, p. 959): at most 600 mm under a roof and one floor
    expect(STUD_SPACING).toBeLessThanOrEqual(0.6);
  });

  test("a box is placed along its member at the member's size", () => {
    const joist = MEMBERS.find((m) => m.kind === "joist");
    if (!joist) throw new Error("no joist");
    const m = memberMatrix(joist);
    expect(close(m[14] ?? NaN, (joist.a[2] + joist.b[2]) / 2)).toBe(true);
    const column = (i: number) => Math.hypot(m[i] ?? 0, m[i + 1] ?? 0, m[i + 2] ?? 0);
    const length = Math.abs(joist.b[2] - joist.a[2]);
    expect([column(0), column(4), column(8)].map((v) => Math.round(v * 1000))).toEqual([
      Math.round(joist.size[0] * 1000),
      Math.round(joist.size[1] * 1000),
      Math.round(length * 1000),
    ]);
    const stud = MEMBERS.find((s) => s.kind === "stud");
    if (!stud) throw new Error("no stud");
    expect(memberSize(stud)[2]).toBeGreaterThan(200);
  });

  test("every line of the legend names a part of today's assembly with its code page", () => {
    for (const line of FRAME_LEGEND) {
      const part = existingSection("new", line.kind)?.framing.find((f) => f.part === line.name);
      expect(part, line.name).toBeDefined();
      expect(part?.source?.document).toBe("nbc-2020");
      expect(part?.clause).toBeTruthy();
    }
  });

  test("a new house's frame is counted from today's frame: trusses whole, I-joists by length", () => {
    const all = ROOMS.map((r) => r.id);
    const amounts = newFrameAmounts(all);
    expect(amounts.get("roof_truss")).toBe(trussPositions().length);
    const solid = MEMBERS.filter((m) => m.kind === "joist" || m.kind === "trimmer");
    const metres = solid.reduce((sum, m) => sum + memberLength(m), 0);
    expect(amounts.get("i_joist")).toBeCloseTo(metres, 1);
    // solid joist lumber is left only in the rim boards and the opening headers
    const rims = MEMBERS.filter(
      (m) => m.item === "floor_joist_lumber" && m.kind !== "joist" && m.kind !== "trimmer",
    );
    expect(amounts.get("floor_joist_lumber")).toBeCloseTo(
      rims.reduce((sum, m) => sum + memberLength(m), 0),
      1,
    );
    // the attic's ceiling joists and rafters are gone; its roof sheathing stays
    const attic = newFrameAmounts(["attic"]);
    expect(attic.has("lumber_2x6")).toBe(false);
    expect(attic.get("osb_sheathing")).toBe(structureAmounts(["attic"]).get("osb_sheathing"));
    // the walls are the same in both
    expect(amounts.get("lumber_2x6")).toBeLessThan(structureAmounts(all).get("lumber_2x6") ?? 0);
    expect(newFrameAmounts(["living"]).get("framing_stud")).toBe(
      structureAmounts(["living"]).get("framing_stud"),
    );
  });

  test("the house's list counts trusses and I-joists for a new house only", () => {
    const all = ROOMS.map((r) => r.id);
    const ids = (lines: ReturnType<typeof inventory>) => new Set(lines.map((l) => l.item.id));
    const today = ids(inventory(all, {}, true));
    const model = ids(inventory(all));
    expect(today.has("roof_truss")).toBe(true);
    expect(model.has("roof_truss")).toBe(false);
  });
});
