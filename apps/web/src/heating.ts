/**
 * How the house is heated, switched in the top bar (useHeating.ts) and used
 * by every part of the app that shows or counts it: the 3D model and the
 * materials lists.
 *
 * - central: an electric furnace in the basement with the outdoor heat pump's
 *   coil on it, ducts to every room, one thermostat (the bathroom keeps its
 *   baseboard);
 * - baseboards: an electric baseboard and thermostat in each room, the heat
 *   pump's wall head in the living room, and the HRV on its own ducts;
 * - both: the furnace and its ducts, with the baseboards kept as extra heat
 *   and room by room control.
 *
 * The data (fixtures.json, services.json) tags what belongs to some choices
 * only with a heating list; anything without one is always there.
 */
export type Heating = "central" | "baseboards" | "both";

export const HEATINGS: readonly Heating[] = ["central", "baseboards", "both"];

/** The model as drawn by default: the furnace in the basement. */
export const DEFAULT_HEATING: Heating = "central";

export const HEATING_KEY = "buildwise:heating";

export const isHeating = (value: unknown): value is Heating =>
  value === "central" || value === "baseboards" || value === "both";

/** Whether something tagged for these heating choices is there with this one. */
export const fitsHeating = (tags: readonly string[] | undefined, heating: Heating): boolean =>
  tags === undefined || tags.includes(heating);
