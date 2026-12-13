import { expect, test } from "vitest";
import { areas, electrical, plumbing, surfaceMaterials } from "./calculator";

const dry = { length: 4, width: 3, height: 2.4, doors: 1, windows: 1 };
const bath = { length: 3, width: 2.5, height: 2.4, doors: 1, windows: 1 };

test("areas come from the room size less a door and a window", () => {
  // walls: 14 m x 2.4 m less 0.76 x 2.03 and 1.2 x 1.2
  expect(areas(dry)).toEqual({
    floor: 12,
    ceiling: 12,
    walls: 30.62,
    perimeter: 14,
    baseboard: 13.24,
  });
  expect(areas(bath).walls).toBe(23.42);
});

const line = (lines: ReturnType<typeof surfaceMaterials>, search: string) =>
  lines.find((l) => l.quantity.search === search);

test("a dry room's walls and ceiling in sheets, pails, rolls and cans", () => {
  const lines = surfaceMaterials("dry", dry);
  // 30.62 m² of walls and 12 m² of ceiling, + 10 % → 46.89 m², 16 sheets of 2.97 m²
  const board = line(lines, "Sheetrock drywall 1/2 4x8");
  expect(board?.need.total).toBe(46.89);
  expect(board?.need.packages).toBe(16);
  // 0.21 L/m² x 42.62 m² = 8.95 L → 3 cans of 3.79 L
  const paint = line(lines, "Benjamin Moore Regal Select");
  expect(paint?.need.total).toBe(9);
  expect(paint?.need.packages).toBe(3);
  // 0.36 L/m² → 15.4 L, one 17 L pail; tape 1.13 m/m² → 48.2 m, one 76.2 m roll
  expect(line(lines, "Sheetrock all purpose lite joint compound")?.need.packages).toBe(1);
  expect(line(lines, "drywall joint tape")?.need.total).toBe(48.2);
  // screws: 10 per m² of wall and 12 per m² of ceiling
  expect(line(lines, "drywall screws 1 1/4")?.need.total).toBe(451);
});

test("choosing a technology changes the list", () => {
  const kerdi = surfaceMaterials("bathroom", bath);
  const durock = surfaceMaterials("bathroom", bath, { walls: "tiled-wall-cement-board" });
  expect(line(kerdi, "Schluter KERDI-BOARD")).toBeDefined();
  expect(line(durock, "Schluter KERDI-BOARD")).toBeUndefined();
  expect(line(durock, "RedGard waterproofing membrane")?.need.packages).toBeGreaterThan(0);
});

test("electrical estimate for a dry room", () => {
  const e = Object.fromEntries(electrical("dry", dry).map((r) => [r.item, r.amount]));
  // 14 m of wall → 4 receptacles; 1 switch, 1 light; 6 boxes
  expect(e).toEqual({
    duplex_receptacle: 4,
    light_switch: 1,
    ceiling_light: 1,
    electrical_box: 6,
    // loop 14 m + 6 drops of 2.4 m + 5 m home run = 33.4 → 34 m
    nmd90_cable: 34,
  });
});

test("bathroom plumbing scales pipe with the perimeter, keeps the fittings", () => {
  const same = Object.fromEntries(plumbing("bathroom", bath).map((r) => [r.item, r.amount]));
  expect(same.closet_flange).toBe(1);
  expect(same.abs_pipe_3).toBeCloseTo(4.22, 2);
  const big = Object.fromEntries(
    plumbing("bathroom", { ...bath, length: 6 }).map((r) => [r.item, r.amount]),
  );
  // perimeter 17 instead of 11
  expect(big.abs_pipe_3).toBeCloseTo((4.2152 * 17) / 11, 1);
  expect(big.closet_flange).toBe(1);
  expect(plumbing("dry", dry)).toEqual([]);
});

test("picking another product swaps its rate and its sale unit", () => {
  const painted = { walls: "painted-moisture-wall" } as const;
  const aura = surfaceMaterials("bathroom", bath, painted);
  const sico = surfaceMaterials("bathroom", bath, painted, {
    "bathroom-paint": "sico-evolution-867",
  });
  // walls 23.42 m² + ceiling 7.5 m²
  expect(line(aura, "Benjamin Moore Aura Bath and Spa")?.need.packages).toBe(2);
  expect(line(sico, "Benjamin Moore Aura Bath and Spa")).toBeUndefined();
  // 0.17 L/m² x 30.92 m² = 5.26 L, two cans of 3.78 L
  const evolution = line(sico, "Sico Evolution semi gloss");
  expect(evolution?.name).toBe("Sico Evolution Semi-Gloss (867)");
  expect(evolution?.need.total).toBe(5.3);
  expect(evolution?.need.packages).toBe(2);
});

test("a liquid membrane can be any of three products", () => {
  const wall = { walls: "tiled-wall-cement-board" } as const;
  const hydroBan = surfaceMaterials("bathroom", bath, wall, {
    "liquid-waterproofing": "laticrete-hydro-ban",
  });
  // 0.83 L/m² + 10 % on 23.42 m² of wall = 21.4 L, six 3.8 L pails
  const membrane = line(hydroBan, "Laticrete Hydro Ban");
  expect(membrane?.need.total).toBe(21.4);
  expect(membrane?.need.packages).toBe(6);
});

