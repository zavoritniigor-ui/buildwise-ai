import { expect, test } from "vitest";
import {
  addProject,
  currentProject,
  isProjects,
  newProject,
  removeCurrent,
  updateCurrent,
} from "./projects";

const at = new Date("2026-12-13T12:00:00Z");

test("projects round-trip and a broken save is refused", () => {
  const first = newProject("Main bathroom", at);
  const projects = { current: first.id, list: [first] };
  expect(isProjects(JSON.parse(JSON.stringify(projects)))).toBe(true);
  expect(isProjects({ current: "x", list: [first] })).toBe(false);
  expect(isProjects({ current: first.id, list: [] })).toBe(false);
  expect(
    isProjects({ current: first.id, list: [{ ...first, size: { ...first.size, length: -1 } }] }),
  ).toBe(false);
  expect(isProjects({ current: first.id, list: [{ ...first, chosen: { roof: "x" } }] })).toBe(
    false,
  );
});

test("an L-shaped size is kept and the current project changes alone", () => {
  const a = newProject("A", at);
  const b = { ...newProject("B", at), id: "b" };
  let projects = addProject({ current: a.id, list: [a] }, b);
  expect(currentProject(projects).name).toBe("B");
  projects = updateCurrent(
    projects,
    { size: { ...b.size, notch: { length: 0.8, width: 0.6 } } },
    new Date("2026-12-14T00:00:00Z"),
  );
  expect(isProjects(projects)).toBe(true);
  expect(currentProject(projects).size.notch).toEqual({ length: 0.8, width: 0.6 });
  expect(currentProject(projects).updatedAt).toBe("2026-12-14T00:00:00.000Z");
  expect(projects.list[0]).toEqual(a);
  projects = removeCurrent(projects);
  expect(projects.list).toEqual([a]);
  // the last project is never removed
  expect(removeCurrent(projects)).toBe(projects);
});
