import { expect, test } from "vitest";
import { findRoom, surfaceArea, surfaceMeasure, surfacePerimeter } from "./house/model";
import { KNOWLEDGE, buildupForSurface } from "./knowledge";
import { measuresOf, mergePurchases, need, purchaseList } from "./quantities";

const bathroom = findRoom("bathroom");
const floor = {
  area: surfaceArea(bathroom, "floor"),
  perimeter: surfacePerimeter(bathroom, "floor"),
};

test("the bathroom floor measures 6.42 m² with 11 m of floor/wall joint", () => {
  expect(floor).toEqual({ area: 6.42, perimeter: 11 });
});

test("quantities round up and count whole packages", () => {
  const mortar = {
    per: "area" as const,
    amount: 6.13,
    unit: "kg" as const,
    waste: 0,
    basis: "manufacturer" as const,
    package: { size: 22.68, kind: "bag" as const },
    search: "unmodified thinset mortar",
  };
  // 6.13 kg/m² x 6.42 m² = 39.35 kg -> 39.4 kg -> 2 bags of 22.68 kg
  expect(need(mortar, floor)).toMatchObject({ total: 39.4, packages: 2 });
});

test("the BW-001 bathroom floor shopping list", () => {
  const buildup = buildupForSurface("bathroom", "floor");
  if (!buildup) throw new Error("no build-up");
  const lines = Object.fromEntries(
    purchaseList(buildup, floor).map((l) => [l.quantity.search, l.need]),
  );
  expect(lines).toMatchObject({
    "plywood subfloor 5/8 tongue and groove": { total: 7.07 },
    "modified thinset mortar": { total: 13.7, packages: 1 },
    "Schluter DITRA": { total: 7.07 },
    "Schluter KERDI-BAND": { total: 12.1 },
    "unmodified thinset mortar": { total: 39.4, packages: 2 },
    "porcelain floor tile": { total: 7.07 },
    // 0.36 kg/m² x 6.42 m² (Polyblend Plus, 12 x 12 in tile, 1/8 in joints)
    "Polyblend Plus sanded grout": { total: 2.4, packages: 1 },
  });
});

test("a shower takes exactly one tray and one drain", () => {
  const buildup = buildupForSurface("bathroom", "shower");
  if (!buildup) throw new Error("no build-up");
  const shower = {
    area: surfaceArea(bathroom, "shower"),
    perimeter: surfacePerimeter(bathroom, "shower"),
  };
  const counts = purchaseList(buildup, shower).filter((l) => l.quantity.unit === "pcs");
  expect(counts.map((l) => l.need.total)).toEqual([1, 1]);
});

test("the same product on several surfaces is bought once, packages on the total", () => {
  const bathroom = findRoom("bathroom");
  const measure = (surface: "walls" | "ceiling") => ({
    area: surfaceArea(bathroom, surface),
    perimeter: surfacePerimeter(bathroom, surface),
  });
  const walls = buildupForSurface("bathroom", "walls", "painted-moisture-wall");
  const ceiling = buildupForSurface("bathroom", "ceiling");
  if (!walls || !ceiling) throw new Error("missing build-up");
  const merged = mergePurchases([
    purchaseList(walls, measure("walls")),
    purchaseList(ceiling, measure("ceiling")),
  ]);
  const paint = merged.filter((l) => l.quantity.search === "Benjamin Moore Aura Bath and Spa");
  expect(paint).toHaveLength(1);
  // (26.58 + 7.5) m² x 0.23 L = 7.84 L, that is 2.07 cans of 3.79 L, so 3 cans
  expect(paint[0]?.need.total).toBe(7.9);
  expect(paint[0]?.need.packages).toBe(3);
});

