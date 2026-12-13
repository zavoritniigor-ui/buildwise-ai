/**
 * The house's services other than plumbing (house/services.json): every
 * electrical circuit from the panel to its devices, the central heating's
 * ducts from the furnace in the basement, the HRV joined to them, the heat
 * pump's line set and the thermostat's cable, counted for the materials list.
 *
 * Counting, for the rooms asked about:
 * - cable, duct and line set: the developed length of each run, per item
 *   (a rectangular trunk by its centreline);
 * - breakers: one per circuit, of the kind the circuit names (a two-pole
 *   breaker is one item);
 * - electrical boxes: one at every receptacle, switch, thermostat, light and
 *   smoke alarm on a circuit, counted in the device's own room;
 * - the fittings listed in the data, such as registers, hoods and clamps.
 *
 * Runs and fittings tagged with a heating list (heating.ts) count only with
 * those heating choices.
 *
 * The breaker sizes and cable gauges are those of a typical installation; an
 * electrician sizes them for the actual loads.
 */
import fixtures from "./house/fixtures.json";
import services from "./house/services.json";
import { type RoomId, WALL_HEIGHT, findLevel, findRoom } from "./house/model";
import { DEFAULT_HEATING, type Heating, fitsHeating } from "./heating";

export type Point = readonly [number, number, number];

type AirSystem = "fresh" | "exhaust" | "supply" | "return";
export type ServiceSystem = "power" | "control" | AirSystem | "refrigerant" | "condensate";

export interface Breaker {
  item: string;
  amps: number;
  poles: number;
}

export interface ServiceRun {
  id: string;
  room: string;
  system: ServiceSystem;
  item: string;
  points: readonly Point[];
  /** for a circuit: its breaker at the panel */
  breaker?: Breaker;
  /** for a circuit: the placements (fixtures.json, by index) it feeds, in order */
  devices?: readonly number[];
  /** for a rectangular duct: its width and height in metres */
  section?: readonly [number, number];
  /** for a round duct of another size than its system's */
  radius?: number;
  /** only with these heating choices (heating.ts); always when absent */
  heating?: readonly Heating[];
  note?: string;
}

interface Placement {
  room: string;
  piece: string;
  at: number[];
  rotate: number;
  heating?: readonly Heating[];
}

interface Fitting {
  room: string;
  item: string;
  count: number;
  heating?: readonly Heating[];
}

interface Part {
  y: number;
  size: number[];
}

const toPoint = ([x = 0, y = 0, z = 0]: readonly number[]): Point => [x, y, z];

export const SERVICE_RUNS: readonly ServiceRun[] = (services.runs as unknown as ServiceRun[]).map(
  (r) => ({
    ...r,
    points: r.points.map(toPoint),
  }),
);

export const CIRCUITS = SERVICE_RUNS.filter((r) => r.system === "power");

/** Pieces fixed to a wall, whose cable drops inside that wall. */
const WALL_PIECES = new Set([
  "receptacle",
  "gfci_receptacle",
  "switch",
  "thermostat",
  "baseboard_heater",
  "electrical_panel",
  "exterior_light",
]);
/** Pieces fixed to the ceiling, fed from above it. */
const CEILING_PIECES = new Set([
  "ceiling_light",
  "basement_ceiling_light",
  "smoke_co_alarm",
  "basement_smoke_co_alarm",
  "exhaust_fan",
]);
/** Pieces wired to a circuit: these plus the hard-wired appliances. */
export const POWERED_PIECES = new Set([
  ...WALL_PIECES,
  ...CEILING_PIECES,
  "water_heater",
  "heat_pump",
  "furnace",
]);
/** Devices mounted in an electrical box. */
const BOXED = new Set([
  "receptacle",
  "gfci_receptacle",
  "switch",
  "thermostat",
  "exterior_light",
  "ceiling_light",
  "basement_ceiling_light",
  "smoke_co_alarm",
  "basement_smoke_co_alarm",
]);

const PLACEMENTS = fixtures.placements as Placement[];
const PIECES = fixtures.pieces as Record<string, { parts: Part[] }>;
/** Direction from a wall device to the wall behind it, by the device's rotation. */
const INTO_WALL: Record<number, [number, number]> = {
  0: [0, -1],
  90: [1, 0],
  180: [0, 1],
  270: [-1, 0],
};
const round = (v: number) => Math.round(v * 1000) / 1000;

/** Where a placement's cable ends: inside the wall behind a wall device, at the
 * ceiling over a ceiling device, on top of an appliance. */
export function deviceAnchor(index: number): Point {
  const place = PLACEMENTS[index];
  const part = place ? PIECES[place.piece]?.parts[0] : undefined;
  if (!place || !part) throw new Error(`No placement ${index}`);
  const [x = 0, z = 0] = place.at;
  const level = findLevel(findRoom(place.room as RoomId).level);
  const floor = level.elevation;
  if (CEILING_PIECES.has(place.piece))
    return [round(x), round(floor + (level.wallHeight || WALL_HEIGHT)), round(z)];
  if (WALL_PIECES.has(place.piece)) {
    const [dx, dz] = INTO_WALL[place.rotate] ?? [0, 0];
    return [
      round(x + 0.05 * dx),
      round(floor + part.y + (part.size[2] ?? 0) / 2),
      round(z + 0.05 * dz),
    ];
  }
  return [round(x), round(floor + part.y + (part.size[2] ?? 0)), round(z)];
}

/** Placements that need a circuit, by index (the panel feeds them, it is not on one). */
export const POWERED = PLACEMENTS.flatMap((p, i) =>
  POWERED_PIECES.has(p.piece) && p.piece !== "electrical_panel" ? [i] : [],
);

const length = (points: readonly Point[]) =>
  points.slice(1).reduce((sum, b, i) => {
    const a = points[i] ?? b;
    return sum + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }, 0);

/** What the house's services take in these rooms, with this way of heating. */
export function servicesAmounts(
  rooms: readonly RoomId[],
  heating: Heating = DEFAULT_HEATING,
): Map<string, number> {
  const amounts = new Map<string, number>();
  const add = (id: string, n: number) => {
    if (n > 0) amounts.set(id, (amounts.get(id) ?? 0) + n);
  };
  const inRooms = (room: string) => rooms.includes(room as RoomId);
  for (const run of SERVICE_RUNS) {
    if (!fitsHeating(run.heating, heating)) continue;
    if (inRooms(run.room)) {
      add(run.item, Math.round(length(run.points) * 100) / 100);
      if (run.breaker) add(run.breaker.item, 1);
    }
    for (const index of run.devices ?? []) {
      const place = PLACEMENTS[index];
      if (place && inRooms(place.room) && BOXED.has(place.piece)) add("electrical_box", 1);
    }
  }
  for (const fitting of services.fittings as Fitting[]) {
    if (inRooms(fitting.room) && fitsHeating(fitting.heating, heating))
      add(fitting.item, fitting.count);
  }
  for (const [id, n] of amounts) amounts.set(id, Math.round(n * 100) / 100);
  return amounts;
}

/** Colour and drawn radius of each system. */
export const SERVICE_SYSTEMS = services.systems as Record<
  ServiceSystem,
  { color: string; radius: number }
>;
