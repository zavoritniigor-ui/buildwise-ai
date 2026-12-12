/**
 * Mechanical exhaust (house/ventilation.json) and lighting outlets
 * (house/fixtures.json), counted and checked against the Quebec Construction
 * Code, Chapter I Building (the National Building Code of Canada 2020 with
 * Quebec amendments). The limits and page numbers are those of that PDF
 * (document qc-building-2020), kept in data/requirements.yaml.
 *
 * The fan is the one the person picked (or the default); its HVI ratings come
 * from its manufacturer's data sheet (data/products.yaml).
 */
import fixtures from "./house/fixtures.json";
import layout from "./house/layout.json";
import ventilation from "./house/ventilation.json";
import { FOOTPRINT, ROOMS, type RoomId } from "./house/model";
import {
  type ItemProduct,
  type ProductPicks,
  chosenItemProduct,
  cite,
  findItem,
  limitOf,
  requirement,
} from "./knowledge";
import type { Point } from "./plumbing";

export const BUILDING_CODE = "qc-building-2020";

export interface Breach {
  rule: string;
  page: number;
  detail: string;
  /** the room the breach is in */
  room?: string;
}

interface Duct {
  item: string;
  flexible: boolean;
  rsi: number;
  unheated: boolean;
  points: readonly Point[];
}

export interface Fan {
  id: string;
  room: string;
  /** the fixtures.json piece of the fan */
  fixture: string;
  duct: Duct;
  outlet: { item: string; damper: boolean; intakeDistance: number | null; soffit: boolean };
}

const toPoint = ([x = 0, y = 0, z = 0]: readonly number[]): Point => [x, y, z];

export const FANS: readonly Fan[] = ventilation.fans.map((f) => ({
  ...f,
  duct: { ...f.duct, points: f.duct.points.map(toPoint) },
}));

/** 9.32.3.7.(4), p. 1072: a bathroom fan exhausts at least 25 L/s. */
export const REQUIRED_FLOW = limitOf("9.32.3.7.(4)");
/** Table 9.32.3.10.-B, p. 1074: bathroom fans, rated to HVI 915. */
export const MAX_SONES = limitOf("Table 9.32.3.10.-B");
/** L/s in one cfm. */
const CFM = 0.471947;
/** The code's own equivalence in Table 9.32.3.10.-A: 25 Pa = 0.1 in. of water. */
const PA_PER_INCH = 250;

const DUCTS = requirement("Table 9.32.3.11.-A").table;
if (!DUCTS) throw new Error("Table 9.32.3.11.-A has no table");
/** The table's airflow columns, L/s. */
const AIRFLOWS = DUCTS.columns;
/**
 * Table 9.32.3.11.-A, pp. 1075-1076: maximum length of duct, m, by the fan's
 * external static pressure (Pa), the duct diameter (mm) and the airflow column
 * (L/s, as AIRFLOWS).
 */
const DUCT_TABLE: Record<number, Record<number, readonly number[]>> = Object.fromEntries(
  Object.entries(DUCTS.rows).map(([pressure, cells]) => [
    Number(pressure),
    Object.fromEntries(Object.entries(cells).map(([d, lengths]) => [Number(d), lengths])),
  ]),
);
const PRESSURES = Object.keys(DUCT_TABLE)
  .map(Number)
  .sort((a, b) => a - b);
const DIAMETERS = [75, 100, 125, 150, 175, 200] as const;

/**
 * The maximum length of a duct, m, for a fan rated at `pressure` Pa: the
 * table's column at or below that pressure (the fan is rated at least there)
 * and the airflow column at or above `flow`. Zero where the table gives none.
 */
export function maxDuctLength(pressure: number, diameter: number, flow: number): number {
  const p = [...PRESSURES].reverse().find((x) => x <= pressure + 1e-9);
  const column = AIRFLOWS.findIndex((x) => x >= flow - 1e-9);
  if (p === undefined || column < 0) return 0;
  return DUCT_TABLE[p]?.[diameter]?.[column] ?? 0;
}

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const ductLength = (duct: Duct) =>
  duct.points.slice(1).reduce((sum, p, i) => sum + distance(duct.points[i] ?? p, p), 0);

/**
 * Whether a duct of this length and diameter can carry the required airflow
 * from a fan rated at this pressure. 9.32.3.11.(11): a flexible duct may be
 * sized with the next larger diameter, or as a duct twice as long.
 */
