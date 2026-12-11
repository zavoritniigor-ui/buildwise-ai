/**
 * State the browser keeps between visits, so the sizes and counts typed for a
 * part of the house are still there when the person comes back.
 */
import { useEffect, useState } from "react";

export function useSavedState<T>(
  key: string,
  initial: T,
  valid: (value: unknown) => value is T,
): readonly [T, (next: T | ((previous: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => readSaved(key, initial, valid));
  const blank = JSON.stringify(initial);
  useEffect(() => {
    try {
      const text = JSON.stringify(value);
      if (text === blank) localStorage.removeItem(key);
      else localStorage.setItem(key, text);
    } catch {
      // Not saving is fine: the page still works for this visit.
    }
  }, [key, value, blank]);
  return [value, setValue] as const;
}

export function readSaved<T>(key: string, initial: T, valid: (value: unknown) => value is T): T {
  try {
    const text = localStorage.getItem(key);
    if (text === null) return initial;
    const parsed: unknown = JSON.parse(text);
    return valid(parsed) ? parsed : initial;
  } catch {
    return initial;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isAmount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export const isAmounts = (value: unknown): value is Record<string, number> =>
  isRecord(value) && Object.values(value).every(isAmount);

export const isMeasures = (
  value: unknown,
): value is Record<string, { area: number; perimeter: number }> =>
  isRecord(value) &&
  Object.values(value).every(
    (measure) => isRecord(measure) && isAmount(measure.area) && isAmount(measure.perimeter),
  );

export const isAnswer = (value: unknown): value is number | null =>
  value === null || (typeof value === "number" && Number.isInteger(value) && value >= 0);

/** Ids picked per slot or per "room.surface"; an id the data no longer has falls back to the default. */
export const isTexts = (value: unknown): value is Record<string, string> =>
  isRecord(value) && Object.values(value).every((text) => typeof text === "string");

/** A list of names, such as what was already bought. */
export const isNames = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((name) => typeof name === "string");

/** How the person measures: metres, or feet as many in Quebec do. */
export type Units = "metric" | "imperial";

export const isUnits = (value: unknown): value is Units =>
  value === "metric" || value === "imperial";
