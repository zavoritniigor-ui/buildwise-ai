import { expect, test } from "vitest";
import { MESSAGES, translateData } from "./i18n";
import { KNOWLEDGE, findItem } from "./knowledge";
import { purchaseList } from "./quantities";
import { itemsText, purchaseText } from "./purchaseText";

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
      "- Deck screws, two at every joist: 700 pcs, estimate",
    ].join("\n"),
  );
});

test("the shopping list copies in feet when the person works in feet", () => {
  expect(purchaseText(deck(), MESSAGES.en, (s) => s, "en", true)).toBe(
    [
      "- Pressure-treated joists, 400 mm apart, in joist hangers: 180.45 ft, estimate",
      "- Deck boards, screwed to every joist with a small gap between boards: 236.81 ft²",
      "- Deck screws, two at every joist: 700 pcs, estimate",
    ].join("\n"),
  );
});

test("the copied list is in the person's language", () => {
  const text = purchaseText(deck(), MESSAGES.uk, (s) => translateData(s, "uk"), "uk");
  expect(text).toContain("Терасна дошка");
  expect(text).toContain("оцінка");
});

test("counted items copy with their pieces or metres", () => {
  const item = (id: string) => {
    const found = findItem(id);
    if (!found) throw new Error(`no item ${id}`);
    return found;
  };
  const counted = [[item("shutoff_valve"), 2] as const, [item("pex_pipe_3_4"), 12.5] as const];
  expect(itemsText(counted, MESSAGES.en, (s) => s, "en")).toBe(
    "- Shut-off valve: 2 pcs\n- PEX pipe, 3/4 in: 12.5 m",
  );
  expect(itemsText(counted, MESSAGES.en, (s) => s, "en", true)).toBe(
    "- Shut-off valve: 2 pcs\n- PEX pipe, 3/4 in: 41.01 ft",
  );
});
