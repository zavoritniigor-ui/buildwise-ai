/**
 * The shopping list as plain text, one line per material, to paste into a
 * message to a store or a contractor.
 */
import type { Messages } from "./i18n";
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
