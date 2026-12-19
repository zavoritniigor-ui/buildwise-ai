import { useState } from "react";
import { useI18n } from "../i18n";
import { ROOMS, type RoomId, findRoom, surfaceMeasure } from "../house/model";
import {
  type ProductPicks,
  applyProducts,
  buildupForSurface,
  buildupsForSurface,
  sectionKindOf,
} from "../knowledge";
import type { Measure } from "../quantities";
import { ProductPicker } from "./ProductPicker";
import { PurchaseList } from "./PurchaseList";
import { ExistingSectionView } from "./ExistingSection";
import { SpotTypes } from "./ApplicationsSheet";

/** The jobs the guide walks through, each on one surface of a room. */
export type Job = "floor" | "walls";
export const JOBS: readonly Job[] = ["floor", "walls"];

/** What the room is like underfoot, which decides the hint a beginner reads. */
export type FloorKind = "wet" | "basement" | "dry" | "attic" | "outside";

const FLOOR_KIND: Partial<Record<RoomId, FloorKind>> = {
  bathroom: "wet",
  family: "basement",
  utility: "basement",
  attic: "attic",
  porch: "outside",
  yard: "outside",
  facade: "outside",
};

export const floorKind = (room: RoomId): FloorKind => FLOOR_KIND[room] ?? "dry";

/** What a room asks of its walls, which decides the paint hint a beginner reads. */
export type WallKind = "wet" | "kitchen" | "living" | "hallway" | "basement" | "outside";

const WALL_KIND: Partial<Record<RoomId, WallKind>> = {
  bathroom: "wet",
  kitchen: "kitchen",
  hallway: "hallway",
  family: "basement",
  utility: "basement",
  facade: "outside",
};

export const wallKind = (room: RoomId): WallKind => WALL_KIND[room] ?? "living";

/** The rooms where the app knows how to build the surface of a job. */
export const roomsFor = (job: Job): RoomId[] =>
  ROOMS.map((r) => r.id).filter((id) => buildupsForSurface(id, job).length > 0);

const STEPS = 5;

/**
 * The beginner's guide: what is being renovated, which room, which way to do
 * it, how big it is, and what to buy, for a floor or for walls and paint.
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
  onChoose: (key: string, buildup: string) => void;
  picks: ProductPicks;
  onPick: (slot: string, product: string) => void;
  onClose: () => void;
}) {
  const { t, d, language } = useI18n();
  const [step, setStep] = useState(0);
  const [job, setJob] = useState<Job>("floor");
  const [room, setRoom] = useState<RoomId | null>(null);
  const [measure, setMeasure] = useState<Measure | null>(null);

  const key = room ? `${room}.${job}` : "";
  const options = room ? buildupsForSurface(room, job) : [];
  /** the layers an older house usually has here, shown beside the options */
  const kind = room ? sectionKindOf(room, job) : undefined;
  const base = room ? buildupForSurface(room, job, choices[key]) : undefined;
  const hint = (id: RoomId) =>
    job === "floor" ? t.guideHints[floorKind(id)] : t.guideWallHints[wallKind(id)];
  const buildup = base && applyProducts(base, picks);
  const ready = [true, room !== null, buildup !== undefined, measure !== null, false][step];

  const chooseRoom = (next: RoomId) => {
    setRoom(next);
    const size = surfaceMeasure(findRoom(next), job);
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
            {JOBS.map((j) => (
              <button
                key={j}
                type="button"
                aria-pressed={j === job}
                onClick={() => {
                  if (j !== job) setRoom(null);
                  setJob(j);
                  setStep(1);
                }}
              >
                <strong>{t.guideJobs[j]}</strong>
                <span>{t.guideJobNotes[j]}</span>
              </button>
            ))}
          </div>
          <p className="muted small">{t.guideMore}</p>
        </section>
      )}

      {step === 1 && (
        <section aria-label={t.guideWhere}>
          <h2>{t.guideWhere}</h2>
          <div className="guide-choices">
            {roomsFor(job).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === room}
                onClick={() => chooseRoom(id)}
              >
                <strong>{t.rooms[id]}</strong>
                <span>{hint(id)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 2 && room && (
        <section aria-label={t.guideOptions[job]}>
          <h2>{t.guideOptions[job]}</h2>
          <p className="guide-hint">{hint(room)}</p>
          {options.length > 1 ? (
            <fieldset className="technology guide-options">
              <legend className="visually-hidden">{t.guideOptions[job]}</legend>
              {options.map((option) => (
                <label key={option.id}>
                  <input
                    type="radio"
                    name="guide-option"
                    value={option.id}
                    checked={option.id === buildup?.id}
                    onChange={() => onChoose(key, option.id)}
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
          {kind && <ExistingSectionView kind={kind} />}
        </section>
      )}

      {step === 3 && room && measure && (
        <section aria-label={t.guideSize}>
          <h2>{t.guideSize}</h2>
          <p className="muted small">{t.guideSizeNote}</p>
          <div className="calc-grid">
            {field("area", t.guideAreas[job])}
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
          {job === "walls" && <p className="guide-hint">{t.guidePaintNote}</p>}
          <ProductPicker buildups={[buildup]} picks={picks} onPick={onPick} />
          <PurchaseList buildup={buildup} measure={measure} />
          <SpotTypes room={room} zone={job} />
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
