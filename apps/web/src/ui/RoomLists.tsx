import {
  type CalcSurface,
  type Estimate,
  type RoomSize,
  type RoomType,
  areas,
  chosenBuildups,
  electrical,
  options,
  plumbing,
  surfaceMaterials,
  ventilationRows,
} from "../calculator";
import { useI18n } from "../i18n";
import { type ProductPicks, checkedPages, findItem } from "../knowledge";
import { ItemLine } from "./ItemLine";
import { CodeStatus } from "./CodeStatus";
import { BUILDING_CODE, checkVentilation } from "../ventilation";
import { ProductPicker } from "./ProductPicker";
import type { PurchaseLine } from "../quantities";
import { StoreLinks } from "../StoreLinks";
import { CopyListButton } from "./CopyListButton";

const SURFACES: readonly CalcSurface[] = ["floor", "walls", "ceiling"];

/**
 * What a hand-sized room needs: the technology for each surface, then the
 * materials, trim, wiring and, for a bathroom, ventilation and plumbing.
 */
export function RoomLists({
  type,
  size,
  chosen,
  onChoose,
  picks,
  onPick,
}: {
  type: RoomType;
  size: RoomSize;
  chosen: Partial<Record<CalcSurface, string>>;
  onChoose: (surface: CalcSurface, id: string) => void;
  picks: ProductPicks;
  onPick: (slot: string, product: string) => void;
}) {
  const { t, d } = useI18n();
  const a = areas(size);
  const wiring = electrical(type, size);
  const piping = plumbing(type, size, picks);
  const venting = ventilationRows(type, picks);
  const materials = surfaceMaterials(type, size, chosen, picks);

  return (
    <>
      {SURFACES.map((surface) => {
        const offered = options(type, surface);
        if (offered.length < 2) return null;
        return (
          <fieldset key={surface} className="technology">
            <legend>
              {t.surfaces[surface]} · {t.technology}
            </legend>
            {offered.map((option) => (
              <label key={option.id}>
                <input
                  type="radio"
                  name={`calc-${surface}`}
                  value={option.id}
                  checked={(chosen[surface] ?? offered[0]?.id) === option.id}
                  onChange={() => onChoose(surface, option.id)}
                />
                <span>{d(option.title)}</span>
              </label>
            ))}
          </fieldset>
        );
      })}

      <ProductPicker
        buildups={chosenBuildups(type, chosen)}
        items={[...wiring, ...venting, ...piping].map((e) => e.item)}
        picks={picks}
        onPick={onPick}
      />

      <h2 className="list-section">{t.surfaceMaterials}</h2>
      <Materials lines={materials} />
      <CopyListButton lines={materials} />

      <h2 className="list-section">{t.trimTitle}</h2>
      <Estimates rows={[{ item: "baseboard", amount: a.baseboard }]} picks={picks} />

      <h2 className="list-section">{t.electricalTitle}</h2>
      <Estimates rows={wiring} picks={picks} />
      <p className="muted small">{t.electricalNote}</p>

      {type === "bathroom" && (
        <>
          <h2 className="list-section">{t.ventilationTitle}</h2>
          <Estimates rows={venting} picks={picks} />
          <CodeStatus
            breaches={checkVentilation(picks)}
            document={BUILDING_CODE}
            pages={checkedPages("ventilation")}
            ok={t.ventCodeOk}
            broken={t.ventCodeBreaches}
          />
          <h2 className="list-section">{t.plumbingCalcTitle}</h2>
          <Estimates rows={piping} picks={picks} />
          <p className="muted small">{t.plumbingCalcNote}</p>
        </>
      )}
      <p className="muted small">{t.storesNote}</p>
    </>
  );
}

function Materials({ lines }: { lines: PurchaseLine[] }) {
  const { t, d, language } = useI18n();
  const fmt = (n: number) => n.toLocaleString(language, { maximumFractionDigits: 2 });
  return (
    <ul className="purchase-lines">
      {lines.map((line) => {
        const unit = t.units[line.quantity.unit];
        const name = d(line.name);
        const pack = line.quantity.package;
        return (
          <li key={`${line.quantity.search}|${line.quantity.unit}`} className="purchase-line">
            <span className="purchase-name">{name}</span>
            <span className="purchase-amount">
              {fmt(line.need.total)} {unit}
              {pack && line.need.packages !== undefined && (
                <>
                  {" · "}
                  {t.packages(
                    line.need.packages,
                    t.packageKind[pack.kind],
                    `${fmt(pack.size)} ${unit}`,
                  )}
                </>
              )}
              {line.quantity.basis === "estimate" && (
                <span className="basis basis-estimate"> {t.basis.estimate}</span>
              )}
            </span>
            <StoreLinks query={line.quantity.search} label={t.findIn(name)} />
          </li>
        );
      })}
    </ul>
  );
}

function Estimates({ rows, picks }: { rows: Estimate[]; picks: ProductPicks }) {
  return (
    <ul className="purchase-lines">
      {rows.map(({ item: id, amount }) => {
        const item = findItem(id);
        return item ? <ItemLine key={id} item={item} amount={amount} picks={picks} /> : null;
      })}
    </ul>
  );
}
