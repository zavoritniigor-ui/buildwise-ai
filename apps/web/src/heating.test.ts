import { expect, test } from "vitest";
import { inventory } from "./inventory";
import { CIRCUITS, SERVICE_RUNS, servicesAmounts } from "./services";
import { ROOMS } from "./house/model";
import fixtures from "./house/fixtures.json";

const amounts = (rooms: Parameters<typeof inventory>[0]) =>
  Object.fromEntries(inventory(rooms).map((l) => [l.item.id, l.amount]));

test("the furnace with its heat pump coil stands in the basement, on its own circuit", () => {
  const furnace = fixtures.placements.filter((p) => p.piece === "furnace");
  expect(furnace.map((p) => p.room)).toEqual(["utility"]);
  const circuit = CIRCUITS.find((c) => c.id === "furnace");
  expect(circuit?.breaker).toEqual({ item: "circuit_breaker", amps: 60, poles: 2 });
  expect(circuit?.item).toBe("nmd90_cable_6_2");
  const utility = amounts(["utility"]);
  expect(utility.electric_furnace).toBe(1);
  expect(utility.heat_pump_coil).toBe(1);
  // the supply plenum on top and the return drop beside it
  expect(utility.furnace_plenum).toBe(2);
  expect(utility.furnace_filter).toBe(1);
  // the line set now ends at the coil, not at a wall unit
  const lines = SERVICE_RUNS.find((r) => r.id === "heat_pump_lines");
  expect(lines?.points.at(-1)?.[1]).toBeLessThan(-0.315);
});

test("the outdoor heat pump is hooked to the coil: lines, disconnect, condensate", () => {
  const house = amounts(ROOMS.map((r) => r.id));
  expect(house.cold_climate_heat_pump).toBe(1);
  expect(house.ac_disconnect).toBeGreaterThanOrEqual(1);
  expect(house.refrigerant_line_set).toBeGreaterThan(4);
  expect(house.condensate_pump).toBe(1);
  expect(house.condensate_tube).toBeGreaterThan(3);
});

test("the room heaters give way to the furnace, except the bathroom's", () => {
  const house = amounts(ROOMS.map((r) => r.id));
  expect(house.baseboard_heater).toBe(1);
  expect(house.thermostat).toBe(1);
  expect(house.central_thermostat).toBe(1);
  expect(house.heat_pump_indoor_unit).toBeUndefined();
  expect(servicesAmounts(["hallway"]).get("thermostat_wire")).toBeGreaterThan(5);
});

test("each finished room on the outside gets warm air (NBC 9.33.6.11)", () => {
  for (const room of ["living", "kitchen", "bedroom", "bathroom", "hallway", "family"] as const)
    expect(amounts([room]).supply_register, room).toBeGreaterThanOrEqual(1);
  // the unfinished utility room still gets one per 40 m2
  expect(amounts(["utility"]).supply_register).toBe(1);
});

test("every floor has a return to the furnace (NBC 9.33.6.12)", () => {
  const ground = amounts(["living", "kitchen", "bedroom", "bathroom", "hallway"]);
  expect(ground.return_grille).toBeGreaterThanOrEqual(1);
  expect(amounts(["family", "utility"]).return_grille).toBeGreaterThanOrEqual(1);
  // never from the kitchen or the bathroom
  expect(amounts(["kitchen", "bathroom"]).return_grille).toBeUndefined();
});

test("trunks hang under the joists and every branch has a take-off", () => {
  const trunks = SERVICE_RUNS.filter((r) => r.section);
  expect(trunks.length).toBe(4);
  for (const trunk of trunks) {
    const [, height = 0] = trunk.section ?? [];
    for (const [, y] of trunk.points) expect(y + height / 2).toBeCloseTo(-0.315, 3);
  }
  const branches = SERVICE_RUNS.filter(
    (r) =>
      (r.system === "supply" || r.system === "return") &&
      !r.section &&
      r.item === "sheet_metal_duct",
  );
  const house = Object.fromEntries(servicesAmounts(ROOMS.map((r) => r.id)));
  expect(house.duct_takeoff).toBeGreaterThanOrEqual(branches.length);
  expect(house.trunk_duct).toBeGreaterThan(12);
});
