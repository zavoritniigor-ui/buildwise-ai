import { expect, test } from "vitest";
import { inventory } from "./inventory";
import { CIRCUITS, SERVICE_RUNS, servicesAmounts } from "./services";
import { ROOMS, type RoomId } from "./house/model";
import fixtures from "./house/fixtures.json";
import { HEATINGS, type Heating, fitsHeating } from "./heating";

const amounts = (rooms: readonly RoomId[], heating: Heating = "central") =>
  Object.fromEntries(inventory(rooms, {}, false, heating).map((l) => [l.item.id, l.amount]));
const ALL = ROOMS.map((r) => r.id);
const PLACEMENTS = fixtures.placements as { room: string; piece: string; heating?: Heating[] }[];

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
  expect(trunks.length).toBe(5);
  for (const trunk of trunks) {
    const [, height = 0] = trunk.section ?? [];
    for (const [, y] of trunk.points) expect(y + height / 2).toBeCloseTo(-0.315, 3);
  }
  const branches = SERVICE_RUNS.filter(
    (r) =>
      fitsHeating(r.heating, "central") &&
      (r.system === "supply" || r.system === "return") &&
      !r.section &&
      r.item === "sheet_metal_duct",
  );
  const house = Object.fromEntries(servicesAmounts(ROOMS.map((r) => r.id)));
  expect(house.duct_takeoff).toBeGreaterThanOrEqual(branches.length);
  expect(house.trunk_duct).toBeGreaterThan(12);
});

test("the heating switch keeps every circuit with the devices it feeds", () => {
  for (const heating of HEATINGS)
    for (const circuit of CIRCUITS) {
      if (!fitsHeating(circuit.heating, heating)) continue;
      for (const index of circuit.devices ?? [])
        expect(fitsHeating(PLACEMENTS[index]?.heating, heating), `${circuit.id} ${heating}`).toBe(
          true,
        );
    }
});

test("with baseboards, each room has its heater and thermostat, and no furnace", () => {
  const house = amounts(ALL, "baseboards");
  expect(house.baseboard_heater).toBe(7);
  expect(house.thermostat).toBe(5);
  expect(house.electric_furnace).toBeUndefined();
  expect(house.trunk_duct).toBeUndefined();
  expect(house.central_thermostat).toBeUndefined();
  expect(house.thermostat_wire).toBeUndefined();
  // the heat pump feeds its wall head in the living room
  expect(house.cold_climate_heat_pump).toBe(1);
  expect(house.heat_pump_indoor_unit).toBe(1);
  expect(house.heat_pump_coil).toBeUndefined();
  expect(house.refrigerant_line_set).toBeGreaterThan(4);
  // the HRV keeps its own ducts and grilles
  expect(house.supply_register).toBe(2);
  expect(house.return_grille).toBe(1);
  for (const room of ["living", "kitchen", "bedroom", "bathroom", "family"] as const)
    expect(amounts([room], "baseboards").baseboard_heater, room).toBeGreaterThanOrEqual(1);
});

test("the baseboards' own circuits count only when baseboards are there", () => {
  const central = servicesAmounts(["living"], "central");
  const baseboards = servicesAmounts(["living"], "baseboards");
  expect(central.get("circuit_breaker")).toBeUndefined();
  expect(baseboards.get("circuit_breaker")).toBe(1);
  expect(servicesAmounts(["utility"], "baseboards").get("nmd90_cable_6_2")).toBeUndefined();
});

test("furnace and baseboards together: the ducts and the room heaters, no wall head", () => {
  const house = amounts(ALL, "both");
  expect(house.electric_furnace).toBe(1);
  expect(house.baseboard_heater).toBe(7);
  expect(house.thermostat).toBe(5);
  expect(house.central_thermostat).toBe(1);
  expect(house.heat_pump_indoor_unit).toBeUndefined();
  expect(house.heat_pump_coil).toBe(1);
  expect(house.trunk_duct).toBe(amounts(ALL).trunk_duct);
});

test("the supply trunk reduces after the living room branch, and the coil drain has a trap", () => {
  const run = (id: string) => SERVICE_RUNS.find((r) => r.id === id);
  // 16 x 8 in from the plenum, 12 x 8 in for the last four branches, still hung from the joists
  expect(run("supply_trunk_family")?.section).toEqual([0.4, 0.2]);
  expect(run("supply_trunk_family_end")?.section).toEqual([0.3, 0.2]);
  expect(run("supply_trunk_family")?.points.at(-1)).toEqual(
    run("supply_trunk_family_end")?.points[0],
  );
  // the drain goes down, along and back up before it falls to the pump: a trap stays full of water
  const ys = (run("coil_condensate")?.points ?? []).map(([, y]) => y);
  const low = Math.min(...ys.slice(0, -1));
  expect(ys.slice(ys.indexOf(low)).some((y) => y > low)).toBe(true);
});
