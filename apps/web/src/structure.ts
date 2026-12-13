/**
 * The framing and foundation of the house (house/structure.json, written by
 * tools/house-model/structure.py): footings, sill, floor joists, the beam and
 * its posts, wall studs and plates, headers over every door and window, and
 * the ceiling joists and rafters, counted for the materials list.
 *
 * Counting, for the rooms asked about:
 * - lumber, beam, sill plate and gasket: the length of each member, per item;
 * - studs, posts: one per member;
 * - the items with no member of their own (joist hangers, sheathing panels,
 *   the rafters the model already draws), as the data lists them.
 * Footings are drawn but not counted: they are poured from ready-mix.
 *
 * Member sizes are those of a typical house of this size; span tables or a
 * designer size them for a real one.
 */
import structure from "./house/structure.json";
import type { RoomId } from "./house/model";
import { findItem } from "./knowledge";

export type Point = readonly [number, number, number];

export interface Member {
  kind: string;
  item: string;
  room: string;
  level: string;
  material: string;
  a: Point;
  b: Point;
  /** cross-section: w along the plan axis named by across, then h */
  size: readonly [number, number];
  across: "x" | "z";
  counted?: boolean;
}

export const MEMBERS = structure.members as unknown as readonly Member[];

export const STRUCTURE_MATERIALS = structure.materials as Record<string, { color: string }>;

export const memberLength = (m: Member) =>
  Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2]);

/** An item with no member of its own, counted per room (structure.json counts). */
export interface FrameCount {
  room: string;
  item: string;
  count: number;
}

export const STRUCTURE_COUNTS = structure.counts as readonly FrameCount[];

/** What a frame takes, for the rooms asked about: members by length or by the
 * piece, as their item is bought, and the counts with no member of their own. */
export function frameAmounts(
  members: readonly Member[],
  counts: readonly FrameCount[],
  rooms: readonly RoomId[],
): Map<string, number> {
  const amounts = new Map<string, number>();
  const add = (id: string, n: number) => {
    if (n > 0) amounts.set(id, (amounts.get(id) ?? 0) + n);
  };
  const inRooms = (room: string) => rooms.includes(room as RoomId);
  for (const m of members) {
    if (m.counted === false || !inRooms(m.room)) continue;
    add(m.item, findItem(m.item)?.measure === "length" ? memberLength(m) : 1);
  }
  for (const c of counts) {
    if (inRooms(c.room)) add(c.item, c.count);
  }
  for (const [id, n] of amounts) amounts.set(id, Math.round(n * 100) / 100);
  return amounts;
}

/** The framing of the example house as the model draws it. */
export function structureAmounts(rooms: readonly RoomId[]): Map<string, number> {
  return frameAmounts(MEMBERS, STRUCTURE_COUNTS, rooms);
}
