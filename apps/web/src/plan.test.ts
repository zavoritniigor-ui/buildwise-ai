import { afterEach, expect, test } from "vitest";
import { MESSAGES } from "./i18n";
import { KNOWLEDGE } from "./knowledge";
import {
  clearHouse,
  HOUSE_BEFORE,
  houseFacts,
  housePlan,
  houseText,
  houseTotal,
  savedKey,
} from "./plan";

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

test("permits and grants shared by parts of the list show once, naming each part", () => {
  const plans = ["basement", "attic-roof"].map((id) => {
    const area = KNOWLEDGE.areas.find((a) => a.id === id);
    if (!area) throw new Error(id);
    return { area, lines: [], counted: [] };
  });
  const facts = houseFacts(plans, ["permit", "grant"]);
  expect(facts.every(({ fact }) => fact.kind === "permit" || fact.kind === "grant")).toBe(true);
  const row = facts.filter(({ fact }) => fact.text.includes("row houses"));
  expect(row.length).toBe(1);
  expect(row[0]?.areas.map((a) => a.id)).toEqual(["basement", "attic-roof"]);
  const all = plans.flatMap(({ area }) =>
    area.facts.filter((fact) => fact.kind === "permit" || fact.kind === "grant"),
  );
  expect(facts.length).toBeLessThan(all.length);
  expect(new Set(facts.map(({ fact }) => fact.text)).size).toBe(facts.length);
});

test("no parts in the list give no permits or grants", () => {
  expect(houseFacts([], ["permit", "grant"])).toEqual([]);
});

test("the house list's text ends with the permits and grants given", () => {
  localStorage.setItem(savedKey("basement", "counts"), JSON.stringify({ smoke_co_alarm: 2 }));
  localStorage.setItem(savedKey("attic-roof", "counts"), JSON.stringify({ rafter_vent: 4 }));
  const plans = housePlan();
  const facts = houseFacts(plans, ["permit", "grant"]);
  const text = houseText(plans, MESSAGES.en, (s) => s, "en", false, facts);
  const at = text.indexOf("Permits, hazards and grants for your list:");
  expect(at).toBeGreaterThan(text.indexOf("All together:"));
  expect(text.slice(at)).toContain("\nGrants:\n- Basement, Attic and roof: ");
  expect(houseText(plans, MESSAGES.en, (s) => s, "en")).not.toContain(
    "Permits, hazards and grants",
  );
});

test("the house list's text marks what is already bought", () => {
  localStorage.setItem(savedKey("plumbing", "counts"), JSON.stringify({ shutoff_valve: 2 }));
  const plans = housePlan();
  const bought = new Set(["item:shutoff_valve"]);
  const text = houseText(plans, MESSAGES.en, (s) => s, "en", false, [], bought);
  expect(text).toContain("- ✓ Shut-off valve: 2 pcs");
  expect(houseText(plans, MESSAGES.en, (s) => s, "en")).toContain("- Shut-off valve: 2 pcs");
});

test("the house list leaves out a grant that has ended", () => {
  const roof = KNOWLEDGE.areas.find((a) => a.id === "attic-roof");
  if (!roof) throw new Error("attic-roof");
  const plans = [{ area: roof, lines: [], counted: [] }];
  const before = houseFacts(plans, ["grant"], "unknown", "2026-12-11");
  const after = houseFacts(plans, ["grant"], "unknown", "2027-06-01");
  expect(before.length - after.length).toBe(1);
  expect(after.every(({ fact }) => fact.until === undefined)).toBe(true);
});

test("the house list's text gives permits, then hazards, then grants", () => {
  localStorage.setItem(savedKey("basement", "counts"), JSON.stringify({ smoke_co_alarm: 2 }));
  const plans = housePlan();
  const text = houseText(
    plans,
    MESSAGES.en,
    (s) => s,
    "en",
    false,
    houseFacts(plans, HOUSE_BEFORE),
  );
  const permits = text.indexOf("\nPermit:\n");
  const hazards = text.indexOf("\nBefore you start:\n");
  const grants = text.indexOf("\nGrants:\n");
  expect(permits).toBeGreaterThan(0);
  expect(hazards).toBeGreaterThan(permits);
  expect(grants).toBeGreaterThan(hazards);
  expect(text.slice(hazards)).toContain("Radon");
});
