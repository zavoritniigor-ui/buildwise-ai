import { useI18n } from "../i18n";
import type { RoomId } from "../house/model";
import { findItem, typesOfItem } from "../knowledge";
import { StoreLinks } from "../StoreLinks";
import { ItemPairings } from "./ItemPairings";
import { TypeCard } from "./ApplicationsSheet";
import { ItemLine } from "./ItemLine";
import { AddAllToCart } from "./AddToCart";
import { lineFromItem } from "../cart";
import { findKit, kitLines } from "../kits";

/** What a person clicked in the house, as the scene reports it. */
export interface Selection {
  /** The item id in data/items.yaml. */
  item: string;
  /** The object's name in the 3D model, so the scene can highlight it. */
  object: string;
  room: RoomId;
  /** Width, depth and height in the model, in centimetres. */
  size: [number, number, number];
}

/** The panel for an object in the house: what it is, what to check before
 * buying it, and the retailers' own search. */
export function ItemSheet({ selection, onClose }: { selection: Selection; onClose: () => void }) {
  const { t, d, language } = useI18n();
  const item = findItem(selection.item);
  if (!item) return null;
  const name = d(item.name);
  const dims = selection.size.map((n) => n.toLocaleString(language)).join(" × ");
  const [width, depth, height] = selection.size.map((n) => n / 100);
  const kit = findKit(item.id);
  const parts = kitLines(item.id, { width: width ?? 0, depth: depth ?? 0, height: height ?? 0 });
  return (
    <aside className="sheet" aria-labelledby="sheet-title">
      <header>
        <div>
          <p className="sheet-kicker">
            {t.rooms[selection.room]} · {t.categories[item.category]}
          </p>
          <h1 id="sheet-title">{name}</h1>
        </div>
        <button type="button" className="icon" onClick={onClose} aria-label={t.close}>
          ×
        </button>
      </header>
      <p className="muted small">{t.itemSize(dims)}</p>
      {item.use && (
        <section className="item-advice">
          <h2>{t.whereUsed}</h2>
          <p>{d(item.use)}</p>
        </section>
      )}
      <section className="item-advice">
        <h2>{t.beforeBuying}</h2>
        <p>{d(item.summary)}</p>
      </section>
      {parts.length > 0 && (
        <section className="item-kit" aria-labelledby="kit-title">
          <h2 id="kit-title">{t.kitTitle}</h2>
          {kit?.note && <p className="muted small">{d(kit.note)}</p>}
          <ul className="purchase-lines">
            {parts.map((line) => (
              <ItemLine key={line.item.id} item={line.item} amount={line.amount} picks={{}} />
            ))}
          </ul>
          <AddAllToCart entries={parts.map((l) => lineFromItem(l.item, l.amount, {}))} />
          <p className="muted small">{t.kitEstimate}</p>
        </section>
      )}
      {typesOfItem(item.id).map((type) => (
        <section key={type.id} className="item-advice" aria-label={t.byUse.typeTitle}>
          <h2>{t.byUse.typeTitle}</h2>
          <TypeCard type={type} compact />
        </section>
      ))}
      <ItemPairings item={item.id} />
      <section className="purchase" aria-label={t.storesTitle}>
        <h2>{t.storesTitle}</h2>
        <StoreLinks query={item.search} label={t.findIn(name)} />
        <p className="muted small">{t.storesNote}</p>
      </section>
    </aside>
  );
}
