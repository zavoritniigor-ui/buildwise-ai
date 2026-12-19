/**
 * The budget of the person's own bathroom: every line its shopping lists need
 * (surface materials, baseboard, wiring, ventilation and plumbing), priced
 * with the prices the person typed at the chosen store, plus the labour they
 * were quoted, with Quebec's sales taxes.
 *
 * The prices are the cart's (one price per store and line), so a price typed
 * here is there in the cart and the other way round. A line with no price is
 * never counted as zero: it is listed apart, so the total does not look whole.
 */
import {
  type CalcSurface,
  type RoomSize,
  type RoomType,
  areas,
  electrical,
  plumbing,
  surfaceMaterials,
  ventilationRows,
} from "./calculator";
import {
  type CartLine,
  GST,
  type Prices,
  QST,
  addToCart,
  lineFromItem,
  lineFromPurchase,
  lineTotal,
  priceKey,
} from "./cart";
import { type ProductPicks, findItem } from "./knowledge";

/** A price older than this may have changed at the store. */
export const PRICE_FRESH_DAYS = 30;

/** Every line the room needs, as cart lines: the same product once. */
export function roomLines(
  type: RoomType,
  size: RoomSize,
  chosen: Partial<Record<CalcSurface, string>>,
  picks: ProductPicks,
): [string, CartLine][] {
  const materials = surfaceMaterials(type, size, chosen, picks).map(lineFromPurchase);
  const counted = [
    { item: "baseboard", amount: areas(size).baseboard },
    ...electrical(type, size),
    ...ventilationRows(type, picks),
    ...plumbing(type, size, picks),
  ].flatMap(({ item, amount }) => {
    const found = findItem(item);
    return found ? [lineFromItem(found, amount, picks)] : [];
  });
  return Object.entries(addToCart({}, [...materials, ...counted]));
}

export interface Budget {
  /** lines with a price at the store, with their cost */
  priced: { key: string; line: CartLine; price: number; cost: number }[];
  /** lines with no price yet: not counted */
  unpriced: { key: string; line: CartLine }[];
  materials: number;
  labour: number;
  subtotal: number;
  gst: number;
  qst: number;
  total: number;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * The budget at one store: materials from the typed prices, plus the labour
 * quoted before tax. Taxes apply to both, as a contractor registered for the
 * GST and QST charges them on the work.
 */
export function budget(
  lines: readonly [string, CartLine][],
  prices: Prices,
  store: string,
  labour = 0,
): Budget {
  const priced: Budget["priced"] = [];
  const unpriced: Budget["unpriced"] = [];
  for (const [key, line] of lines) {
    const price = prices[priceKey(store, key)];
    if (price === undefined) unpriced.push({ key, line });
    else priced.push({ key, line, price, cost: lineTotal(line, price) });
  }
  const materials = cents(priced.reduce((sum, p) => sum + p.cost, 0));
  const work = cents(Math.max(0, labour));
  const subtotal = cents(materials + work);
  const gst = cents(subtotal * GST);
  const qst = cents(subtotal * QST);
  return {
    priced,
    unpriced,
    materials,
    labour: work,
    subtotal,
    gst,
    qst,
    total: cents(subtotal + gst + qst),
  };
}

/** Whether a price typed on that day may have changed by now. */
export function isStale(typedAt: string | undefined, now: Date = new Date()): boolean {
  if (typedAt === undefined) return false;
  const at = Date.parse(typedAt);
  if (!Number.isFinite(at)) return false;
  return now.getTime() - at > PRICE_FRESH_DAYS * 24 * 60 * 60 * 1000;
}
