/**
 * What it takes to install or replace an object of the house: the kit from
 * data/kits.yaml, with each part's amount worked out from the object's size.
 * Amounts are common practice, not a manufacturer's figure.
 */
import { type Item, type Kit, KNOWLEDGE, findItem } from "./knowledge";

/** An object's size in metres: across, front to back, and up. */
export interface ObjectSize {
  width: number;
  depth: number;
  height: number;
}

export interface KitLine {
  item: Item;
  /** Pieces for items counted each; metres for items bought by length. */
  amount: number;
}

export function findKit(item: string): Kit | undefined {
  return KNOWLEDGE.kits.find((kit) => kit.item === item);
}

/** The kit's parts for `count` objects of this size; empty when it has none. */
export function kitLines(item: string, size: ObjectSize, count = 1): KitLine[] {
  const kit = findKit(item);
  if (!kit) return [];
  const base = {
    each: 1,
    width: size.width,
    perimeter: 2 * (size.width + size.height),
    area: size.width * size.height,
  };
  return kit.parts.flatMap((part) => {
    const found = findItem(part.item);
    if (!found) return [];
    const raw = part.amount * base[part.per] * (1 + part.waste) * count;
    const amount = found.measure === "length" ? Math.round(raw * 100) / 100 : Math.ceil(raw - 1e-9);
    return amount > 0 ? [{ item: found, amount }] : [];
  });
}
