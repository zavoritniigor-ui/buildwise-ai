import { expect, test } from "vitest";
import { CIRCUITS, POWERED, SERVICE_RUNS, deviceAnchor, servicesAmounts } from "./services";

const passesThrough = (points: readonly (readonly number[])[], at: readonly number[]) =>
  points.some((p) => p.every((v, i) => Math.abs(v - (at[i] ?? 0)) < 0.002));

test("every wired device is on exactly one circuit, and its cable reaches it", () => {
  for (const index of POWERED) {
    const on = CIRCUITS.filter((c) => c.devices?.includes(index));
    expect(on.map((c) => c.id)).toHaveLength(1);
    expect(passesThrough(on[0]?.points ?? [], deviceAnchor(index))).toBe(true);
  }
});

test("every circuit starts at the panel and has a breaker", () => {
  const panel = CIRCUITS[0]?.points[0];
  for (const circuit of CIRCUITS) {
    expect(circuit.points[0]?.[0]).toBe(panel?.[0]);
    expect(circuit.points[0]?.[2]).toBe(panel?.[2]);
    expect(circuit.breaker?.amps).toBeGreaterThan(0);
  }
});

test("runs bend at right angles only", () => {
  for (const run of SERVICE_RUNS) {
    run.points.slice(1).forEach((b, i) => {
      const a = run.points[i] ?? b;
      const moved = [0, 1, 2].filter((k) => Math.abs((b[k] ?? 0) - (a[k] ?? 0)) > 0.0005);
      expect(moved.length).toBeLessThanOrEqual(1);
    });
  }
});

test("the kitchen counts its cable, breakers and boxes", () => {
  const a = Object.fromEntries(servicesAmounts(["kitchen"]));
  // two 20 A counter circuits, a 15 A AFCI one and the heaters' two-pole breaker
  expect(a.circuit_breaker).toBe(3);
  expect(a.afci_breaker).toBe(1);
  expect(a.nmd90_cable_12_2).toBeCloseTo(27.82, 2);
  // six counter and wall receptacles, the light, its switch and the thermostat
  expect(a.electrical_box).toBe(9);
});

test("the utility room carries the HRV's ducts and the water heater's circuit", () => {
  const a = Object.fromEntries(servicesAmounts(["utility"]));
  expect(a.nmd90_cable_10_2).toBeCloseTo(9.36, 2);
  expect(a.insulated_flex_duct_6).toBeCloseTo(3.88, 2);
  expect(a.sheet_metal_duct).toBeCloseTo(16.12, 2);
  expect(a.exhaust_wall_cap_6).toBe(2);
});
