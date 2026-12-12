import { expect, test } from "vitest";
import { KNOWLEDGE } from "./knowledge";
import { findKit, kitLines } from "./kits";

test("a window's tape and casing go round it, with 10% for the cuts", () => {
  const lines = kitLines("window", { width: 0.9, depth: 0.15, height: 1.2 });
  const tape = lines.find((l) => l.item.id === "window_flashing_tape");
  const foam = lines.find((l) => l.item.id === "low_expansion_foam");
  expect(tape?.amount).toBe(4.62);
  expect(lines.find((l) => l.item.id === "window_casing")?.amount).toBe(4.62);
  expect(foam?.amount).toBe(1);
});

test("a toilet goes back on a new wax ring", () => {
  const ids = kitLines("toilet", { width: 0.4, depth: 0.7, height: 0.8 }).map((l) => l.item.id);
  expect(ids).toContain("toilet_wax_ring");
  expect(findKit("toilet")?.note).toContain("wax ring");
});

test("cabinet hinges follow the run's width, rounded up to whole pieces", () => {
  const hinges = kitLines("base_cabinet", { width: 2.4, depth: 0.6, height: 0.9 }).find(
    (l) => l.item.id === "cabinet_hinge",
  );
  expect(hinges?.amount).toBe(9);
});

test("two objects take twice the kit, and an object without a kit takes nothing", () => {
  const one = kitLines("ceiling_light", { width: 0.3, depth: 0.3, height: 0.1 });
  const two = kitLines("ceiling_light", { width: 0.3, depth: 0.3, height: 0.1 }, 2);
  expect(two.map((l) => l.amount)).toEqual(one.map((l) => l.amount * 2));
  expect(kitLines("towel_bar", { width: 0.6, depth: 0.1, height: 0.1 })).toEqual([]);
});

test("every kit names items of the catalogue", () => {
  const known = new Set(KNOWLEDGE.items.map((i) => i.id));
  for (const kit of KNOWLEDGE.kits) {
    expect(known.has(kit.item)).toBe(true);
    for (const part of kit.parts) expect(known.has(part.item)).toBe(true);
  }
});
