import { type CartLine, TAX_SOURCE, lineTotal, priceKey } from "../cart";
import { budget, isStale, roomLines } from "../budget";
import type { CalcSurface, RoomSize, RoomType } from "../calculator";
import { useI18n } from "../i18n";
import type { ProductPicks } from "../knowledge";
import { RETAILERS, storeLinks } from "../storeLinks";
import { AddAllToCart } from "./AddToCart";
import { useCart } from "./CartContext";

const storeName = (id: string) => RETAILERS.find((r) => r.id === id)?.name ?? id;

/**
 * The room's budget: each line it needs with the price typed at the chosen
 * store, the labour quoted, and the preliminary cost with Quebec's taxes.
 * Lines without a price are listed apart and not counted.
 */
export function BudgetSection({
  type,
  size,
  chosen,
  picks,
  labour,
  onLabour,
}: {
  type: RoomType;
  size: RoomSize;
  chosen: Partial<Record<CalcSurface, string>>;
  picks: ProductPicks;
  labour: number;
  onLabour: (amount: number) => void;
}) {
  const { t, d, language } = useI18n();
  const cart = useCart();
  if (!cart) return null;
  const money = (n: number) =>
    n.toLocaleString(language, { style: "currency", currency: "CAD", currencyDisplay: "symbol" });
  const fmt = (n: number) => n.toLocaleString(language, { maximumFractionDigits: 2 });
  const day = (iso: string) => new Date(iso).toLocaleDateString(language, { dateStyle: "medium" });
  const perOf = (line: CartLine) =>
    line.pack
      ? `${t.packageKind[line.pack.kind]} ${fmt(line.pack.size)} ${t.units[line.unit]}`
      : t.units[line.unit];

  const store = cart.store;
  const lines = roomLines(type, size, chosen, picks);
  const result = budget(lines, cart.prices, store, labour);

  return (
    <section className="budget" aria-labelledby="budget-title">
      <h2 id="budget-title" className="list-section">
        {t.budgetTitle}
      </h2>
      <p className="muted small no-print">{t.budgetNote}</p>
      <label className="cart-store">
        <span>{t.cartStore}</span>
        <select value={store} onChange={(e) => cart.setStore(e.target.value)}>
          {RETAILERS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>

      <ul className="cart-lines">
        {lines.map(([key, line]) => {
          const name = d(line.name);
          const id = priceKey(store, key);
          const price = cart.prices[id];
          const typedAt = cart.priceDates[id];
          const link = storeLinks({ manufacturer: "", name: line.search }).find(
            (l) => l.retailerId === store,
          );
          return (
            <li key={key} className="cart-line">
              <span className="purchase-name">{name}</span>
              <div className="cart-line-row">
                <span>
                  {fmt(line.amount)} × {perOf(line)}
                </span>
                {link && (
                  <a className="no-print" href={link.url} target="_blank" rel="noopener noreferrer">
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
                  <span className="muted">{t.cartPer(perOf(line))}</span>
                </label>
                {price !== undefined && (
                  <strong className="cart-line-total">{money(lineTotal(line, price))}</strong>
                )}
              </div>
              {price !== undefined && typedAt && (
                <span className="muted small">
                  {t.budgetPricedAt(day(typedAt))}
                  {isStale(typedAt) && (
                    <span className="basis basis-estimate"> {t.budgetStale}</span>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>

      <label className="calc-field calc-wide">
        <span>{t.budgetLabour}</span>
        <input
          type="number"
          inputMode="decimal"
          min={0}
          step="1"
          value={labour > 0 ? labour : ""}
          onChange={(e) => {
            const n = Number(e.target.value);
            onLabour(Number.isFinite(n) && n >= 0 ? n : 0);
          }}
        />
      </label>
      <p className="muted small no-print">{t.budgetLabourNote}</p>

      <section className="cart-total" aria-label={t.budgetEstimate}>
        <h2>
          {t.budgetEstimate} · {storeName(store)}
        </h2>
        {result.priced.length === 0 && result.labour === 0 ? (
          <p className="muted">{t.budgetEmpty}</p>
        ) : (
          <dl>
            <dt>{t.budgetMaterials}</dt>
            <dd>{money(result.materials)}</dd>
            <dt>{t.budgetLabourLine}</dt>
            <dd>{money(result.labour)}</dd>
            <dt>{t.cartSubtotal}</dt>
            <dd>{money(result.subtotal)}</dd>
            <dt>{t.cartGst}</dt>
            <dd>{money(result.gst)}</dd>
            <dt>{t.cartQst}</dt>
            <dd>{money(result.qst)}</dd>
            <dt>{t.cartTotal}</dt>
            <dd>
              <strong>{money(result.total)}</strong>
            </dd>
          </dl>
        )}
        {result.unpriced.length > 0 && (
          <>
            <p className="muted small">{t.budgetUnpriced(result.unpriced.length)}</p>
            <ul className="muted small budget-unpriced">
              {result.unpriced.map(({ key, line }) => (
                <li key={key}>{d(line.name)}</li>
              ))}
            </ul>
          </>
        )}
      </section>
      <AddAllToCart entries={lines} />
      <p className="muted small">
        <a className="citation" href={TAX_SOURCE} target="_blank" rel="noopener noreferrer">
          {t.cartTaxSource}
        </a>
      </p>
    </section>
  );
}
