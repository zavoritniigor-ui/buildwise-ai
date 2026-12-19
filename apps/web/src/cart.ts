/**
 * The cart: what the person means to buy, gathered from any shopping list in
 * the app, with the store they will buy each line at and the price they read
 * there, added up with Quebec's sales taxes.
 *
 * BuildWise never reads a store's prices itself (decision 0002: no scraping,
 * and no Quebec store offers a public price API). The person opens each line
 * in the store's own search, types the price the store shows, and the cart
 * keeps it for the next visit. The totals are therefore an estimate from the
 * prices typed; the order is placed, and the real total paid, on the store's
 * own site or at its counter.
 */
import {
  type Item,
  type Package,
  type ProductPicks,
  type Quantity,
  itemPurchase,
} from "./knowledge";
import type { PurchaseLine } from "./quantities";
import { RETAILERS } from "./storeLinks";

/** Quebec's sales taxes, both on the price before tax (Revenu Québec, "Basic
 * Rules for Applying the GST/HST and QST" and "Tables of GST and QST Rates":
 * GST 5% since 2008-01-01, QST 9.975% since 2013-01-01). */
export const GST = 0.05;
export const QST = 0.09975;
export const TAX_SOURCE =
  "https://www.revenuquebec.ca/en/businesses/consumption-taxes/gsthst-and-qst/basic-rules-for-applying-the-gsthst-and-qst/tables-of-gst-and-qst-rates/";

export type CartUnit = Quantity["unit"];
export type PackKind = Package["kind"];

export interface CartLine {
  /** the name to show, in English (translated where it is shown) */
  name: string;
  /** what to type in the store's search */
  search: string;
  /** how many: packages where the line comes in packages, else units */
  amount: number;
  unit: CartUnit;
  /** the package the line is bought in, if any: then amount counts packages */
  pack?: { kind: PackKind; size: number };
  /** the store chosen for this line; the cart's store where none is */
  store?: string;
}

/** Lines by key; a line added twice adds up. */
export type Cart = Record<string, CartLine>;
/** Price typed per "store|line key": per package, or per unit with no package. */
export type Prices = Record<string, number>;

export const CART_KEY = "buildwise:cart";
export const PRICES_KEY = "buildwise:cart-prices";
export const CART_STORE_KEY = "buildwise:cart-store";
/** When each price was typed, by the same "store|line key": ISO time. */
export type PriceDates = Record<string, string>;
export const PRICE_DATES_KEY = "buildwise:cart-price-dates";

/** A line of a surface's shopping list, as the cart keeps it. */
export function lineFromPurchase(line: PurchaseLine): [string, CartLine] {
  const { quantity, need } = line;
  const pack =
    quantity.package && need.packages !== undefined
      ? { kind: quantity.package.kind, size: quantity.package.size }
      : undefined;
  return [
    `search:${quantity.search}|${quantity.unit}`,
    {
      name: line.name,
      search: quantity.search,
      amount: pack ? (need.packages ?? 0) : roundAmount(need.total),
      unit: quantity.unit,
      ...(pack ? { pack } : {}),
    },
  ];
}

/** A counted item (a fixture, a length of pipe), in the chosen brand's packages
 * where the brand sells it in packages. */
export function lineFromItem(item: Item, amount: number, picks: ProductPicks): [string, CartLine] {
  const sold = itemPurchase(item.id, amount, picks);
  const unit: CartUnit = item.measure === "length" ? "m" : "pcs";
  const search = sold?.search ?? item.search;
  const pack =
    sold?.package && sold.packages !== undefined
      ? { kind: sold.package.kind, size: sold.package.size }
      : undefined;
  return [
    `item:${search}`,
    {
      name: sold ? `${sold.product.brand} ${sold.product.name}` : item.name,
      search,
      amount: pack ? (sold?.packages ?? 0) : roundAmount(amount),
      unit,
      ...(pack ? { pack } : {}),
    },
  ];
}

const roundAmount = (n: number) => Math.round(n * 100) / 100;
const cents = (n: number) => Math.round(n * 100) / 100;

/** The cart with the lines added: a line already there grows by the amount. */
export function addToCart(cart: Cart, lines: readonly (readonly [string, CartLine])[]): Cart {
  const next: Cart = { ...cart };
  for (const [key, line] of lines) {
    if (!(line.amount > 0)) continue;
    const current = next[key];
    next[key] = current
      ? { ...current, amount: roundAmount(current.amount + line.amount) }
      : { ...line };
  }
  return next;
}

export const storeOf = (line: CartLine, cartStore: string) => line.store ?? cartStore;
export const priceKey = (store: string, key: string) => `${store}|${key}`;

export interface StoreTotal {
  store: string;
  /** lines bought at this store */
  lines: number;
  /** of them, lines with no price typed yet */
  unpriced: number;
  subtotal: number;
  gst: number;
  qst: number;
  total: number;
}

/** Totals per store, in the order of the stores, from the prices typed. */
export function cartTotals(cart: Cart, prices: Prices, cartStore: string): StoreTotal[] {
  const byStore = new Map<string, StoreTotal>();
  for (const [key, line] of Object.entries(cart)) {
    const store = storeOf(line, cartStore);
    const total = byStore.get(store) ?? {
      store,
      lines: 0,
      unpriced: 0,
      subtotal: 0,
      gst: 0,
      qst: 0,
      total: 0,
    };
    total.lines += 1;
    const price = prices[priceKey(store, key)];
    if (price === undefined) total.unpriced += 1;
    else total.subtotal = cents(total.subtotal + lineTotal(line, price));
    byStore.set(store, total);
  }
  const order = RETAILERS.map((r) => r.id);
  return [...byStore.values()]
    .map((t) => {
      const gst = cents(t.subtotal * GST);
      const qst = cents(t.subtotal * QST);
      return { ...t, gst, qst, total: cents(t.subtotal + gst + qst) };
    })
    .sort((a, b) => order.indexOf(a.store) - order.indexOf(b.store));
}

export const lineTotal = (line: CartLine, price: number) => cents(line.amount * price);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const UNITS = new Set(["kg", "m2", "m", "L", "pcs"]);
const PACKS = new Set(["bag", "roll", "box", "pail", "can", "sheet", "coil", "length", "bundle"]);
const STORES = new Set(RETAILERS.map((r) => r.id));

const isLine = (value: unknown): value is CartLine =>
  isRecord(value) &&
  typeof value.name === "string" &&
  typeof value.search === "string" &&
  typeof value.amount === "number" &&
  Number.isFinite(value.amount) &&
  value.amount >= 0 &&
  typeof value.unit === "string" &&
  UNITS.has(value.unit) &&
  (value.store === undefined || (typeof value.store === "string" && STORES.has(value.store))) &&
  (value.pack === undefined ||
    (isRecord(value.pack) &&
      typeof value.pack.kind === "string" &&
      PACKS.has(value.pack.kind) &&
      typeof value.pack.size === "number"));

export const isCart = (value: unknown): value is Cart =>
  isRecord(value) && Object.values(value).every(isLine);

export const isPrices = (value: unknown): value is Prices =>
  isRecord(value) &&
  Object.values(value).every((p) => typeof p === "number" && Number.isFinite(p) && p >= 0);

export const isPriceDates = (value: unknown): value is PriceDates =>
  isRecord(value) &&
  Object.values(value).every((d) => typeof d === "string" && Number.isFinite(Date.parse(d)));

export const isStore = (value: unknown): value is string =>
  typeof value === "string" && STORES.has(value);
