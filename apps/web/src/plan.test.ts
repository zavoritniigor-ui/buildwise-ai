import { afterEach, expect, test } from "vitest";
import { MESSAGES } from "./i18n";
import { clearHouse, housePlan, houseText, savedKey } from "./plan";

afterEach(() => {
  localStorage.clear();
});

test("nothing typed anywhere gives an empty house list", () => {
  expect(housePlan()).toEqual([]);
});

test("the house list gathers what each part of the house saved", () => {
  localStorage.setItem(
    savedKey("porches-yard", "measures"),
    JSON.stringify({ "wood-deck": { area: 20, perimeter: 0 } }),
  );
  localStorage.setItem(savedKey("plumbing", "counts"), JSON.stringify({ shutoff_valve: 2 }));
  const plans = housePlan();
  expect(plans.map((plan) => plan.area.id)).toEqual(["plumbing", "porches-yard"]);
  const text = houseText(plans, MESSAGES.en, (s) => s, "en");
  expect(text).toContain("Plumbing:\n- Shut-off valve: 2 pcs");
  expect(text).toContain("Porches, steps and yard:\n- Pressure-treated joists");
});

test("an answer leaves out the counts it doesn't keep", () => {
  localStorage.setItem(savedKey("plumbing", "counts"), JSON.stringify({ shutoff_valve: 2 }));
  localStorage.setItem(savedKey("plumbing", "answer"), JSON.stringify(1));
  expect(housePlan()).toEqual([]);
});

test("clearing the house forgets every part of the house, and nothing else", () => {
  localStorage.setItem(savedKey("plumbing", "counts"), JSON.stringify({ shutoff_valve: 2 }));
  localStorage.setItem(savedKey("plumbing", "answer"), JSON.stringify(1));
  localStorage.setItem("buildwise:language", JSON.stringify("uk"));
  clearHouse();
  expect(housePlan()).toEqual([]);
  expect(localStorage.length).toBe(1);
  expect(localStorage.getItem("buildwise:language")).not.toBeNull();
});
