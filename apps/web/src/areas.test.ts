import { expect, test } from "vitest";
import { ROOMS } from "./house/model";
import {
  KNOWLEDGE,
  appliesToHouse,
  areaMaterials,
  fittingBuildups,
  searchAreas,
  sourceOf,
} from "./knowledge";

test("the whole house is offered, the bathroom first", () => {
  expect(KNOWLEDGE.areas).toHaveLength(12);
  expect(KNOWLEDGE.areas[0]?.id).toBe("bathroom");
});

test("every fact links to the page it was read from", () => {
  for (const area of KNOWLEDGE.areas) {
    for (const fact of area.facts) {
      expect(fact.sources.length).toBeGreaterThan(0);
      for (const id of fact.sources) expect(sourceOf(id).url).toMatch(/^https:\/\//);
    }
  }
});

test("a planner is always a room of the 3D house", () => {
  const rooms: string[] = ROOMS.map((r) => r.id);
  for (const area of KNOWLEDGE.areas) {
    if (area.module !== undefined) expect(rooms).toContain(area.module);
  }
});

test("asbestos warnings hide only for houses built in 1990 or later", () => {
  const warning = KNOWLEDGE.areas.flatMap((a) => a.facts).find((f) => f.builtBefore !== undefined);
  expect(warning).toBeDefined();
  if (!warning) return;
  expect(appliesToHouse(warning, "unknown")).toBe(true);
  expect(appliesToHouse(warning, "before1990")).toBe(true);
  expect(appliesToHouse(warning, "after1990")).toBe(false);
});

test("every area's materials are build-ups and items of the knowledge base", () => {
  for (const area of KNOWLEDGE.areas) {
    const { buildups, items } = areaMaterials(area);
    expect(buildups.length).toBe(area.materials?.buildups.length ?? 0);
    expect(items.length).toBe(area.materials?.items.length ?? 0);
  }
});

test("the kitchen takes cabinets, a counter, a sink and a range hood", () => {
  const kitchen = KNOWLEDGE.areas.find((a) => a.id === "kitchen");
  expect(kitchen?.module).toBe("kitchen");
  const ids = kitchen ? areaMaterials(kitchen).items.map((i) => i.id) : [];
  for (const id of ["base_cabinet", "countertop", "kitchen_sink", "range_hood"])
    expect(ids).toContain(id);
});

test("every part of the house, the roof and the yard included, lists something to buy", () => {
  for (const area of KNOWLEDGE.areas) expect(areaMaterials(area).items.length).toBeGreaterThan(0);
  const roof = KNOWLEDGE.areas.find((a) => a.id === "attic-roof");
  const ids = roof ? areaMaterials(roof).items.map((i) => i.id) : [];
  for (const id of ["loose_fill_insulation", "rafter_vent", "asphalt_shingle"])
    expect(ids).toContain(id);
});

test("an area's question picks the build-ups that fit the job", () => {
  const attic = KNOWLEDGE.areas.find((a) => a.id === "attic-roof");
  const choice = attic?.materials?.choice;
  if (!attic || !choice) throw new Error("the attic asks what is being redone");
  const all = areaMaterials(attic).buildups;
  expect(fittingBuildups(all).map((b) => b.id)).toEqual(["attic-floor-loose-fill", "asphalt-roof"]);
  const roof = choice.answers.find((a) => a.label === "The roof covering");
  expect(fittingBuildups(all, roof).map((b) => b.id)).toEqual(["asphalt-roof"]);
});

test("every answer picks at least one of its area's build-ups", () => {
  for (const area of KNOWLEDGE.areas) {
    const offered = area.materials?.buildups ?? [];
    for (const answer of area.materials?.choice?.answers ?? []) {
      expect(answer.buildups.length).toBeGreaterThan(0);
      for (const id of answer.buildups) expect(offered).toContain(id);
    }
  }
});

const inLanguage = (language: "uk" | "fr") => (text: string) =>
  KNOWLEDGE.translations[language]?.[text] ?? text;
const english = (text: string) => text;

test("an empty search offers every part of the house", () => {
  expect(searchAreas("  ", english)).toHaveLength(KNOWLEDGE.areas.length);
});

test("a search finds the part of the house by what the work takes", () => {
  expect(searchAreas("shower", english)).toEqual([
    { area: expect.objectContaining({ id: "bathroom" }), via: "Curbless shower floor" },
  ]);
  expect(searchAreas("deck screws", english).map((hit) => hit.area.id)).toEqual(["porches-yard"]);
  expect(searchAreas("xyzzy", english)).toEqual([]);
});

test("a search works in the person's language, whatever the case and accents", () => {
  expect(searchAreas("тераса", inLanguage("uk"))[0]?.via).toBe(
    "Дерев'яна тераса на бетонних опорах",
  );
  expect(searchAreas("TERRASSE", inLanguage("fr")).map((hit) => hit.area.id)).toEqual([
    "porches-yard",
  ]);
  expect(searchAreas("beton", inLanguage("fr")).length).toBeGreaterThan(0);
});