function ductFits(pressure: number, diameter: number, length: number, flexible: boolean): boolean {
  if (!flexible) return length <= maxDuctLength(pressure, diameter, REQUIRED_FLOW);
  const next = DIAMETERS.find((d) => d > diameter);
  return (
    2 * length <= maxDuctLength(pressure, diameter, REQUIRED_FLOW) ||
    (next !== undefined && length <= maxDuctLength(pressure, next, REQUIRED_FLOW))
  );
}

export interface FanRating {
  setting?: number;
  inWg: number;
  cfm: number;
  sones?: number;
}

/** The fan picked for a slot's fan item, with its ratings. */
export function chosenFan(picks: ProductPicks = {}): ItemProduct | undefined {
  const slot = findItem("bathroom_exhaust_fan")?.slot;
  return slot ? chosenItemProduct(slot, picks) : undefined;
}

/** The sound rating of a fan at a rating point: its own, else its setting's at 0.1 in. */
function sonesAt(ratings: readonly FanRating[], rating: FanRating): number | undefined {
  if (rating.sones !== undefined) return rating.sones;
  const rated = ratings.filter((r) => r.setting === rating.setting && r.sones !== undefined);
  return rated.length ? Math.min(...rated.map((r) => r.sones ?? Infinity)) : undefined;
}

/** The house's outer walls, from the rooms' extent. */
/** The outline of the house's walls: the main floor, which the basement and attic follow. */
function houseBounds() {
  return {
    minX: FOOTPRINT.x,
    maxX: FOOTPRINT.x + FOOTPRINT.width,
    minZ: FOOTPRINT.z,
    maxZ: FOOTPRINT.z + FOOTPRINT.depth,
  };
}

/** Checks each fan, its duct and outlet with the picked fan's ratings. */
export function checkVentilation(
  picks: ProductPicks = {},
  fans: readonly Fan[] = FANS,
  product: ItemProduct | undefined = chosenFan(picks),
): Breach[] {
  const breaches: Breach[] = [];
  const rate = product?.fan;
  for (const fan of fans) {
    const where = `${fan.id}`;
    const push = (b: Breach) => breaches.push({ ...b, room: fan.room });
    if (!rate) {
      push({ rule: "data", page: 0, detail: `${where}: no fan ratings` });
      continue;
    }
    const ratings = rate.ratings as readonly FanRating[];
    const flows = ratings.map((r) => ({ ...r, flow: r.cfm * CFM, pressure: r.inWg * PA_PER_INCH }));
    // 9.32.3.7.(4), p. 1072: at least 25 L/s, at a static pressure the table covers
    const enough = flows.filter(
      (r) => r.flow >= REQUIRED_FLOW - 1e-9 && r.pressure >= (PRESSURES[0] ?? 25) - 1e-9,
    );
    if (enough.length === 0)
      push({
        ...cite("9.32.3.7.(4)"),
        detail: `${where}: at most ${Math.max(...flows.map((r) => r.flow)).toFixed(1)} L/s, under ${REQUIRED_FLOW}`,
      });
    // Table 9.32.3.11.-A, pp. 1075-1076: the duct carries 25 L/s at the fan's pressure
    const length = ductLength(fan.duct);
    const fits = enough.filter((r) => ductFits(r.pressure, rate.duct, length, fan.duct.flexible));
    if (enough.length > 0 && fits.length === 0)
      push({
        ...cite("Table 9.32.3.11.-A"),
        detail: `${where}: ${length.toFixed(2)} m of ${rate.duct} mm duct is too long for the fan`,
      });
    // Table 9.32.3.10.-B, p. 1074: no louder than 3.5 sones where it meets the code
    const operating = fits.length ? fits : enough.length ? enough : flows;
    const quietest = Math.min(...operating.map((r) => sonesAt(ratings, r) ?? Infinity));
    if (quietest > MAX_SONES)
      push({
        ...cite("Table 9.32.3.10.-B"),
        detail: `${where}: ${Number.isFinite(quietest) ? quietest : "unrated"} sones, over ${MAX_SONES}`,
      });
    // 9.32.3.7.(6), p. 1072: a manual switch in the room served
    const switched = fixtures.placements.some(
      (p) =>
        p.room === fan.room &&
        p.piece === "switch" &&
        (p as { controls?: string }).controls === fan.fixture,
    );
    if (!switched) push({ ...cite("9.32.3.7.(6)"), detail: `${where}: no switch in the room` });
    // 9.32.3.11.(3), p. 1075: insulated to RSI 0.74 through unheated space
    const minRsi = limitOf("9.32.3.11.(3)");
    if (fan.duct.unheated && fan.duct.rsi < minRsi)
      push({ ...cite("9.32.3.11.(3)"), detail: `${where}: duct RSI under ${minRsi}` });
    // 9.32.3.11.(2), p. 1075: the duct ends outdoors, not in an enclosed space
    const end = fan.duct.points[fan.duct.points.length - 1];
    const b = houseBounds();
    const outside =
      end !== undefined &&
      (end[0] >= b.maxX || end[0] <= b.minX || end[2] >= b.maxZ || end[2] <= b.minZ);
    if (!outside) push({ ...cite("9.32.3.11.(2)"), detail: `${where}: does not reach outdoors` });
    // 9.32.3.13.(11) and (8), p. 1078: a backdraft damper, 100 mm above the ground
    if (!fan.outlet.damper)
      push({ ...cite("9.32.3.13.(11)"), detail: `${where}: no backdraft damper` });
    const minHeight = limitOf("9.32.3.13.(8)");
    if (end !== undefined && end[1] < minHeight)
      push({ ...cite("9.32.3.13.(8)"), detail: `${where}: outlet under ${minHeight * 1000} mm` });
    // 9.32.3.13.(4) and (5), p. 1077: 1.8 m from intakes and vented soffits
    const minIntake = limitOf("9.32.3.13.(4)");
    if (fan.outlet.intakeDistance !== null && fan.outlet.intakeDistance < minIntake)
      push({ ...cite("9.32.3.13.(4)"), detail: `${where}: intake within ${minIntake} m` });
    if (fan.outlet.soffit)
      push({ ...cite("9.32.3.13.(5)"), detail: `${where}: outlet in a soffit` });
  }
  return breaches;
}

