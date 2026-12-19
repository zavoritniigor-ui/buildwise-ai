import { type ReactNode, createContext, useContext, useMemo } from "react";
import {
  CART_KEY,
  CART_STORE_KEY,
  type Cart,
  type CartLine,
  PRICES_KEY,
  PRICE_DATES_KEY,
  type PriceDates,
  type Prices,
  addToCart,
  isCart,
  isPriceDates,
  isPrices,
  isStore,
  priceKey,
} from "../cart";
import { useSavedState } from "../saved";
import { RETAILERS } from "../storeLinks";
import { useI18n } from "../i18n";

export interface CartState {
  cart: Cart;
  prices: Prices;
  /** when each price was typed */
  priceDates: PriceDates;
  /** the store the lines are bought at unless a line names another */
  store: string;
  add: (lines: readonly (readonly [string, CartLine])[]) => void;
  setAmount: (key: string, amount: number) => void;
  setLineStore: (key: string, store: string) => void;
  setStore: (store: string) => void;
  /** the price per package (or per unit) at a store; null clears it */
  setPrice: (store: string, key: string, price: number | null) => void;
  remove: (key: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartState | null>(null);

/** Keeps the cart, the prices typed and the chosen store in the browser between visits. */
export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useSavedState<Cart>(CART_KEY, {}, isCart);
  const [prices, setPrices] = useSavedState<Prices>(PRICES_KEY, {}, isPrices);
  const [priceDates, setPriceDates] = useSavedState<PriceDates>(PRICE_DATES_KEY, {}, isPriceDates);
  const [store, setStore] = useSavedState<string>(
    CART_STORE_KEY,
    RETAILERS[0]?.id ?? "rona",
    isStore,
  );
  const state = useMemo<CartState>(
    () => ({
      cart,
      prices,
      priceDates,
      store,
      add: (lines) => setCart((c) => addToCart(c, lines)),
      setAmount: (key, amount) =>
        setCart((c) => {
          const line = c[key];
          return line ? { ...c, [key]: { ...line, amount: Math.max(0, amount) } } : c;
        }),
      setLineStore: (key, next) =>
        setCart((c) => {
          const line = c[key];
          return line ? { ...c, [key]: { ...line, store: next } } : c;
        }),
      setStore,
      setPrice: (at, key, price) => {
        const id = priceKey(at, key);
        const value = price !== null && Number.isFinite(price) && price >= 0 ? price : null;
        const without = <T,>(r: Record<string, T>) =>
          Object.fromEntries(Object.entries(r).filter(([k]) => k !== id));
        const typedAt = new Date().toISOString();
        setPrices((p) => (value === null ? without(p) : { ...without(p), [id]: value }));
        setPriceDates((d) => (value === null ? without(d) : { ...without(d), [id]: typedAt }));
      },
      remove: (key) =>
        setCart((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== key))),
      clear: () => setCart({}),
    }),
    [cart, prices, priceDates, store, setCart, setPrices, setPriceDates, setStore],
  );
  return <CartContext.Provider value={state}>{children}</CartContext.Provider>;
}

/** The cart, or null outside the app (a list shown on its own has no cart). */
export function useCart(): CartState | null {
  return useContext(CartContext);
}

/** The top bar's button to the cart, with how many lines it holds. */
export function CartButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { t } = useI18n();
  const cart = useCart();
  const n = cart ? Object.keys(cart.cart).length : 0;
  return (
    <button type="button" className="calc-button" aria-expanded={open} onClick={onToggle}>
      {n > 0 ? t.cartCount(n) : t.cart}
    </button>
  );
}
