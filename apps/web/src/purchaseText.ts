/**
 * The shopping list as plain text, one line per material, to paste into a
 * message to a store or a contractor.
 */
import type { Messages } from "./i18n";
import type { Item } from "./knowledge";
import type { PurchaseLine } from "./quantities";

export function purchaseText(
  lines: readonly PurchaseLine[],
  t: Messages,
  d: (text: string) => string,
  language: string,
): string {
  const fmt = (n: number) => n.toLocaleString(language, { maximumFractionDigits: 2 });
  return lines
    .map((line) => {
      const unit = t.units[line.quantity.unit];
      const pack = line.quantity.package;
      const packages =
        pack && line.need.packages !== undefined
          ? ` (${t.packages(line.need.packages, t.packageKind[pack.kind], `${fmt(pack.size)} ${unit}`)})`
          : "";
      const estimate = line.quantity.basis === "estimate" ? `, ${t.basis.estimate}` : "";
      return `- ${d(line.name)}: ${fmt(line.need.total)} ${unit}${packages}${estimate}`;
    })
    .join("\n");
}

/** Counted items as plain text: "- Shower valve: 1 pcs", "- PEX pipe: 12 m". */
export const FEET_PER_METRE = 3.28084;

/** A length kept in metres, said in metres or in feet. */
export const lengthText = (
  t: Messages,
  fmt: (n: number) => string,
  metres: number,
  feet: boolean,
) => (feet ? t.feet(fmt(metres * FEET_PER_METRE)) : t.metres(fmt(metres)));

export function itemsText(
  counted: readonly (readonly [Item, number])[],
  t: Messages,
  d: (text: string) => string,
  language: string,
  feet = false,
): string {
  const fmt = (n: number) => n.toLocaleString(language, { maximumFractionDigits: 2 });
  return counted
    .map(([item, amount]) => {
      const how =
        item.measure === "length" ? lengthText(t, fmt, amount, feet) : t.pieces(fmt(amount));
      return `- ${d(item.name)}: ${how}`;
    })
    .join("\n");
}
