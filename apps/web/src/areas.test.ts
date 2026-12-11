import { expect, test } from "vitest";
import { ROOMS } from "./house/model";
import { KNOWLEDGE, appliesToHouse, sourceOf } from "./knowledge";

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
