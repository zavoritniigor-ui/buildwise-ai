/**
 * What a room, or the whole house, needs: every fixture and device counted,
 * doors and windows once each, and baseboard and cabinets by the metre. All of
 * it is read from the same data the 3D model is built from (fixtures.json and
 * layout.json), so the list matches what a person sees and clicks.
 */
import fixtures from "./house/fixtures.json";
import {
  OPENINGS,
  ROOMS,
  type RoomId,
  baseboardRuns,
  findRoom,
  openingItems,
  roomOpenings,
  surfaceMeasure,
} from "./house/model";
import {
  type Item,
  type ItemCategory,
  KNOWLEDGE,
  type ProductPicks,
  applyProducts,
  buildupForSurface,
  findItem,
  swapItems,
} from "./knowledge";
import { plumbingAmounts } from "./plumbing";
import { servicesAmounts } from "./services";
import { DEFAULT_HEATING, HEATINGS, type Heating, fitsHeating } from "./heating";
import { structureAmounts } from "./structure";
import { newFrameAmounts } from "./newFrame";
import { ventilationAmounts } from "./ventilation";
import { type PurchaseLine, mergePurchases, purchaseList } from "./quantities";
import { type ObjectSize, kitLines } from "./kits";

export interface InventoryLine {
  item: Item;
  /** Pieces for items counted each; metres for items bought by length. */
  amount: number;
}

interface Placement {
  room: string;
  piece: string;
  heating?: readonly Heating[];
}

interface Part {
  item?: string;
  size: number[];
  y?: number;
  unit?: boolean;
  length?: boolean;
}

const ALL_ROOMS = ROOMS.map((r) => r.id);

/**
 * Items the house counts on their own: objects placed in the rooms, and what
 * the pipes, ducts, wiring and framing take. A kit adds only the other parts,
 * so nothing is bought twice.
 */
const COUNTED_ELSEWHERE: ReadonlySet<string> = new Set([
  ...Object.values(fixtures.pieces).flatMap((piece) => [
    piece.item,
    ...(piece.parts as Part[]).flatMap((part) => (part.item ? [part.item] : [])),
  ]),
  ...plumbingAmounts(ALL_ROOMS).keys(),
  ...ventilationAmounts(ALL_ROOMS).keys(),
  ...HEATINGS.flatMap((heating) => [...servicesAmounts(ALL_ROOMS, heating).keys()]),
  ...structureAmounts(ALL_ROOMS).keys(),
  ...newFrameAmounts(ALL_ROOMS).keys(),
]);

/** The size of an object made of these parts, in metres. */
function sizeOf(parts: readonly Part[], length: boolean): ObjectSize {
  const bottoms = parts.map((p) => p.y ?? 0);
  const tops = parts.map((p) => (p.y ?? 0) + (p.size[2] ?? 0));
  return {
    width: length
      ? parts.filter((p) => p.length).reduce((sum, p) => sum + (p.size[0] ?? 0), 0)
      : Math.max(...parts.map((p) => p.size[0] ?? 0)),
    depth: Math.max(...parts.map((p) => p.size[1] ?? 0)),
    height: Math.max(...tops) - Math.min(...bottoms),
  };
}

const CATEGORY_ORDER: readonly ItemCategory[] = [
  "door",
  "window",
  "stairs",
  "trim",
  "framing",
  "insulation",
  "membrane",
  "drywall",
  "paint",
  "flooring",
  "tile",
  "roofing",
  "cladding",
  "masonry",
  "decking",
  "concrete",
  "drainage",
  "landscaping",
  "cabinetry",
  "plumbing",
  "electrical",
  "lighting",
  "heating",
  "ventilation",
  "sealant",
  "hardware",
  "safety",
];

/**
 * newHouse counts the frame of a new house built to today's code (newFrame.ts:
 * roof trusses, I-joists) in place of the model's own frame. heating counts
 * only what that way of heating has (heating.ts).
 */
export function inventory(
  rooms: readonly RoomId[],
  picks: ProductPicks = {},
  newHouse = false,
  heating: Heating = DEFAULT_HEATING,
): InventoryLine[] {
  const amounts = new Map<string, number>();
  const add = (id: string, n: number) => amounts.set(id, (amounts.get(id) ?? 0) + n);
  const measure = (id: string) => findItem(id)?.measure ?? "each";
  const addKit = (id: string, size: ObjectSize) => {
    for (const line of kitLines(id, size))
      if (!COUNTED_ELSEWHERE.has(line.item.id)) add(line.item.id, line.amount);
  };

  for (const place of fixtures.placements as Placement[]) {
    if (!rooms.includes(place.room as RoomId) || !fitsHeating(place.heating, heating)) continue;
    const piece = fixtures.pieces[place.piece as keyof typeof fixtures.pieces];
    const parts = piece.parts as Part[];
    const byItem = new Map<string, Part[]>();
    for (const part of parts) {
      const id = part.item ?? piece.item;
      byItem.set(id, [...(byItem.get(id) ?? []), part]);
    }
    for (const [id, group] of byItem) {
      addKit(id, sizeOf(group, measure(id) === "length"));
      if (measure(id) === "length") {
        add(
          id,
          group.filter((p) => p.length).reduce((sum, p) => sum + (p.size[0] ?? 0), 0),
        );
      } else {
        const units = group.filter((p) => p.unit).length;
        add(id, units || 1);
      }
    }
  }

  const openings = new Set(rooms.flatMap((r) => roomOpenings(findRoom(r))));
  for (const opening of OPENINGS) {
    if (!openings.has(opening)) continue;
    for (const id of openingItems(opening)) {
      add(id, 1);
      addKit(id, { width: opening.width, depth: 0, height: opening.height });
    }
  }

  for (const [id, n] of plumbingAmounts(rooms)) add(id, n);
  for (const [id, n] of ventilationAmounts(rooms)) add(id, n);
  for (const [id, n] of servicesAmounts(rooms, heating)) add(id, n);
  for (const [id, n] of (newHouse ? newFrameAmounts : structureAmounts)(rooms)) add(id, n);

  for (const room of rooms) {
    const length = baseboardRuns(findRoom(room)).reduce((sum, r) => sum + (r.to - r.from), 0);
    if (length > 0) add("baseboard", length);
  }

  return [...swapItems(amounts, picks)]
    .map(([id, amount]) => {
      const item = KNOWLEDGE.items.find((i) => i.id === id);
      if (!item) throw new Error(`Unknown item ${id}`);
      const rounded = item.measure === "length" ? Math.round(amount * 100) / 100 : amount;
      return { item, amount: rounded };
    })
    .sort(
      (a, b) =>
        CATEGORY_ORDER.indexOf(a.item.category) - CATEGORY_ORDER.indexOf(b.item.category) ||
        a.item.name.localeCompare(b.item.name),
    );
}

/**
 * The materials for every surface of the rooms, each with the build-up the
 * person chose for it (or the default), added up across surfaces.
 */
export function surfacePurchases(
  rooms: readonly RoomId[],
  choices: Readonly<Record<string, string>> = {},
  picks: ProductPicks = {},
): PurchaseLine[] {
  const lists: PurchaseLine[][] = [];
  for (const id of rooms) {
    const room = findRoom(id);
    for (const surface of room.surfaces) {
      const base = buildupForSurface(id, surface, choices[`${id}.${surface}`]);
      if (!base) continue;
      const buildup = applyProducts(base, picks);
      lists.push(purchaseList(buildup, surfaceMeasure(room, surface)));
    }
  }
  return mergePurchases(lists);
}
