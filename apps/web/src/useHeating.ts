/**
 * The heating switch in the top bar (heating.ts), kept on the device and
 * shared by every open view.
 */
import { useCallback, useEffect, useState } from "react";
import { DEFAULT_HEATING, HEATING_KEY, type Heating, isHeating } from "./heating";
import { readSaved } from "./saved";

/** Sent when the choice changes, so every open view shows the same heating. */
const CHANGED = "buildwise:heating-changed";

export const readHeating = (): Heating => readSaved(HEATING_KEY, DEFAULT_HEATING, isHeating);

export function useHeating(): readonly [Heating, (heating: Heating) => void] {
  const [heating, setHeating] = useState<Heating>(readHeating);
  useEffect(() => {
    const sync = () => setHeating(readHeating());
    window.addEventListener(CHANGED, sync);
    return () => window.removeEventListener(CHANGED, sync);
  }, []);
  const choose = useCallback((next: Heating) => {
    try {
      localStorage.setItem(HEATING_KEY, JSON.stringify(next));
    } catch {
      // Not saving is fine: the page still works for this visit.
    }
    setHeating(next);
    window.dispatchEvent(new Event(CHANGED));
  }, []);
  return [heating, choose] as const;
}
