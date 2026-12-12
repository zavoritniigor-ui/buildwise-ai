import { useState } from "react";
import type { CartLine } from "../cart";
import { useI18n } from "../i18n";
import { useCart } from "./CartContext";

/** A small + that puts one line of a list in the cart; nothing outside the app's cart. */
export function AddLineToCart({ entry, name }: { entry: [string, CartLine]; name: string }) {
  const { t } = useI18n();
  const cart = useCart();
  const [added, setAdded] = useState(false);
  if (!cart) return null;
  return (
    <button
      type="button"
      className={added ? "add-to-cart is-added" : "add-to-cart"}
      aria-label={t.addToCart(name)}
      title={added ? t.addedToCart : t.addToCart(name)}
      onClick={() => {
        cart.add([entry]);
        setAdded(true);
      }}
    >
      {added ? "✓" : "+"}
    </button>
  );
}

/** Puts every line of a list in the cart at once. */
export function AddAllToCart({ entries }: { entries: readonly [string, CartLine][] }) {
  const { t } = useI18n();
  const cart = useCart();
  const [added, setAdded] = useState(false);
  if (!cart || entries.length === 0) return null;
  return (
    <button
      type="button"
      className="copy-list"
      onClick={() => {
        cart.add(entries);
        setAdded(true);
      }}
    >
      {added ? t.addedToCart : t.addAllToCart}
    </button>
  );
}
