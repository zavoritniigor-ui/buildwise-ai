import plumbing from "../house/plumbing.json";
import { useI18n } from "../i18n";
import { SERVICE_SYSTEMS } from "../services";

type System = keyof ReturnType<typeof useI18n>["t"]["systems"];

/** The colours of the pipe view: water, drains and vents, then the wiring,
 * the thermostat's cable, the heating and HRV air and the heat pump's lines. */
const COLOURS: readonly [System, string][] = [
  ["cold", plumbing.systems.cold.color],
  ["hot", plumbing.systems.hot.color],
  ["drain", plumbing.systems.drain.color],
  ["vent", plumbing.systems.vent.color],
  ["pumped", plumbing.systems.pumped.color],
  ["power", SERVICE_SYSTEMS.power.color],
  ["control", SERVICE_SYSTEMS.control.color],
  ["fresh", SERVICE_SYSTEMS.fresh.color],
  ["exhaust", SERVICE_SYSTEMS.exhaust.color],
  ["supply", SERVICE_SYSTEMS.supply.color],
  ["return", SERVICE_SYSTEMS.return.color],
  ["refrigerant", SERVICE_SYSTEMS.refrigerant.color],
  ["condensate", SERVICE_SYSTEMS.condensate.color],
];

export function SystemsLegend({ only = null }: { only?: readonly string[] | null }) {
  const { t } = useI18n();
  const shown = only === null ? COLOURS : COLOURS.filter(([system]) => only.includes(system));
  return (
    <section className="systems-legend" aria-label={t.legendTitle}>
      <ul>
        {shown.map(([system, colour]) => (
          <li key={system}>
            <span className="swatch" style={{ background: colour }} aria-hidden="true" />
            {t.systems[system]}
          </li>
        ))}
      </ul>
    </section>
  );
}
