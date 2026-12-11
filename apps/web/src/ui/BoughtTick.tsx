import { useI18n } from "../i18n";

/** Whether one line of the whole house's list was already bought, and how to change it. */
export interface Tick {
  checked: boolean;
  onToggle: () => void;
}

/** A box to tick once a line of the list is bought, at the store or on paper. */
export function BoughtTick({ tick, name }: { tick: Tick; name: string }) {
  const { t } = useI18n();
  return (
    <label className="bought-tick">
      <input
        type="checkbox"
        checked={tick.checked}
        onChange={tick.onToggle}
        aria-label={t.boughtLabel(name)}
      />
      <span>{t.bought}</span>
    </label>
  );
}
