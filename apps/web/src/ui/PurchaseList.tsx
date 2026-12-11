import { useI18n } from "../i18n";
import type { Buildup } from "../knowledge";
import { type Measure, type PurchaseLine, purchaseList } from "../quantities";
import { StoreLinks } from "../StoreLinks";
import { CopyListButton } from "./CopyListButton";

/** Everything to buy for one surface, with the retailers' own search links. */
export function PurchaseList({ buildup, measure }: { buildup: Buildup; measure: Measure }) {
  const { t } = useI18n();
  return <PurchaseLines title={t.purchaseTitle} lines={purchaseList(buildup, measure)} />;
}

/** A titled shopping list with store links, a copy button and the note on estimates. */
export function PurchaseLines({ title, lines }: { title: string; lines: readonly PurchaseLine[] }) {
  const { t } = useI18n();
  return (
    <section className="purchase" aria-label={title}>
      <h2>{title}</h2>
      <ul className="purchase-lines">
        {lines.map((line) => (
          <PurchaseLineRow key={`${line.quantity.search}-${line.quantity.unit}`} line={line} />
        ))}
      </ul>
      <CopyListButton lines={lines} />
      <p className="muted small">{t.purchaseNote}</p>
    </section>
  );
}

/** One line of a shopping list: the amount, its packages, whether it is an estimate,
 * and the retailers' own search links. */
export function PurchaseLineRow({ line }: { line: PurchaseLine }) {
  const { t, d, language } = useI18n();
  const fmt = (n: number) => n.toLocaleString(language, { maximumFractionDigits: 2 });
  const unit = t.units[line.quantity.unit];
  const name = d(line.name);
  return (
    <li className="purchase-line">
      <span className="purchase-name">{name}</span>
      <span className="purchase-amount">
        {fmt(line.need.total)} {unit}
        {line.quantity.package && line.need.packages !== undefined && (
          <>
            {" · "}
            {t.packages(
              line.need.packages,
              t.packageKind[line.quantity.package.kind],
              `${fmt(line.quantity.package.size)} ${unit}`,
            )}
          </>
        )}
        {line.quantity.basis === "estimate" && (
          <span className="basis basis-estimate"> {t.basis.estimate}</span>
        )}
      </span>
      <StoreLinks query={line.quantity.search} label={t.findIn(name)} />
    </li>
  );
}
