import { type CartLine, TAX_SOURCE, cartTotals, lineTotal, priceKey, storeOf } from "../cart";
import { useI18n } from "../i18n";
import { RETAILERS, storeLinks } from "../storeLinks";
import { CopyTextButton } from "./CopyListButton";
import { useCart } from "./CartContext";

const storeName = (id: string) => RETAILERS.find((r) => r.id === id)?.name ?? id;

/** The cart: each line with its store, a link to it there, the price typed and
 * the line's cost; then the totals per store with Quebec's taxes. */
export function CartSheet({ onClose }: { onClose: () => void }) {
  const { t, d, language } = useI18n();
  const cart = useCart();
  if (!cart) return null;
  const money = (n: number) =>
    n.toLocaleString(language, { style: "currency", currency: "CAD", currencyDisplay: "symbol" });
  const fmt = (n: number) => n.toLocaleString(language, { maximumFractionDigits: 2 });
  const perOf = (line: CartLine) =>
    line.pack
      ? `${t.packageKind[line.pack.kind]} ${fmt(line.pack.size)} ${t.units[line.unit]}`
      : t.units[line.unit];
  const entries = Object.entries(cart.cart);
  const totals = cartTotals(cart.cart, cart.prices, cart.store);
  return (
    <aside className="sheet cart-sheet" aria-labelledby="sheet-title">
      <header>
        <div>
          <p className="sheet-kicker">{t.house}</p>
          <h1 id="sheet-title">{t.cart}</h1>
        </div>
        <button type="button" className="icon" onClick={onClose} aria-label={t.close}>
          ×
        </button>
      </header>
      {entries.length === 0 ? (
        <p className="muted">{t.cartEmpty}</p>
      ) : (
        <>
          <label className="cart-store">
            <span>{t.cartStore}</span>
            <select value={cart.store} onChange={(e) => cart.setStore(e.target.value)}>
              {RETAILERS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <ul className="cart-lines">
            {entries.map(([key, line]) => {
              const name = d(line.name);
              const store = storeOf(line, cart.store);
              const price = cart.prices[priceKey(store, key)];
              const link = storeLinks({ manufacturer: "", name: line.search }).find(
                (l) => l.retailerId === store,
              );
              const per = perOf(line);
              return (
                <li key={key} className="cart-line">
                  <span className="purchase-name">{name}</span>
                  <div className="cart-line-row">
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      value={line.amount}
                      aria-label={t.cartAmount(name)}
                      onChange={(e) => cart.setAmount(key, Number(e.target.value) || 0)}
                    />
                    <span className="muted">× {per}</span>
                  </div>
                  <div className="cart-line-row">
                    <select
                      value={store}
                      aria-label={t.cartLineStore(name)}
                      onChange={(e) => cart.setLineStore(key, e.target.value)}
                    >
                      {RETAILERS.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                    {link && (
                      <a href={link.url} target="_blank" rel="noopener noreferrer">
                        {t.cartOpen(storeName(store))}
                      </a>
                    )}
                  </div>
                  <div className="cart-line-row">
                    <label>
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="0.01"
                        value={price ?? ""}
                        aria-label={t.cartPrice(name)}
                        onChange={(e) =>
                          cart.setPrice(
                            store,
                            key,
                            e.target.value === "" ? null : Number(e.target.value),
                          )
                        }
                      />{" "}
                      <span className="muted">{t.cartPer(per)}</span>
                    </label>
                    {price !== undefined && (
                      <strong className="cart-line-total">{money(lineTotal(line, price))}</strong>
                    )}
                    <button
                      type="button"
                      className="icon"
                      aria-label={t.cartRemove(name)}
                      onClick={() => cart.remove(key)}
                    >
                      ×
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {totals.map((total) => (
            <section key={total.store} className="cart-total" aria-label={storeName(total.store)}>
              <h2>{storeName(total.store)}</h2>
              <dl>
                <dt>{t.cartSubtotal}</dt>
                <dd>{money(total.subtotal)}</dd>
                <dt>{t.cartGst}</dt>
                <dd>{money(total.gst)}</dd>
                <dt>{t.cartQst}</dt>
                <dd>{money(total.qst)}</dd>
                <dt>{t.cartTotal}</dt>
                <dd>
                  <strong>{money(total.total)}</strong>
                </dd>
              </dl>
              {total.unpriced > 0 && (
                <p className="muted small">{t.cartUnpriced(total.unpriced)}</p>
              )}
              <CopyTextButton
                label={t.cartCopyStore(storeName(total.store))}
                text={[
                  storeName(total.store),
                  ...entries
                    .filter(([, line]) => storeOf(line, cart.store) === total.store)
                    .map(([key, line]) => {
                      const price = cart.prices[priceKey(total.store, key)];
                      const cost = price === undefined ? "" : `, ${money(lineTotal(line, price))}`;
                      return `- ${d(line.name)}: ${fmt(line.amount)} × ${perOf(line)}${cost} (${t.cartSearchFor} ${line.search})`;
                    }),
                  `${t.cartTotal}: ${money(total.total)}`,
                ].join("\n")}
              />
            </section>
          ))}
          <button type="button" className="copy-list" onClick={cart.clear}>
            {t.cartClear}
          </button>
        </>
      )}
      <p className="muted small">
        {t.cartNote}{" "}
        <a className="citation" href={TAX_SOURCE} target="_blank" rel="noopener noreferrer">
          {t.cartTaxSource}
        </a>
      </p>
    </aside>
  );
}
