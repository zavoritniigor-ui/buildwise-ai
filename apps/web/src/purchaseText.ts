/**
 * The shopping list as plain text, one line per material, to paste into a
 * message to a store or a contractor.
 */
import type { Messages } from "./i18n";
import type { Item } from "./knowledge";
import type { PurchaseLine } from "./quantities";

export const FEET_PER_METRE = 3.28084;

/** How a material's amount reads: metres and square metres turn into feet when asked;
 * kilograms, litres and pieces stay as they are sold. */
export function unitShown(
  t: Messages,
  unit: PurchaseLine["quantity"]["unit"],
  feet: boolean,
): { factor: number; label: string } {
  if (feet && unit === "m2") return { factor: FEET_PER_METRE ** 2, label: `${t.feetShort}²` };
  if (feet && unit === "m") return { factor: FEET_PER_METRE, label: t.feetShort };
  return { factor: 1, label: t.units[unit] };
}

export function purchaseText(
  lines: readonly PurchaseLine[],
  t: Messages,
  d: (text: string) => string,
  language: string,
  feet = false,
): string {
  const fmt = (n: number) => n.toLocaleString(language, { maximumFractionDigits: 2 });
  return lines
    .map((line) => {
      const { factor, label } = unitShown(t, line.quantity.unit, feet);
      const pack = line.quantity.package;
      const packages =
        pack && line.need.packages !== undefined
          ? ` (${t.packages(line.need.packages, t.packageKind[pack.kind], `${fmt(pack.size * factor)} ${label}`)})`
          : "";
      const estimate = line.quantity.basis === "estimate" ? `, ${t.basis.estimate}` : "";
      return `- ${d(line.name)}: ${fmt(line.need.total * factor)} ${label}${packages}${estimate}`;
    })
    .join("\n");
}

/** Counted items as plain text: "- Shower valve: 1 pcs", "- PEX pipe: 12 m". */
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
