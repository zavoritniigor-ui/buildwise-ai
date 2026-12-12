/**
 * When the house was built, asked once in the start menu and shared by every
 * part of the app that shows or uses it: the layers inside a wall, floor or
 * roof, and the hazards of older houses.
 */
import { useCallback, useEffect, useState } from "react";
import { HOUSE_AGE_KEY, type HouseAge, isHouseAge } from "./knowledge";
import { readSaved } from "./saved";

/** Sent when the answer changes, so every open view shows the same year. */
const CHANGED = "buildwise:house-age-changed";

const isAnswer = (value: unknown): value is HouseAge | null => value === null || isHouseAge(value);

/** The saved answer, or null when the start menu has not asked yet. */
export const readHouseAge = (): HouseAge | null => readSaved(HOUSE_AGE_KEY, null, isAnswer);

export function useHouseAge(): readonly [HouseAge | null, (age: HouseAge) => void] {
  const [age, setAge] = useState<HouseAge | null>(readHouseAge);
  useEffect(() => {
    const sync = () => setAge(readHouseAge());
    window.addEventListener(CHANGED, sync);
    return () => window.removeEventListener(CHANGED, sync);
  }, []);
  const choose = useCallback((next: HouseAge) => {
    try {
      localStorage.setItem(HOUSE_AGE_KEY, JSON.stringify(next));
    } catch {
      // Not saving is fine: the page still works for this visit.
    }
    setAge(next);
    window.dispatchEvent(new Event(CHANGED));
  }, []);
  return [age, choose] as const;
}