test("tile mortar can be any of three products, each by its own bag coverage", () => {
  const wall = { walls: "tiled-wall-cement-board" } as const;
  const versabond = surfaceMaterials("bathroom", bath, wall);
  // 2.88 kg/m² x 23.42 m² = 67.5 kg, three 22.68 kg bags
  expect(line(versabond, "VersaBond thinset mortar")?.need.packages).toBe(3);
  const gold = surfaceMaterials("bathroom", bath, wall, { "tile-mortar": "laticrete-253-gold" });
  // 3.07 kg/m² x 23.42 m² = 71.9 kg, four 22.7 kg bags
  expect(line(gold, "Laticrete 253 Gold")?.need.total).toBe(71.9);
  expect(line(gold, "Laticrete 253 Gold")?.need.packages).toBe(4);
});

test("grout and MAPEI products follow their own data sheets", () => {
  const wall = { walls: "tiled-wall-cement-board" } as const;
  // 30.92 m² of 12 x 12 in tile, 1/8 in joints: 0.36 or 0.23 kg/m², rounded up
  const polyblend = surfaceMaterials("bathroom", bath, wall);
  expect(line(polyblend, "Polyblend Plus sanded grout")?.need.total).toBe(11.2);
  const unsanded = surfaceMaterials("bathroom", bath, wall, { "tile-grout": "mapei-keracolor-u" });
  expect(line(unsanded, "Mapei Keracolor U unsanded grout")?.need.total).toBe(7.2);
  expect(line(unsanded, "Polyblend Plus sanded grout")).toBeUndefined();
  const ultraflex = surfaceMaterials("bathroom", bath, wall, {
    "tile-mortar": "mapei-ultraflex-2",
  });
  // 3.26 kg/m² x 23.42 m² = 76.3 kg, four 22.7 kg bags
  expect(line(ultraflex, "Mapei Ultraflex 2")?.need.packages).toBe(4);
  const aqua = surfaceMaterials("bathroom", bath, wall, {
    "liquid-waterproofing": "mapei-aquadefense",
  });
  // 0.68 L/m² + 10 % on 23.42 m² = 17.5 L, two 13.2 L pails
  expect(line(aqua, "Mapei Mapelastic AquaDefense")?.need.packages).toBe(2);
});

test("a MAPEI Mapeguard bathroom counts membrane rolls, sealing tape and Keraflex Super", () => {
  const chosen = { floor: "wet-floor-mapeguard", walls: "tiled-wall-mapeguard" } as const;
  const lines = surfaceMaterials("bathroom", bath, chosen);
  // 7.5 m² floor + 23.42 m² walls of membrane + 10 %, in 5 m² rolls
  expect(line(lines, "Mapei Mapeguard UM")?.need.packages).toBe(2);
  expect(line(lines, "Mapei Mapeguard WP 200")?.need.packages).toBe(6);
  // tape over the floor seams (1 m per m²) and round the walls (11 m) + 10 %
  expect(line(lines, "Mapei Mapeguard WP ST")?.need.total).toBe(20.4);
  // Keraflex Super: 2.15 under both membranes + 1.72 filling the floor membrane
  expect(line(lines, "Mapei Keraflex Super")?.need.total).toBe(79.4);
});

test("a basement's foundation walls and slab", () => {
  const basement = { length: 10, width: 8, height: 2.4, doors: 0, windows: 1 };
  const lines = surfaceMaterials("basement", basement);
  // walls: 36 m x 2.4 m less a 1.2 x 1.2 window = 84.96 m², + 10 % → 32 sheets of 2.97 m²
  const foam = line(lines, "rigid foam insulation board");
  expect(foam?.need.total).toBe(93.46);
  expect(foam?.need.packages).toBe(32);
  // a stud every 400 mm along 36 m of wall, + 10 %
  expect(line(lines, "2x4 stud")?.need.total).toBe(99);
  expect(line(lines, "pressure treated 2x4")?.need.total).toBe(39.6);
  // 80 m² of slab, + 10 % → 30 floating panels of 2.97 m²
  expect(line(lines, "dimpled membrane basement floor")?.need.total).toBe(88);
  expect(line(lines, "tongue and groove plywood subfloor")?.need.packages).toBe(30);
});

test("an L-shaped room loses its corner cut from the floor and ceiling, not the walls", () => {
  const box = { length: 3, width: 2.5, height: 2.4, doors: 1, windows: 0 };
  const l = areas({ ...box, notch: { length: 1, width: 0.9 } });
  // 3 x 2.5 = 7.5 m² less the 1 x 0.9 m cut
  expect(l.floor).toBe(6.6);
  expect(l.ceiling).toBe(6.6);
  // the two inner walls of the L add up to the two outer walls they replace
  expect(l.walls).toBe(areas(box).walls);
  expect(l.perimeter).toBe(11);
  // a cut as large as the room is ignored
  expect(areas({ ...box, notch: { length: 3, width: 1 } }).floor).toBe(7.5);
});
