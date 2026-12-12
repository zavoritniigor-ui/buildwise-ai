import { useState } from "react";
import { useI18n } from "../i18n";
import { ROOMS, type RoomId, findRoom, surfaceMeasure } from "../house/model";
import {
  type ProductPicks,
  applyProducts,
  buildupForSurface,
  buildupsForSurface,
} from "../knowledge";
import type { Measure } from "../quantities";
import { ProductPicker } from "./ProductPicker";
import { PurchaseList } from "./PurchaseList";

/** What the room is like underfoot, which decides the hint a beginner reads. */
export type FloorKind = "wet" | "basement" | "dry" | "attic" | "outside";

const KIND: Partial<Record<RoomId, FloorKind>> = {
  bathroom: "wet",
  family: "basement",
  utility: "basement",
  attic: "attic",
  porch: "outside",
  yard: "outside",
  facade: "outside",
};

export const floorKind = (room: RoomId): FloorKind => KIND[room] ?? "dry";

/** The rooms whose floor the app knows how to build. */
export const FLOOR_ROOMS: readonly RoomId[] = ROOMS.map((r) => r.id).filter(
  (id) => buildupsForSurface(id, "floor").length > 0,
);

const STEPS = 5;

/**
 * The beginner's guide: what is being renovated, which room, which way to do
 * it, how big it is, and what to buy. The floor comes first; walls and paint
 * follow the same steps.
 */
export function GuideSheet({
  choices,
  onChoose,
  picks,
  onPick,
  onClose,
}: {
  /** the technology picked per "room.surface", shared with the planner */
  choices: Record<string, string>;
  onChoose: (room: RoomId, buildup: string) => void;
  picks: ProductPicks;
  onPick: (slot: string, product: string) => void;
  onClose: () => void;
}) {
  const { t, d, language } = useI18n();
  const [step, setStep] = useState(0);
  const [room, setRoom] = useState<RoomId | null>(null);
  const [measure, setMeasure] = useState<Measure | null>(null);

  const options = room ? buildupsForSurface(room, "floor") : [];
  const base = room ? buildupForSurface(room, "floor", choices[`${room}.floor`]) : undefined;
  const buildup = base && applyProducts(base, picks);
  const ready = [true, room !== null, buildup !== undefined, measure !== null, false][step];

  const chooseRoom = (next: RoomId) => {
    setRoom(next);
    const size = surfaceMeasure(findRoom(next), "floor");
    setMeasure({ area: size.area, perimeter: size.perimeter });
    setStep(2);
  };

  const field = (key: "area" | "perimeter", label: string) => (
    <label className="calc-field">
      <span>{label}</span>
      <input
        type="number"
        min={0}
        step={0.5}
        value={measure ? Number(measure[key].toFixed(2)) || "" : ""}
        placeholder="0"
        onChange={(e) => {
          const value = Number(e.target.value);
          if (measure && Number.isFinite(value) && value >= 0)
            setMeasure({ ...measure, [key]: value });
        }}
      />
    </label>
  );

  return (
    <aside className="sheet guide" aria-labelledby="guide-title">
      <header>
        <div>
          <p className="sheet-kicker">{t.guideStep(step + 1, STEPS)}</p>
          <h1 id="guide-title">{t.guideTitle}</h1>
        </div>
        <button type="button" className="icon" onClick={onClose} aria-label={t.close}>
          ×
        </button>
      </header>
      <progress className="guide-progress" max={STEPS} value={step + 1} />

      {step === 0 && (
        <section aria-label={t.guideWhat}>
          <h2>{t.guideWhat}</h2>
          <div className="guide-choices">
            <button type="button" onClick={() => setStep(1)}>
              <strong>{t.guideJobs.floor}</strong>
              <span>{t.guideJobNotes.floor}</span>
            </button>
          </div>
          <p className="muted small">{t.guideMore}</p>
        </section>
      )}

      {step === 1 && (
        <section aria-label={t.guideWhere}>
          <h2>{t.guideWhere}</h2>
          <div className="guide-choices">
            {FLOOR_ROOMS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === room}
                onClick={() => chooseRoom(id)}
              >
                <strong>{t.rooms[id]}</strong>
                <span>{t.guideHints[floorKind(id)]}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 2 && room && (
        <section aria-label={t.guideOption}>
          <h2>{t.guideOption}</h2>
          <p className="guide-hint">{t.guideHints[floorKind(room)]}</p>
          {options.length > 1 ? (
            <fieldset className="technology guide-options">
              <legend className="visually-hidden">{t.guideOption}</legend>
              {options.map((option) => (
                <label key={option.id}>
                  <input
                    type="radio"
                    name="guide-floor"
                    value={option.id}
                    checked={option.id === buildup?.id}
                    onChange={() => onChoose(room, option.id)}
                  />
                  <span>
                    <strong>{d(option.title)}</strong>
                    <br />
                    <span className="muted small">{d(option.summary)}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : (
            buildup && (
              <>
                <p>
                  <strong>{d(buildup.title)}</strong>
                </p>
                <p className="muted small">{d(buildup.summary)}</p>
                <p className="muted small">{t.guideOptionOne}</p>
              </>
            )
          )}
        </section>
      )}

      {step === 3 && room && measure && (
        <section aria-label={t.guideSize}>
          <h2>{t.guideSize}</h2>
          <p className="muted small">{t.guideSizeNote}</p>
          <div className="calc-grid">
            {field("area", t.guideArea)}
            {field("perimeter", t.guidePerimeter)}
          </div>
          <p className="sheet-area">
            {t.area(measure.area.toLocaleString(language, { maximumFractionDigits: 2 }))}
          </p>
        </section>
      )}

      {step === 4 && room && buildup && measure && (
        <section aria-label={t.guideBuy}>
          <h2>{t.guideBuy}</h2>
          <p className="muted small">{t.guideBuyNote}</p>
          <ProductPicker buildups={[buildup]} picks={picks} onPick={onPick} />
          <PurchaseList buildup={buildup} measure={measure} />
        </section>
      )}

      <div className="guide-nav">
        {step > 0 && (
          <button type="button" onClick={() => setStep(step - 1)}>
            {t.guideBack}
          </button>
        )}
        {step > 0 && step < STEPS - 1 && (
          <button
            type="button"
            className="primary"
            disabled={!ready}
            onClick={() => setStep(step + 1)}
          >
            {t.guideNext}
          </button>
        )}
      </div>
    </aside>
  );
}