test("a build-up asks only for the measures its quantities use", () => {
  const byId = (id: string) => {
    const buildup = KNOWLEDGE.buildups.find((b) => b.id === id);
    if (!buildup) throw new Error(`no build-up ${id}`);
    return buildup;
  };
  expect(measuresOf(byId("asphalt-roof"))).toEqual({
    area: true,
    perimeter: false,
    eaves: true,
    rakes: true,
    ridge: true,
  });
  expect(measuresOf(byId("basement-wall-foam"))).toEqual({
    area: true,
    perimeter: true,
    eaves: false,
    rakes: false,
    ridge: false,
  });
  const deck = purchaseList(byId("wood-deck"), { area: 20, perimeter: 0 });
  // joists at 2.5 m per m² with 10 % waste, boards at 1 m² per m² with 10 % waste,
  // and 35 deck screws per m²
  expect(deck.map((line) => line.need.total)).toEqual([55, 22, 700]);
});

test("the roof counts its trims, vents and eavestroughs along its edges", () => {
  const facade = findRoom("facade");
  const roof = buildupForSurface("facade", "roof");
  if (!roof) throw new Error("no roof build-up");
  const measure = surfaceMeasure(facade, "roof");
  expect(measure).toEqual({ area: 81.57, perimeter: 32, eaves: 19.2, rakes: 16.99, ridge: 9.6 });
  const lines = purchaseList(roof, measure);
  const line = (search: string) => lines.find((l) => l.quantity.search === search);
  // drip edge on the eaves and on the rakes is one product, counted separately on each edge
  expect(
    lines.filter((l) => l.quantity.search === "roof drip edge").map((l) => l.need.total),
  ).toEqual([20.2, 17.9]);
  // shingles: 81.57 m² + 10 % in 3.1 m² bundles
  expect(line("asphalt shingles")?.need.packages).toBe(29);
  expect(line("hip and ridge cap shingles")?.need.total).toBe(10.1);
  expect(line("aluminum eavestrough")?.need.packages).toBe(7);
  expect(line("ice and water shield membrane")?.need.total).toBe(19.22);
});

test("a roof typed in by its area alone leaves out what goes along its edges", () => {
  const roof = KNOWLEDGE.buildups.find((b) => b.id === "asphalt-roof");
  if (!roof) throw new Error("no roof build-up");
  const searches = purchaseList(roof, { area: 50, perimeter: 0 }).map((l) => l.quantity.search);
  expect(searches).toContain("asphalt shingles");
  expect(searches).not.toContain("roof drip edge");
  const withEaves = purchaseList(roof, { area: 50, perimeter: 0, eaves: 10 });
  expect(withEaves.map((l) => l.quantity.search)).toContain("aluminum eavestrough");
});

test("an exterior wall counts its insulation, vapour barrier and sheathing", () => {
  const facade = findRoom("facade");
  const wall = buildupForSurface("facade", "walls");
  if (!wall) throw new Error("no wall build-up");
  const lines = purchaseList(wall, surfaceMeasure(facade, "walls"));
  const searches = lines.map((l) => l.quantity.search);
  for (const search of [
    "6 mil vapour barrier",
    "mineral wool insulation batts 2x6",
    "OSB sheathing 7/16",
    "siding starter strip",
  ])
    expect(searches).toContain(search);
});

test("a floor counts what fastens its subfloor and finishes its edges", () => {
  const living = findRoom("living");
  const floor = buildupForSurface("living", "floor", "dry-floor-wood");
  if (!floor) throw new Error("no floor build-up");
  const lines = purchaseList(floor, surfaceMeasure(living, "floor"));
  const line = (search: string) => lines.find((l) => l.quantity.search === search);
  // 5.5 x 4.5 m: 24.75 m² of floor, 20 m of wall
  expect(line("subfloor screws")?.need.total).toBe(248);
  // a 6 mm bead on joists 400 mm apart, 9.3 m a tube: 0.27 tubes per m²
  expect(line("LePage PL Premium construction adhesive")?.need.total).toBe(7);
  // 20 m + 10 % in 2.44 m lengths
  expect(line("shoe moulding")?.need.packages).toBe(10);
  expect(line("floor transition strip")?.need.total).toBe(1);
});
