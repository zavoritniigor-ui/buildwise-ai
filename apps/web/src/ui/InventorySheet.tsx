import { useI18n } from "../i18n";
import { useHouseAge } from "../houseAge";
import { useHeating } from "../useHeating";
import type { RoomId } from "../house/model";
import { inventory, surfacePurchases } from "../inventory";
import { RUNS, checkPlumbing } from "../plumbing";
import { StoreLinks } from "../StoreLinks";
import { KNOWLEDGE, type ProductPicks, checkedPages, citationUrl } from "../knowledge";
import { ItemLine } from "./ItemLine";
import { CodeStatus } from "./CodeStatus";
import { BUILDING_CODE, FANS, checkLighting, checkVentilation } from "../ventilation";
import { ProductPicker } from "./ProductPicker";
import { AddAllToCart, AddLineToCart } from "./AddToCart";
import { lineFromItem, lineFromPurchase } from "../cart";

/** Everything a room, or the whole house, needs, counted from the model, with
 * the retailers' own search for each line. */
export function InventorySheet({
  rooms,
  title,
  kicker,
  choices,
  picks,
  onPick,
  onClose,
}: {
  rooms: readonly RoomId[];
  title: string;
  kicker: string;
  /** chosen build-up per "room.surface"; the default where none is chosen */
  choices: Readonly<Record<string, string>>;
  picks: ProductPicks;
  onPick: (slot: string, product: string) => void;
  onClose: () => void;
}) {
  const { t, d, language } = useI18n();
  const fmt = (n: number) => n.toLocaleString(language, { maximumFractionDigits: 2 });
  const materials = surfacePurchases(rooms, choices, picks);
  const breaches = checkPlumbing();
  const [built] = useHouseAge();
  const newHouse = built === "new";
  const [heating] = useHeating();
  const counted = inventory(rooms, picks, newHouse, heating);
  return (
    <aside className="sheet" aria-labelledby="sheet-title">
      <header>
        <div>
          <p className="sheet-kicker">{kicker}</p>
          <h1 id="sheet-title">{title}</h1>
        </div>
        <button type="button" className="icon" onClick={onClose} aria-label={t.close}>
          ×
        </button>
      </header>
      {materials.length > 0 && (
        <>
          <h2 className="list-section">{t.surfaceMaterials}</h2>
          <ul className="purchase-lines">
            {materials.map((line) => {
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
                  <AddLineToCart entry={lineFromPurchase(line)} name={name} />
                  <StoreLinks query={line.quantity.search} label={t.findIn(name)} />
                </li>
              );
            })}
          </ul>
        </>
      )}
      <h2 className="list-section">{t.fixturesTitle}</h2>
      {newHouse && <p className="muted small">{t.newFrameCounted}</p>}
      <ProductPicker items={counted.map((l) => l.item.id)} picks={picks} onPick={onPick} />
      <ul className="purchase-lines">
        {counted.map(({ item, amount }) => (
          <ItemLine key={item.id} item={item} amount={amount} picks={picks} category />
        ))}
      </ul>
      <AddAllToCart
        entries={[
          ...materials.map(lineFromPurchase),
          ...counted.map(({ item, amount }) => lineFromItem(item, amount, picks)),
        ]}
      />
      {RUNS.some((r) => rooms.includes(r.room as RoomId)) && (
        <>
          <p className={breaches.length ? "code-status code-breach" : "code-status code-ok"}>
            {breaches.length ? t.codeBreaches(breaches.length) : t.codeOk}
          </p>
          <p className="muted small">
            {t.plumbingNote} {KNOWLEDGE.documents["qc-plumbing-2020"]?.title}:{" "}
            {checkedPages("plumbing").map((page, i) => (
              <span key={page}>
                {i > 0 && ", "}
                <a
                  className="citation"
                  href={citationUrl({ document: "qc-plumbing-2020", page })}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t.page(page)}
                </a>
              </span>
            ))}
            .
          </p>
        </>
      )}
      {FANS.some((f) => rooms.includes(f.room as RoomId)) && (
        <CodeStatus
          breaches={checkVentilation(picks).filter((b) => rooms.includes(b.room as RoomId))}
          document={BUILDING_CODE}
          pages={checkedPages("ventilation")}
          ok={t.ventCodeOk}
          broken={t.ventCodeBreaches}
        />
      )}
      <CodeStatus
        breaches={checkLighting().filter((b) => rooms.includes(b.room as RoomId))}
        document={BUILDING_CODE}
        pages={checkedPages("lighting")}
        ok={t.lightCodeOk}
        broken={t.lightCodeBreaches}
      />
      <p className="muted small">{t.inventoryNote}</p>
    </aside>
  );
}
