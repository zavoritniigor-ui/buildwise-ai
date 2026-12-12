import { expect, test } from "vitest";
import { ROOMS } from "./house/model";
import { findItem } from "./knowledge";
import { MEMBERS, memberLength, structureAmounts } from "./structure";

test("every member is a known item in a known room, with a real length", () => {
  const rooms = new Set(ROOMS.map((r) => r.id));
  for (const m of MEMBERS) {
    expect(findItem(m.item)?.id).toBe(m.item);
    expect(rooms.has(m.room as never)).toBe(true);
    expect(memberLength(m)).toBeGreaterThan(0.005);
  }
});

test("members run straight along one axis", () => {
  for (const m of MEMBERS) {
    const moved = [0, 1, 2].filter((k) => Math.abs((m.b[k] ?? 0) - (m.a[k] ?? 0)) > 0.0005);
    expect(moved).toHaveLength(1);
  }
});

test("floor joists sit on the sill and under the subfloor", () => {
  const joists = MEMBERS.filter((m) => m.kind === "joist");
  expect(joists.length).toBeGreaterThan(40);
  for (const j of joists) {
    expect(j.a[1] + j.size[1] / 2).toBeCloseTo(-0.08, 2);
  }
});

test("each door and window in the ground floor gets a header", () => {
  const headers = MEMBERS.filter((m) => m.kind === "header");
  // 10 openings, two plies over the ones in outside or bearing walls
  expect(headers.length).toBeGreaterThanOrEqual(10);
});

test("the basement beam stands on two steel posts", () => {
  const amounts = structureAmounts(["family", "utility"]);
  expect(amounts.get("adjustable_steel_post")).toBe(2);
  expect(amounts.get("lvl_beam")).toBeGreaterThan(8);
  expect(amounts.has("concrete_mix")).toBe(false);
});

test("the living room's framing is counted", () => {
  const amounts = structureAmounts(["living"]);
  expect(amounts.get("joist_hanger")).toBe(13);
  expect(amounts.get("framing_stud")).toBeGreaterThan(20);
  expect(amounts.get("lumber_2x6")).toBeGreaterThan(30);
  expect(amounts.get("osb_sheathing")).toBe(8);
});
