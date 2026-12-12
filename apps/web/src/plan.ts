/**
 * The whole house's list: what the person sized or counted in each part of the
 * house, read back from what the "What are we renovating?" panel saved.
 */
import type { Messages } from "./i18n";
import {
  type Area,
  type AreaFact,
  type FactKind,
  type HouseAge,
  type Item,
  type Knowledge,
  KNOWLEDGE,
  appliesToHouse,
  areaMaterials,
  stillHolds,
  today,
  fittingBuildups,
  fittingItems,
} from "./knowledge";
import { itemsText, purchaseText } from "./purchaseText";
import { EDGES, type Measure, type PurchaseLine, mergePurchases, purchaseList } from "./quantities";
import { isAmounts, isAnswer, isMeasures, readSaved } from "./saved";

/** Where the panel keeps one part of the house's answer, sizes and counts. */
export const savedKey = (area: string, what: "answer" | "measures" | "counts") =>
  `buildwise:area:${area}:${what}`;

/** Where the whole house's list keeps what was already bought. */
export const BOUGHT_KEY = "buildwise:bought";

/** The name a bought material or item is kept under; the same in every part of the house. */
export { itemKey, lineKey } from "./purchaseText";

export interface AreaPlan {
  area: Area;
  /** materials of the sized build-ups that fit the answer, merged */
  lines: PurchaseLine[];
  /** counted items that fit the answer */
  counted: (readonly [Item, number])[];
}

const measured = (measure: Measure | undefined): measure is Measure =>
  measure !== undefined &&
  (measure.area > 0 || measure.perimeter > 0 || EDGES.some((edge) => (measure[edge] ?? 0) > 0));

/** What one part of the house needs, from its answer, sizes and counts. */
export function areaPlan(
  area: Area,
  answered: number | null,
  measures: Readonly<Record<string, Measure>>,
  counts: Readonly<Record<string, number>>,
  knowledge: Knowledge = KNOWLEDGE,
): AreaPlan {
  const materials = areaMaterials(area, knowledge);
  const answer = answered === null ? undefined : area.materials?.choice?.answers[answered];
  const lines = mergePurchases(
    fittingBuildups(materials.buildups, answer).flatMap((buildup) => {
      const measure = measures[buildup.id];
      return measured(measure) ? [purchaseList(buildup, measure)] : [];
    }),
  );
  const counted = fittingItems(materials.items, answer).flatMap((item) => {
    const amount = counts[item.id] ?? 0;
    return amount > 0 ? [[item, amount] as const] : [];
  });
  return { area, lines, counted };
}

/** Every part of the house with something sized or counted, in the data's order. */
export function housePlan(knowledge: Knowledge = KNOWLEDGE): AreaPlan[] {
  return knowledge.areas
    .map((area) =>
      areaPlan(
        area,
        readSaved(savedKey(area.id, "answer"), null, isAnswer),
        readSaved(savedKey(area.id, "measures"), {}, isMeasures),
        readSaved(savedKey(area.id, "counts"), {}, isAmounts),
        knowledge,
      ),
    )
    .filter((plan) => plan.lines.length > 0 || plan.counted.length > 0);
}

/** Forget what was entered in every part of the house. */
export function clearHouse(knowledge: Knowledge = KNOWLEDGE): void {
  for (const area of knowledge.areas) {
    for (const what of ["answer", "measures", "counts"] as const) {
      localStorage.removeItem(savedKey(area.id, what));
    }
  }
  localStorage.removeItem(BOUGHT_KEY);
}

/** Everything the house needs, with the same material or item added up across its parts. */
export function houseTotal(plans: readonly AreaPlan[]): Omit<AreaPlan, "area"> {
  const counted = new Map<string, readonly [Item, number]>();
  for (const [item, amount] of plans.flatMap((plan) => plan.counted)) {
    const before = counted.get(item.id)?.[1] ?? 0;
    counted.set(item.id, [item, before + amount] as const);
  }
  return {
    lines: mergePurchases(plans.map((plan) => plan.lines)),
    counted: [...counted.values()],
  };
}

/** A fact to settle before the work, with the parts of the house in the list it concerns. */
export interface HouseFact {
  fact: AreaFact;
  areas: Area[];
}

/** What the whole house's list reminds a person to settle before buying: permits,
 * hazards to deal with first, and grants. */
export const HOUSE_BEFORE: readonly FactKind[] = ["permit", "hazard", "grant"];

/**
 * The facts of the given kinds for the parts of the house in the list, in the
 * data's order; a fact several parts share shows once, naming each part.
 */
export function houseFacts(
  plans: readonly AreaPlan[],
  kinds: readonly FactKind[],
  built: HouseAge = "unknown",
  on: string = today(),
): HouseFact[] {
  const byText = new Map<string, HouseFact>();
  for (const { area } of plans) {
    for (const fact of area.facts) {
      if (!kinds.includes(fact.kind) || !appliesToHouse(fact, built) || !stillHolds(fact, on))
        continue;
      const seen = byText.get(fact.text);
      if (seen) seen.areas.push(area);
      else byText.set(fact.text, { fact, areas: [area] });
    }
  }
  return [...byText.values()];
}

/** The whole house's list as text, one block per part of the house, then the permits, hazards and grants given. */
export function houseText(
  plans: readonly AreaPlan[],
  t: Messages,
  d: (text: string) => string,
  language: string,
  feet = false,
  facts: readonly HouseFact[] = [],
  bought: ReadonlySet<string> = new Set(),
): string {
  const given = new Set(facts.map(({ fact }) => fact.kind));
  const kinds = [...HOUSE_BEFORE.filter((kind) => given.has(kind)), ...given].filter(
    (kind, at, all) => all.indexOf(kind) === at,
  );
  const before = facts.length
    ? [
        [
          `${t.houseBeforeTitle}:`,
          ...kinds.flatMap((kind) => [
            `${t.factKinds[kind]}:`,
            ...facts
              .filter(({ fact }) => fact.kind === kind)
              .map(
                ({ fact, areas }) =>
                  `- ${areas.map((area) => d(area.name)).join(", ")}: ${d(fact.text)}`,
              ),
          ]),
        ].join("\n"),
      ]
    : [];
  const block = (title: string, plan: Omit<AreaPlan, "area">) =>
    [
      `${title}:`,
      ...(plan.lines.length ? [purchaseText(plan.lines, t, d, language, feet, bought)] : []),
      ...(plan.counted.length ? [itemsText(plan.counted, t, d, language, feet, bought)] : []),
    ].join("\n");
  return [
    ...plans.map((plan) => block(d(plan.area.name), plan)),
    ...(plans.length > 1 ? [block(t.houseTotalTitle, houseTotal(plans))] : []),
    ...before,
  ].join("\n\n");
}
