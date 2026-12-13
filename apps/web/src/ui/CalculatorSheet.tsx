import { useState } from "react";
import { type CalcSurface, type RoomSize, type RoomType, ROOM_TYPES, areas } from "../calculator";
import { useI18n } from "../i18n";
import type { ProductPicks } from "../knowledge";
import { RoomLists } from "./RoomLists";

/** Size a room by hand and see what it needs, without the 3D house. */
export function CalculatorSheet({
  picks,
  onPick,
  onClose,
}: {
  picks: ProductPicks;
  onPick: (slot: string, product: string) => void;
  onClose: () => void;
}) {
  const { t, language } = useI18n();
  const [type, setType] = useState<RoomType>("bathroom");
  const [size, setSize] = useState<RoomSize>({
    length: 3,
    width: 2.5,
    height: 2.4,
    doors: 1,
    windows: 1,
  });
  const [chosen, setChosen] = useState<Partial<Record<CalcSurface, string>>>({});
  const fmt = (n: number) => n.toLocaleString(language, { maximumFractionDigits: 2 });
  const a = areas(size);

  const field = (key: Exclude<keyof RoomSize, "notch">, label: string, step: number) => (
    <label className="calc-field">
      <span>{label}</span>
      <input
        type="number"
        min={0}
        step={step}
        value={size[key]}
        onChange={(e) => {
          const value = Number(e.target.value);
          if (Number.isFinite(value) && value >= 0) setSize((s) => ({ ...s, [key]: value }));
        }}
      />
    </label>
  );

  return (
    <aside className="sheet calculator" aria-labelledby="sheet-title">
      <header>
        <div>
          <p className="sheet-kicker">BuildWise</p>
          <h1 id="sheet-title">{t.calculator}</h1>
        </div>
        <button type="button" className="icon" onClick={onClose} aria-label={t.close}>
          ×
        </button>
      </header>

      <label className="calc-field calc-wide">
        <span>{t.roomType}</span>
        <select
          value={type}
          onChange={(e) => {
            setType(e.target.value as RoomType);
            setChosen({});
          }}
        >
          {(Object.keys(ROOM_TYPES) as RoomType[]).map((k) => (
            <option key={k} value={k}>
              {t.roomTypes[k]}
            </option>
          ))}
        </select>
      </label>
      <div className="calc-grid">
        {field("length", t.lengthM, 0.1)}
        {field("width", t.widthM, 0.1)}
        {field("height", t.heightM, 0.1)}
        {field("doors", t.doorsN, 1)}
        {field("windows", t.windowsN, 1)}
      </div>
      <p className="sheet-area">{t.calcAreas(fmt(a.floor), fmt(a.walls), fmt(a.ceiling))}</p>
      <p className="muted small">{t.openingsNote}</p>

      <RoomLists
        type={type}
        size={size}
        chosen={chosen}
        onChoose={(surface, id) => setChosen((c) => ({ ...c, [surface]: id }))}
        picks={picks}
        onPick={onPick}
      />
    </aside>
  );
}
