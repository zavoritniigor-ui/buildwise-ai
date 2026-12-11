import { afterEach, expect, test } from "vitest";
import { MESSAGES } from "./i18n";
import { clearHouse, housePlan, houseText, houseTotal, savedKey } from "./plan";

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
  localStorage.setItem("buildwise:bought", JSON.stringify(["item:shutoff_valve"]));
  localStorage.setItem("buildwise:language", JSON.stringify("uk"));
  clearHouse();
  expect(housePlan()).toEqual([]);
  expect(localStorage.length).toBe(1);
  expect(localStorage.getItem("buildwise:language")).not.toBeNull();
});

test("the same item and material from two parts of the house are added up", () => {
  localStorage.setItem(savedKey("basement", "counts"), JSON.stringify({ smoke_co_alarm: 2 }));
  localStorage.setItem(
    savedKey("living-bedroom", "counts"),
    JSON.stringify({ smoke_co_alarm: 1, baseboard: 12 }),
  );
  localStorage.setItem(
    savedKey("kitchen", "measures"),
    JSON.stringify({ "painted-ceiling": { area: 10, perimeter: 0 } }),
  );
  localStorage.setItem(
    savedKey("basement", "measures"),
    JSON.stringify({ "painted-ceiling": { area: 30, perimeter: 0 } }),
  );
  const plans = housePlan();
  const total = houseTotal(plans);
  const alarms = total.counted.find(([item]) => item.id === "smoke_co_alarm");
  expect(alarms?.[1]).toBe(3);
  expect(total.counted.map(([item]) => item.id)).toEqual(["baseboard", "smoke_co_alarm"]);
  const one = plans
    .flatMap((plan) => plan.lines)
    .filter((line) => line.name === total.lines[0]?.name);
  expect(one.length).toBe(2);
  expect(total.lines[0]?.need.raw).toBeCloseTo((one[0]?.need.raw ?? 0) + (one[1]?.need.raw ?? 0));
  const text = houseText(plans, MESSAGES.en, (s) => s, "en");
  expect(text).toContain("All together:");
  expect(text.indexOf("All together:")).toBeGreaterThan(text.indexOf("Basement:"));
});

test("one part of the house gives no total", () => {
  localStorage.setItem(savedKey("plumbing", "counts"), JSON.stringify({ shutoff_valve: 2 }));
  expect(houseText(housePlan(), MESSAGES.en, (s) => s, "en")).not.toContain("All together");
});
