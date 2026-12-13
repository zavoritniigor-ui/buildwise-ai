/**
 * Quick estimate for any room from its size: the surfaces' materials from the
 * chosen build-ups (manufacturer rates, in sheets, pails, rolls and cans), the
 * baseboard, an electrical rough-in and, for a bathroom, the plumbing.
 *
 * Openings are taken at the example house's sizes: interior doors 0.76 x 2.03 m
 * and windows 1.2 x 1.2 m. The electrical and plumbing parts are estimates and
 * are flagged as such in the app.
 */
import { type Buildup, KNOWLEDGE, type ProductPicks, applyProducts, swapItems } from "./knowledge";
import { type PurchaseLine, mergePurchases, purchaseList } from "./quantities";
import { plumbingAmounts } from "./plumbing";
import { ventilationAmounts } from "./ventilation";

export type RoomType = "dry" | "kitchen" | "bathroom" | "basement";
export type CalcSurface = "floor" | "walls" | "ceiling";

export interface RoomSize {
  length: number;
  width: number;
  height: number;
  doors: number;
  windows: number;
  /** for an L-shaped room: the rectangle cut from one corner of the
   * length x width box, m */
  notch?: { length: number; width: number };
}

export const DOOR = { width: 0.76, height: 2.03 };
export const WINDOW = { width: 1.2, height: 1.2 };

/** The build-ups each kind of room offers per surface; the first is the default. */
export const ROOM_TYPES: Record<RoomType, Record<CalcSurface, readonly string[]>> = {
  dry: {
    floor: ["dry-floor-wood", "tiled-floor-wood"],
    walls: ["painted-wall"],
    ceiling: ["painted-ceiling"],
  },
  kitchen: {
    floor: ["tiled-floor-wood", "dry-floor-wood"],
    walls: ["painted-wall", "painted-moisture-wall"],
    ceiling: ["painted-ceiling"],
  },
  bathroom: {
    floor: ["wet-floor-wood", "wet-floor-cement-board", "wet-floor-mapeguard"],
    walls: [
      "tiled-wet-wall",
      "tiled-wall-cement-board",
      "tiled-wall-mapeguard",
      "painted-moisture-wall",
    ],
    ceiling: ["painted-moisture-ceiling"],
  },
  basement: {
    floor: ["basement-floor-dimpled"],
    walls: ["basement-wall-foam", "painted-wall"],
    ceiling: ["painted-ceiling"],
  },
};