interface Placement {
  room: string;
  piece: string;
  controls?: string;
  exterior?: boolean;
}

/**
 * 9.34.2.2.(1), p. 1089: a lighting outlet with fixture, controlled by a wall
 * switch, in every room of the dwelling; 9.34.2.1.(1), p. 1089: an exterior
 * light at every entrance, switched from inside.
 */
export function checkLighting(placements: readonly Placement[] = fixtures.placements): Breach[] {
  const breaches: Breach[] = [];
  const isLight = (piece: string) => {
    const item = fixtures.pieces[piece as keyof typeof fixtures.pieces]?.item;
    return item !== undefined && findItem(item)?.category === "lighting";
  };
  // the rooms of the dwelling: the basement and the main floor, not the attic or outside
  for (const room of ROOMS.filter((r) => r.level === "basement" || r.level === "ground")) {
    const here = placements.filter((p) => p.room === room.id);
    const lights = here.filter((p) => isLight(p.piece) && !p.exterior);
    const switches = here.filter((p) => p.piece === "switch" && !p.controls);
    if (lights.length === 0 || switches.length === 0)
      breaches.push({
        ...cite("9.34.2.2.(1)"),
        room: room.id,
        detail: `${room.id}: ${lights.length ? "no wall switch" : "no light fixture"}`,
      });
  }
  for (const entry of layout.openings.filter((o) => (o as { style?: string }).style === "entry")) {
    const here = placements.filter((p) => p.room === entry.room);
    const light = here.find((p) => p.exterior && isLight(p.piece));
    const switched = light && here.some((p) => p.piece === "switch" && p.controls === light.piece);
    if (!switched)
      breaches.push({
        ...cite("9.34.2.1.(1)"),
        room: entry.room,
        detail: `${entry.id}: ${light ? "exterior light not switched inside" : "no exterior light"}`,
      });
  }
  return breaches;
}

/**
 * What the ducts take: the length of each duct, a wall cap and two clamps per
 * fan, and a roll of foil tape for the joints (9.32.3.11.(8), p. 1075).
 */
export function ventilationAmounts(rooms: readonly RoomId[]): Map<string, number> {
  const amounts = new Map<string, number>();
  const add = (id: string, n: number) => amounts.set(id, (amounts.get(id) ?? 0) + n);
  for (const fan of FANS) {
    if (!rooms.includes(fan.room as RoomId)) continue;
    add(fan.duct.item, Math.round(ductLength(fan.duct) * 100) / 100);
    add(fan.outlet.item, 1);
    add(ventilation.sealing.clamp, 2);
    add(ventilation.sealing.tape, 1);
  }
  return amounts;
}
