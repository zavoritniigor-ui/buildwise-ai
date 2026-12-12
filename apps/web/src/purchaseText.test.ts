import { expect, test } from "vitest";
import { MESSAGES, translateData } from "./i18n";
import { KNOWLEDGE } from "./knowledge";
import { purchaseList } from "./quantities";
import { purchaseText } from "./purchaseText";

const deck = () => {
  const buildup = KNOWLEDGE.buildups.find((b) => b.id === "wood-deck");
  if (!buildup) throw new Error("no deck build-up");
  return purchaseList(buildup, { area: 20, perimeter: 0 });
};

test("the shopping list copies as one line per material", () => {
  expect(purchaseText(deck(), MESSAGES.en, (s) => s, "en")).toBe(
    [
      "- Pressure-treated joists, 400 mm apart, in joist hangers: 55 m, estimate",
      "- Deck boards, screwed to every joist with a small gap between boards: 22 m²",
    ].join("\n"),
  );
});

test("the copied list is in the person's language", () => {
  const text = purchaseText(deck(), MESSAGES.uk, (s) => translateData(s, "uk"), "uk");
  expect(text).toContain("Терасна дошка");
  expect(text).toContain("оцінка");
});
