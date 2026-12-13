import { expect, test } from "vitest";
import plumbing from "./house/plumbing.json";
import services from "./house/services.json";
import { KNOWLEDGE } from "./knowledge";
import {
  MATERIAL_SYSTEMS,
  groupBySystem,
  itemSystem,
  pipeSystemOf,
  systemStyle,
} from "./materialSystems";

const item = (id: string) => {
  const found = KNOWLEDGE.items.find((i) => i.id === id);
  if (!found) throw new Error(`no item ${id}`);
  return found;
};

test("every material belongs to one system of the house", () => {
  const ids = new Set(MATERIAL_SYSTEMS.map((s) => s.id));
  for (const i of KNOWLEDGE.items) expect(ids.has(itemSystem(i))).toBe(true);
});

test("pipes and their parts take the system of their run", () => {
  expect(itemSystem(item("pex_pipe_1_2"))).toBe("water");
  expect(itemSystem(item("abs_pipe_3"))).toBe("drain");
  expect(itemSystem(item("abs_pipe_hanger"))).toBe("drain");
  expect(itemSystem(item("p_trap"))).toBe("drain");
  expect(itemSystem(item("nmd90_cable"))).toBe("power");
  expect(itemSystem(item("refrigerant_line_set"))).toBe("heat");
  expect(itemSystem(item("sump_pump"))).toBe("drain");
  expect(itemSystem(item("framing_stud"))).toBe("structure");
});

test("the list's colours are the 3D pipe view's colours for the same system", () => {
  expect(systemStyle("water").color).toBe(plumbing.systems.cold.color);
  expect(systemStyle("drain").color).toBe(plumbing.systems.drain.color);
  expect(systemStyle("power").color).toBe(services.systems.power.color);
  expect(systemStyle("heat").color).toBe(services.systems.refrigerant.color);
  expect(systemStyle("structure").framing).toBe(true);
});

test("a list is grouped by system in a fixed order, keeping its own order inside", () => {
  const groups = groupBySystem([item("drywall_screw"), item("abs_pipe_2"), item("pex_tee")]);
  expect(groups.map((g) => g.system.id)).toEqual(["water", "drain", "finish"]);
});

test("a pipe in the 3D model is known by its run's system", () => {
  expect(pipeSystemOf("fixture__bathroom__plumbing_cold_main__pex_pipe_3_4")).toBe("cold");
  expect(pipeSystemOf("fixture__bathroom__plumbing_stack__abs_pipe_3")).toBe("drain");
  expect(pipeSystemOf("fixture__bathroom__ventilation_fan__insulated_flex_duct_4")).toBe("exhaust");
  expect(pipeSystemOf("fixture__kitchen__base_cabinet")).toBeNull();
  const run = services.runs[0];
  if (run)
    expect(pipeSystemOf(`fixture__${run.room}__services_${run.id}__${run.item}`)).toBe(run.system);
});
