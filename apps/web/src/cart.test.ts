import { expect, test } from "vitest";
import {
  type Cart,
  addToCart,
  cartTotals,
  isCart,
  isPrices,
  lineFromItem,
  lineFromPurchase,
  priceKey,
} from "./cart";
import { findItem } from "./knowledge";
import type { PurchaseLine } from "./quantities";

const thinset: PurchaseLine = {
  name: "modified thinset mortar",
  quantity: {
    per: "area",
    amount: 5,
    unit: "kg",
    waste: 0,
    basis: "manufacturer",
    package: { kind: "bag", size: 22.7 },
    search: "modified thinset mortar",
  },
  need: { raw: 30, total: 30, packages: 2 },
};

test("a line added twice adds up, in packages where it comes in packages", () => {
  const entry = lineFromPurchase(thinset);
  expect(entry[1]).toMatchObject({ amount: 2, unit: "kg", pack: { kind: "bag", size: 22.7 } });
  const cart = addToCart(addToCart({}, [entry]), [entry]);
  expect(cart[entry[0]]?.amount).toBe(4);
});

test("a counted item comes in its own unit", () => {
  const item = findItem("joist_hanger");
  if (!item) throw new Error("joist_hanger is missing");
  const [key, line] = lineFromItem(item, 13, {});
  expect(key).toBe(`item:${item.search}`);
  expect(line).toMatchObject({ amount: 13, unit: "pcs" });
});

test("totals per store add Quebec's GST and QST on the price before tax", () => {
  const cart: Cart = {
    a: { name: "A", search: "a", amount: 2, unit: "pcs" },
    b: { name: "B", search: "b", amount: 1, unit: "pcs", store: "home-depot-ca" },
    c: { name: "C", search: "c", amount: 3, unit: "pcs" },
  };
  const prices = { [priceKey("rona", "a")]: 10, [priceKey("home-depot-ca", "b")]: 100 };
  const [rona, depot] = cartTotals(cart, prices, "rona");
  expect(rona).toMatchObject({
    store: "rona",
    lines: 2,
    unpriced: 1,
    subtotal: 20,
    gst: 1,
    qst: 2,
    total: 23,
  });
  expect(depot).toMatchObject({ subtotal: 100, gst: 5, qst: 9.98, total: 114.98 });
});

test("what the browser kept is checked before it is used", () => {
  expect(isCart({ a: { name: "A", search: "a", amount: 1, unit: "pcs" } })).toBe(true);
  expect(isCart({ a: { name: "A", search: "a", amount: -1, unit: "pcs" } })).toBe(false);
  expect(isCart({ a: { name: "A", search: "a", amount: 1, unit: "pcs", store: "x" } })).toBe(false);
  expect(isPrices({ "rona|a": 3.5 })).toBe(true);
  expect(isPrices({ "rona|a": "3.5" })).toBe(false);
});
