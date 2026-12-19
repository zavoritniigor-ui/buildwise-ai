import { expect, test } from "vitest";
import { budget, isStale, roomLines } from "./budget";
import type { CartLine } from "./cart";

const size = { length: 2.4, width: 1.5, height: 2.4, doors: 1, windows: 0 };

test("a bathroom's lines cover its surfaces, wiring, ventilation and plumbing, each once", () => {
  const lines = roomLines("bathroom", size, {}, {});
  const keys = lines.map(([key]) => key);
  expect(new Set(keys).size).toBe(keys.length);
  expect(lines.every(([, line]) => line.amount > 0)).toBe(true);
  expect(keys.some((k) => k.startsWith("search:"))).toBe(true);
  expect(keys.some((k) => k.startsWith("item:"))).toBe(true);
  // a dry room has no ventilation or plumbing
  expect(lines.length).toBeGreaterThan(roomLines("dry", size, {}, {}).length);
});

test("another technology changes the lines", () => {
  const tiled = roomLines("bathroom", size, { walls: "tiled-wet-wall" }, {});
  const painted = roomLines("bathroom", size, { walls: "painted-moisture-wall" }, {});
  expect(tiled.map(([k]) => k)).not.toEqual(painted.map(([k]) => k));
});

const line = (amount: number): CartLine => ({ name: "X", search: "x", amount, unit: "pcs" });

test("the budget adds priced lines and labour with Quebec's taxes, and keeps unpriced lines apart", () => {
  const lines: [string, CartLine][] = [
    ["a", line(2)],
    ["b", line(4)],
    ["c", line(1)],
  ];
  const result = budget(lines, { "rona|a": 10, "rona|b": 5, "bmr|c": 99 }, "rona", 1000);
  expect(result.priced.map((p) => p.key)).toEqual(["a", "b"]);
  expect(result.unpriced.map((p) => p.key)).toEqual(["c"]);
  expect(result.materials).toBe(40);
  expect(result.labour).toBe(1000);
  expect(result.subtotal).toBe(1040);
  expect(result.gst).toBe(52);
  expect(result.qst).toBe(103.74);
  expect(result.total).toBe(1195.74);
});

test("nothing priced and no labour comes to zero, not to a whole total", () => {
  const result = budget([["a", line(1)]], {}, "rona");
  expect(result.total).toBe(0);
  expect(result.unpriced).toHaveLength(1);
});

test("a price older than 30 days may have changed", () => {
  const now = new Date("2026-12-19T12:00:00Z");
  expect(isStale("2026-12-01T12:00:00Z", now)).toBe(false);
  expect(isStale("2026-11-01T12:00:00Z", now)).toBe(true);
  expect(isStale(undefined, now)).toBe(false);
});
