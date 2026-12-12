import { useI18n } from "../i18n";
import type { Buildup } from "../knowledge";
import { type Measure, type PurchaseLine, purchaseList } from "../quantities";
import { unitShown } from "../purchaseText";
import { StoreLinks } from "../StoreLinks";
import { CopyListButton } from "./CopyListButton";

/** Everything to buy for one surface, with the retailers' own search links. */
export function PurchaseList({
  buildup,
  measure,
  feet = false,
}: {
  buildup: Buildup;
  measure: Measure;
  /** say lengths and areas in feet */
  feet?: boolean;
}) {
  const { t } = useI18n();
  return (
    <PurchaseLines title={t.purchaseTitle} lines={purchaseList(buildup, measure)} feet={feet} />
  );
}

/** A titled shopping list with store links, a copy button and the note on estimates. */
export function PurchaseLines({
  title,
  lines,
  feet = false,
}: {
  title: string;
  lines: readonly PurchaseLine[];
  feet?: boolean;
}) {
  const { t } = useI18n();
  return (
    <section className="purchase" aria-label={title}>
      <h2>{title}</h2>
      <ul className="purchase-lines">
        {lines.map((line) => (
          <PurchaseLineRow
            key={`${line.quantity.search}-${line.quantity.unit}`}
            line={line}
            feet={feet}
          />
        ))}
      </ul>
      <CopyListButton lines={lines} feet={feet} />
      <p className="muted small">{t.purchaseNote}</p>
    </section>
  );
}

/** One line of a shopping list: the amount, its packages, whether it is an estimate,
 * and the retailers' own search links. */
export function PurchaseLineRow({ line, feet = false }: { line: PurchaseLine; feet?: boolean }) {
  const { t, d, language } = useI18n();
  const fmt = (n: number) => n.toLocaleString(language, { maximumFractionDigits: 2 });
  const { factor, label: unit } = unitShown(t, line.quantity.unit, feet);
  const name = d(line.name);
  return (
    <li className="purchase-line">
      <span className="purchase-name">{name}</span>
      <span className="purchase-amount">
        {fmt(line.need.total * factor)} {unit}
        {line.quantity.package && line.need.packages !== undefined && (
          <>
            {" · "}
            {t.packages(
              line.need.packages,
              t.packageKind[line.quantity.package.kind],
              `${fmt(line.quantity.package.size * factor)} ${unit}`,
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
