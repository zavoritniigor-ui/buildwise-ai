import { expect, test } from "vitest";
import {
  KNOWLEDGE,
  checkedPages,
  cite,
  citationUrl,
  limitOf,
  limitsOf,
  requirement,
  requirementsFor,
} from "./knowledge";
import { MAX_SONES, REQUIRED_FLOW, maxDuctLength } from "./ventilation";

test("the checks read the same pages of the code as before", () => {
  expect(checkedPages("ventilation")).toEqual([1072, 1074, 1075, 1077, 1078]);
  expect(checkedPages("lighting")).toEqual([1089]);
  expect(checkedPages("plumbing")).toEqual([112, 124, 125, 131, 134, 135, 137]);
});

test("the limits come from the data", () => {
  expect(REQUIRED_FLOW).toBe(25);
  expect(MAX_SONES).toBe(3.5);
  expect(limitOf("9.32.3.11.(3)")).toBe(0.74);
  expect(limitsOf("Table 2.5.6.3")["1.5"]).toBe(1.8);
  expect(maxDuctLength(62.5, 100, 25)).toBe(8);
});

test("a breach cites its rule and page", () => {
  expect(cite("Table 2.5.8.1.-A")).toEqual({ rule: "Table 2.5.8.1.-A", page: 137 });
  expect(() => requirement("9.99.9.9.(9)")).toThrow();
});

test("every requirement links to its page of a known code", () => {
  const areas = new Set(KNOWLEDGE.areas.map((a) => a.id));
  for (const req of KNOWLEDGE.requirements) {
    expect(citationUrl(req)).toMatch(/^https:\/\/.+#page=\d+$/);
    for (const id of req.areas) expect(areas.has(id)).toBe(true);
  }
});

test("the bathroom lists every rule the app checks", () => {
  expect(requirementsFor("bathroom")).toHaveLength(KNOWLEDGE.requirements.length);
  expect(requirementsFor("electrical").map((r) => r.check)).toEqual(["lighting", "lighting"]);
  expect(requirementsFor("basement")).toEqual([]);
});
