import { Fragment } from "react";
import { useI18n } from "../i18n";
import type { Buildup } from "../knowledge";
import { EDGES, type Measure, measuresOf } from "../quantities";
import { PurchaseList } from "./PurchaseList";
import type { Units } from "../saved";

export const NO_MEASURE: Measure = { area: 0, perimeter: 0 };

/** Feet per metre, and square feet per square metre. */
export const FEET: Record<keyof Measure, number> = {
  area: 10.7639,
  perimeter: 3.28084,
  eaves: 3.28084,
  rakes: 3.28084,
  ridge: 3.28084,
};

export const isMeasured = (measure: Measure | undefined): measure is Measure =>
  measure !== undefined &&
  (measure.area > 0 || measure.perimeter > 0 || EDGES.some((edge) => (measure[edge] ?? 0) > 0));

/** Type the size of one surface, such as a roof slope or a deck, and see what it needs. */
export function BuildupEstimate({
  buildup,
  measure,
  onMeasure,
  units = "metric",
}: {
  buildup: Buildup;
  measure: Measure;
  onMeasure: (measure: Measure) => void;
  /** the sizes are always kept in metres; feet are only typed and shown */
  units?: Units;
}) {
  const { t } = useI18n();
  const asks = measuresOf(buildup);
  if (!Object.values(asks).some(Boolean)) return null;

  const field = (key: keyof Measure, label: string) => {
    const factor = units === "imperial" ? FEET[key] : 1;
    const shown = Number(((measure[key] ?? 0) * factor).toFixed(2));
    return (
      <label className="calc-field">
        <span>{label}</span>
        <input
          type="number"
          min={0}
          step={units === "imperial" ? 1 : 0.5}
          value={shown || ""}
          placeholder="0"
          onChange={(e) => {
            const value = Number(e.target.value);
            if (Number.isFinite(value) && value >= 0)
              onMeasure({ ...measure, [key]: value / factor });
          }}
        />
      </label>
    );
  };
  const feet = units === "imperial";

  return (
    <div className="buildup-estimate">
      <p className="muted small">{t.estimateIntro}</p>
      <div className="calc-grid">
        {asks.area && field("area", feet ? t.estimateAreaFt : t.estimateArea)}
        {asks.perimeter && field("perimeter", feet ? t.estimatePerimeterFt : t.estimatePerimeter)}
        {EDGES.map(
          (edge) =>
            asks[edge] && (
              <Fragment key={edge}>
                {field(edge, (feet ? t.estimateEdgeFt : t.estimateEdge)[edge])}
              </Fragment>
            ),
        )}
      </div>
      {isMeasured(measure) && <PurchaseList buildup={buildup} measure={measure} feet={feet} />}
    </div>
  );
}
