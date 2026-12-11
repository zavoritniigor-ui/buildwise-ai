import { useI18n } from "../i18n";
import type { Buildup } from "../knowledge";
import { type Measure, measuresOf } from "../quantities";
import { PurchaseList } from "./PurchaseList";

export const NO_MEASURE: Measure = { area: 0, perimeter: 0 };

export const isMeasured = (measure: Measure | undefined): measure is Measure =>
  measure !== undefined && (measure.area > 0 || measure.perimeter > 0);

/** Type the size of one surface, such as a roof slope or a deck, and see what it needs. */
export function BuildupEstimate({
  buildup,
  measure,
  onMeasure,
}: {
  buildup: Buildup;
  measure: Measure;
  onMeasure: (measure: Measure) => void;
}) {
  const { t } = useI18n();
  const asks = measuresOf(buildup);
  if (!asks.area && !asks.perimeter) return null;

  const field = (key: keyof Measure, label: string) => (
    <label className="calc-field">
      <span>{label}</span>
      <input
        type="number"
        min={0}
        step={0.5}
        value={measure[key] || ""}
        placeholder="0"
        onChange={(e) => {
          const value = Number(e.target.value);
          if (Number.isFinite(value) && value >= 0) onMeasure({ ...measure, [key]: value });
        }}
      />
    </label>
  );

  return (
    <div className="buildup-estimate">
      <p className="muted small">{t.estimateIntro}</p>
      <div className="calc-grid">
        {asks.area && field("area", t.estimateArea)}
        {asks.perimeter && field("perimeter", t.estimatePerimeter)}
      </div>
      {isMeasured(measure) && <PurchaseList buildup={buildup} measure={measure} />}
    </div>
  );
}
