/**
 * The person's own bathroom projects: the sizes they typed (an L-shaped room
 * included), the technology picked for each surface and the labour quoted,
 * kept in the browser so that a project is still there next time and can be
 * printed as a PDF.
 */
import type { CalcSurface, RoomSize } from "./calculator";

export interface BathroomProject {
  id: string;
  name: string;
  size: RoomSize;
  chosen: Partial<Record<CalcSurface, string>>;
  /** labour the contractor quoted, before tax, $ */
  labour?: number;
  /** ISO time of the last change */
  updatedAt: string;
}

export interface Projects {
  current: string;
  list: BathroomProject[];
}

export const PROJECTS_KEY = "buildwise:projects";

const SURFACE_KEYS: readonly string[] = ["floor", "walls", "ceiling"];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isAmount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export function isRoomSize(value: unknown): value is RoomSize {
  if (!isRecord(value)) return false;
  const { length, width, height, doors, windows, notch } = value;
  if (![length, width, height, doors, windows].every(isAmount)) return false;
  return (
    notch === undefined || (isRecord(notch) && isAmount(notch.length) && isAmount(notch.width))
  );
}

export function isProject(value: unknown): value is BathroomProject {
  if (!isRecord(value)) return false;
  const { id, name, size, chosen, labour, updatedAt } = value;
  return (
    typeof id === "string" &&
    id !== "" &&
    typeof name === "string" &&
    typeof updatedAt === "string" &&
    isRoomSize(size) &&
    (labour === undefined || isAmount(labour)) &&
    isRecord(chosen) &&
    Object.entries(chosen).every(([k, v]) => SURFACE_KEYS.includes(k) && typeof v === "string")
  );
}

export function isProjects(value: unknown): value is Projects {
  return (
    isRecord(value) &&
    typeof value.current === "string" &&
    Array.isArray(value.list) &&
    value.list.length > 0 &&
    value.list.every(isProject) &&
    value.list.some((p) => (p as BathroomProject).id === value.current)
  );
}

/** A starting bathroom: a common small size, one door, no window. */
export function newProject(name: string, now: Date = new Date()): BathroomProject {
  return {
    id: `p${now.getTime().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`,
    name,
    size: { length: 2.4, width: 1.5, height: 2.4, doors: 1, windows: 0 },
    chosen: {},
    updatedAt: now.toISOString(),
  };
}

export function currentProject(projects: Projects): BathroomProject {
  return (
    projects.list.find((p) => p.id === projects.current) ??
    projects.list[0] ??
    newProject("", new Date(0))
  );
}

/** Change the current project, stamping the time of the change. */
export function updateCurrent(
  projects: Projects,
  change: Partial<Omit<BathroomProject, "id" | "updatedAt">>,
  now: Date = new Date(),
): Projects {
  return {
    ...projects,
    list: projects.list.map((p) =>
      p.id === projects.current ? { ...p, ...change, updatedAt: now.toISOString() } : p,
    ),
  };
}

export function addProject(projects: Projects, project: BathroomProject): Projects {
  return { current: project.id, list: [...projects.list, project] };
}

/** Remove the current project; the last one left is never removed. */
export function removeCurrent(projects: Projects): Projects {
  if (projects.list.length < 2) return projects;
  const list = projects.list.filter((p) => p.id !== projects.current);
  return { current: list[0]?.id ?? projects.current, list };
}
