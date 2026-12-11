import { afterEach, expect, test } from "vitest";
import { isAmounts, isAnswer, isMeasures, isTexts, isUnits, readSaved } from "./saved";

afterEach(() => {
  localStorage.clear();
});

test("a saved value is read back", () => {
  localStorage.setItem("k", JSON.stringify({ valve: 2 }));
  expect(readSaved("k", {}, isAmounts)).toEqual({ valve: 2 });
});

test("nothing saved, a broken value or a wrong shape gives the starting value", () => {
  expect(readSaved("missing", {}, isAmounts)).toEqual({});
  localStorage.setItem("broken", "{");
  expect(readSaved("broken", {}, isAmounts)).toEqual({});
  localStorage.setItem("shape", JSON.stringify({ valve: "two" }));
  expect(readSaved("shape", {}, isAmounts)).toEqual({});
});

test("the checks accept only what the panel saves", () => {
  expect(isMeasures({ roof: { area: 100, perimeter: 0 } })).toBe(true);
  expect(isMeasures({ roof: { area: -1, perimeter: 0 } })).toBe(false);
  expect(isAnswer(null)).toBe(true);
  expect(isAnswer(1)).toBe(true);
  expect(isAnswer(1.5)).toBe(false);
});

test("picked ids must all be text", () => {
  expect(isTexts({ "bathroom.walls": "painted-wall" })).toBe(true);
  expect(isTexts({ "bathroom.walls": 3 })).toBe(false);
  expect(isTexts(["painted-wall"])).toBe(false);
});

test("units are metres or feet", () => {
  expect(isUnits("imperial")).toBe(true);
  expect(isUnits("cubits")).toBe(false);
});