export interface Areas {
  floor: number;
  ceiling: number;
  walls: number;
  /** floor/wall joint, m */
  perimeter: number;
  /** wall length less the door widths, m */
  baseboard: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The corner cut of an L-shaped room, kept smaller than the room itself so
 * that both legs of the L stay. */
export function cornerCut(size: RoomSize): { length: number; width: number } {
  const n = size.notch;
  if (!n || n.length <= 0 || n.width <= 0 || n.length >= size.length || n.width >= size.width)
    return { length: 0, width: 0 };
  return n;
}

/**
 * The room's areas. An L-shaped room is its length x width box less the
 * corner cut: the floor and ceiling lose the cut, while the walls run round
 * the same perimeter as the box (the two inner walls of the L add up to the
 * two outer walls they replace).
 */
export function areas(size: RoomSize): Areas {
  const { length, width, height, doors, windows } = size;
  const perimeter = 2 * (length + width);
  const openings = doors * DOOR.width * DOOR.height + windows * WINDOW.width * WINDOW.height;
  const cut = cornerCut(size);
  const plan = length * width - cut.length * cut.width;
  return {
    floor: round2(plan),
    ceiling: round2(plan),
    walls: round2(Math.max(0, perimeter * height - openings)),
    perimeter: round2(perimeter),
    baseboard: round2(Math.max(0, perimeter - doors * DOOR.width)),
  };
}

const buildup = (id: string): Buildup | undefined => KNOWLEDGE.buildups.find((b) => b.id === id);

/** The build-ups a room type offers for a surface. */
export function options(type: RoomType, surface: CalcSurface): Buildup[] {
  return ROOM_TYPES[type][surface].flatMap((id) => buildup(id) ?? []);
}

/** The surfaces' materials, merged across floor, walls and ceiling. */
export function surfaceMaterials(
  type: RoomType,
  size: RoomSize,
  chosen: Partial<Record<CalcSurface, string>> = {},
  picks: ProductPicks = {},
): PurchaseLine[] {
  const a = areas(size);
  const lists = (["floor", "walls", "ceiling"] as const).map((surface) => {
    const offered = options(type, surface);
    const pick = offered.find((b) => b.id === chosen[surface]) ?? offered[0];
    return pick
      ? purchaseList(applyProducts(pick, picks), { area: a[surface], perimeter: a.perimeter })
      : [];
  });
  return mergePurchases(lists);
}

export interface Estimate {
  item: string;
  amount: number;
}

/**
 * Electrical rough-in estimate: a receptacle for every 3.6 m of wall (so that
 * no point along the floor line is more than 1.8 m from one), a switch per
 * door and one in the room for its exhaust fan (Quebec building code
 * 9.32.3.7.(6)), a ceiling light per 15 m² of floor, a box per device, and NMD90 cable
 * for a loop round the room, a drop to every device and a 5 m home run.
 */
export function electrical(type: RoomType, size: RoomSize): Estimate[] {
  const a = areas(size);
  const receptacles = Math.max(1, Math.ceil(a.perimeter / 3.6));
  const fans = type === "bathroom" ? 1 : 0;
  const switches = Math.max(1, size.doors) + fans;
  const lights = Math.max(1, Math.ceil(a.floor / 15));
  const gfci = type === "bathroom" ? 1 : type === "kitchen" ? 2 : 0;
  const devices = receptacles + gfci + switches + lights + fans;
  const cable = a.perimeter + devices * size.height + 5;
  return [
    { item: "duplex_receptacle", amount: receptacles },
    { item: "gfci_receptacle", amount: gfci },
    { item: "light_switch", amount: switches },
    { item: "ceiling_light", amount: lights },
    { item: "bathroom_exhaust_fan", amount: fans },
    { item: "electrical_box", amount: devices },
    { item: "nmd90_cable", amount: Math.ceil(cable) },
  ].filter((e) => e.amount > 0);
}

/** Perimeter of the code-checked example bathroom (3 x 2.5 m), m. */
const EXAMPLE_BATHROOM_PERIMETER = 11;
const LENGTH_ITEMS = /_pipe_|^nmd90/;
const SCALED_COUNTS = /hanger|clip|crimp_ring|expansion_ring/;

/**
 * Bathroom plumbing estimate: the example bathroom's rough-in (which passes the
 * Quebec plumbing code), with pipe lengths and supports scaled by the ratio of
 * the room's perimeter to the example's; fixture fittings stay as they are.
 * Rings follow the chosen PEX brand's joining system.
 */
export function plumbing(type: RoomType, size: RoomSize, picks: ProductPicks = {}): Estimate[] {
  if (type !== "bathroom") return [];
  const ratio = areas(size).perimeter / EXAMPLE_BATHROOM_PERIMETER;
  return [...swapItems(plumbingAmounts(["bathroom"]), picks)].map(([item, amount]) => ({
    item,
    amount: LENGTH_ITEMS.test(item)
      ? round2(amount * ratio)
      : SCALED_COUNTS.test(item)
        ? Math.ceil(amount * ratio)
        : amount,
  }));
}

/** The build-ups the room uses with the current technology choices. */
export function chosenBuildups(
  type: RoomType,
  chosen: Partial<Record<CalcSurface, string>> = {},
): Buildup[] {
  return (["floor", "walls", "ceiling"] as const).flatMap((surface) => {
    const offered = options(type, surface);
    const pick = offered.find((b) => b.id === chosen[surface]) ?? offered[0];
    return pick ? [pick] : [];
  });
}

/**
 * Bathroom exhaust duct, wall cap, clamps and foil tape, as for the example
 * bathroom's duct to its outside wall; the duct and cap follow the picked
 * fan's duct size.
 */
export function ventilationRows(type: RoomType, picks: ProductPicks = {}): Estimate[] {
  if (type !== "bathroom") return [];
  return [...swapItems(ventilationAmounts(["bathroom"]), picks)].map(([item, amount]) => ({
    item,
    amount,
  }));
}
