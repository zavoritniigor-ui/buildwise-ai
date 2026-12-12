import { useState } from "react";
import { useI18n } from "../i18n";
import { type RoomId, type SurfaceId, findRoom, surfaceMeasure } from "../house/model";
import {
  type ProductPicks,
  applyProducts,
  buildupForSurface,
  buildupsForSurface,
  sectionKindOf,
} from "../knowledge";
import { ProductPicker } from "./ProductPicker";
import { BuildupView } from "./Buildup";
import { PurchaseList } from "./PurchaseList";
import { ExistingSectionView } from "./ExistingSection";

/** The panel shown when a person has clicked a surface: its area, the
 * proposed build-up with quantities, and the shopping list. */
export function SurfaceSheet({
  room,
  surface,
  chosen,
  onChoose,
  picks,
  onPick,
  listFirst = false,
  onClose,
}: {
  room: RoomId;
  surface: SurfaceId;
  /** the build-up the person picked for this surface, if any */
  chosen?: string;
  onChoose: (buildup: string) => void;
  picks: ProductPicks;
  onPick: (slot: string, product: string) => void;
  /** open on the shopping list, for a tradesperson who knows the job */
  listFirst?: boolean;
  onClose: () => void;
}) {
  const { t, d, language } = useI18n();
  const [shopping, setShopping] = useState(listFirst);
  const options = buildupsForSurface(room, surface);
  const base = buildupForSurface(room, surface, chosen);
  const buildup = base && applyProducts(base, picks);
  const place = findRoom(room);
  const measure = surfaceMeasure(place, surface);
  const kind = sectionKindOf(room, surface);
  return (
    <aside className="sheet" aria-labelledby="sheet-title">
      <header>
        <div>
          <p className="sheet-kicker">{t.rooms[room]}</p>
          <h1 id="sheet-title">{t.surfaces[surface]}</h1>
        </div>
        <button type="button" className="icon" onClick={onClose} aria-label={t.close}>
          ×
        </button>
      </header>
      <p className="sheet-area">
        {t.area(measure.area.toLocaleString(language, { maximumFractionDigits: 2 }))}
      </p>
      {surface === "walls" && <p className="muted small">{t.wallsNote}</p>}
      {options.length > 1 && buildup && (
        <fieldset className="technology">
          <legend>{t.technology}</legend>
          {options.map((option) => (
            <label key={option.id}>
              <input
                type="radio"
                name="technology"
                value={option.id}
                checked={option.id === buildup.id}
                onChange={() => onChoose(option.id)}
              />
              <span>{d(option.title)}</span>
            </label>
          ))}
        </fieldset>
      )}
      {buildup ? (
        <>
          <button
            type="button"
            className="primary"
            aria-expanded={shopping}
            onClick={() => setShopping((open) => !open)}
          >
            {shopping ? t.hidePurchase : t.collect}
          </button>
          <ProductPicker buildups={[buildup]} picks={picks} onPick={onPick} />
          {shopping && <PurchaseList buildup={buildup} measure={measure} />}
          <BuildupView buildup={buildup} measure={measure} />
        </>
      ) : (
        <p className="placeholder">{t.noBuildup}</p>
      )}
      {kind && <ExistingSectionView kind={kind} />}
      <p className="muted small">{t.dataNote}</p>
    </aside>
  );
}
