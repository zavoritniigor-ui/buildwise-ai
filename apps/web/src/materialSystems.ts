/**
 * Which system of the house a material belongs to, so a shopping list can be
 * grouped and coloured the way the 3D view colours the same system: water
 * supply in the pipe view's blue, drains in its dark grey, wiring in its
 * yellow, ventilation ducts in its brown and the heat pump's lines in its
 * copper. Each system also has an icon, so the colour is never the only cue.
 *
 * A material counted in the model's runs takes the system of its run (a PEX
 * pipe is water, an ABS pipe and its hangers are drains); every other
 * material takes the system of its category.
 */
import plumbing from "./house/plumbing.json";
import services from "./house/services.json";
import type { Item, ItemCategory } from "./knowledge";

export type MaterialSystem =
  | "water"
  | "drain"
  | "power"
  | "air"
  | "heat"
  | "structure"
  | "envelope"
  | "finish"
  | "outdoor"
  | "tools";

/** The pipe and duct systems of the 3D pipe view (plumbing.json, services.json). */
export type PipeSystem =
  | "cold"
  | "hot"
  | "drain"
  | "vent"
  | "pumped"
  | "power"
  | "control"
  | "fresh"
  | "exhaust"
  | "supply"
  | "return"
  | "refrigerant"
  | "condensate";

export interface SystemStyle {
  id: MaterialSystem;
  /** the swatch colour, the same as the 3D view's for systems shown there */
  color: string;
  /** the pipe view's systems that show this one in 3D, if any */
  pipes?: readonly PipeSystem[];
  /** shown in 3D by the framing view */
  framing?: boolean;
}

/** In the order a list shows them: services first, then the building, then the rest. */
export const MATERIAL_SYSTEMS: readonly SystemStyle[] = [
  { id: "water", color: plumbing.systems.cold.color, pipes: ["cold", "hot"] },
  { id: "drain", color: plumbing.systems.drain.color, pipes: ["drain", "vent", "pumped"] },
  { id: "power", color: services.systems.power.color, pipes: ["power", "control"] },
  {
    id: "air",
    color: services.systems.exhaust.color,
    pipes: ["fresh", "exhaust", "supply", "return"],
  },
  { id: "heat", color: services.systems.refrigerant.color, pipes: ["refrigerant", "condensate"] },
  { id: "structure", color: "#9c7a3c", framing: true },
  { id: "envelope", color: "#138d90" },
  { id: "finish", color: "#8e5cc4" },
  { id: "outdoor", color: "#5f8a2a" },
  { id: "tools", color: "#7f8c8d" },
];

export function systemStyle(id: MaterialSystem): SystemStyle {
  const style = MATERIAL_SYSTEMS.find((s) => s.id === id);
  if (!style) throw new Error(`unknown system ${id}`);
  return style;
}

const BY_CATEGORY: Record<ItemCategory, MaterialSystem> = {
  plumbing: "water",
  drainage: "drain",
  electrical: "power",
  lighting: "power",
  ventilation: "air",
  heating: "heat",
  framing: "structure",
  concrete: "structure",
  masonry: "structure",
  insulation: "envelope",
  membrane: "envelope",
  roofing: "envelope",
  cladding: "envelope",
  window: "envelope",
  door: "envelope",
  drywall: "finish",
  paint: "finish",
  tile: "finish",
  flooring: "finish",
  trim: "finish",
  cabinetry: "finish",
  sealant: "finish",
  stairs: "finish",
  decking: "outdoor",
  landscaping: "outdoor",
  hardware: "tools",
  safety: "tools",
};

const PIPE_TO_SYSTEM: Record<PipeSystem, MaterialSystem> = {
  cold: "water",
  hot: "water",
  drain: "drain",
  vent: "drain",
  pumped: "drain",
  power: "power",
  control: "power",
  fresh: "air",
  exhaust: "air",
  supply: "air",
  return: "air",
  refrigerant: "heat",
  condensate: "heat",
};

/** Plumbing parts that belong to the drains, though their category is plumbing. */
const DRAIN_PART =
  /^abs_|drain|trap|flange|wax_ring|vent_flashing|riser_clamp|air_admittance|cleanout|plumbers_putty/;

/** Materials whose system the model's own runs settle. */
const FROM_RUNS: ReadonlyMap<string, MaterialSystem> = (() => {
  const map = new Map<string, MaterialSystem>();
  const pipes = plumbing.pipes as Record<string, Record<string, unknown>>;
  for (const run of plumbing.runs as { system: PipeSystem; pipe: string }[]) {
    const system = PIPE_TO_SYSTEM[run.system];
    // a pipe shared by hot and cold stays water; one in drains and vents stays drain
    if (!map.has(run.pipe)) map.set(run.pipe, system);
    for (const part of Object.values(pipes[run.pipe] ?? {}))
      if (typeof part === "string" && !map.has(part)) map.set(part, system);
  }
  for (const run of services.runs as { system: PipeSystem; item: string }[])
    if (!map.has(run.item)) map.set(run.item, PIPE_TO_SYSTEM[run.system]);
  return map;
})();

/** The system a material belongs to. */
export function itemSystem(item: Pick<Item, "id" | "category">): MaterialSystem {
  const run = FROM_RUNS.get(item.id);
  if (run) return run;
  if (item.category === "plumbing" && DRAIN_PART.test(item.id)) return "drain";
  return BY_CATEGORY[item.category];
}

/** The material system a pipe view system belongs to. */
export function pipeMaterialSystem(pipe: PipeSystem): MaterialSystem {
  return PIPE_TO_SYSTEM[pipe];
}

/** Groups items by system in the list's order, keeping their order inside each. */
export function groupBySystem<T extends Pick<Item, "id" | "category">>(
  items: readonly T[],
): { system: SystemStyle; items: T[] }[] {
  return MATERIAL_SYSTEMS.map((system) => ({
    system,
    items: items.filter((item) => itemSystem(item) === system.id),
  })).filter((group) => group.items.length > 0);
}

/**
 * The pipe system of a pipe or duct in the 3D model, from its object name
 * (fixture__<room>__plumbing_<run>__<pipe>, …__services_<run>__<item>,
 * …__ventilation_<fan>__<duct>); null for any other object.
 */
const RUN_SYSTEM: ReadonlyMap<string, PipeSystem> = new Map([
  ...(plumbing.runs as { id: string; system: PipeSystem }[]).map(
    (run) => [`plumbing_${run.id}`, run.system] as const,
  ),
  ...(services.runs as { id: string; system: PipeSystem }[]).map(
    (run) => [`services_${run.id}`, run.system] as const,
  ),
]);

export function pipeSystemOf(name: string): PipeSystem | null {
  const match = /__((?:plumbing|services|ventilation)_.+?)__/.exec(name);
  if (!match) return null;
  const key = match[1] ?? "";
  if (key.startsWith("ventilation_")) return "exhaust";
  return RUN_SYSTEM.get(key) ?? null;
}
