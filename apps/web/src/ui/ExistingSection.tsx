import { useI18n } from "../i18n";
import {
  HOUSE_AGES,
  HOUSE_AGE_KEY,
  type HouseAge,
  type SectionKind,
  type SectionLayer,
  existingSection,
  isHouseAge,
} from "../knowledge";
import { useSavedState } from "../saved";

/** Pixels per millimetre of the drawing, and the thinnest band that still reads. */
const SCALE = 0.9;
const MIN_BAND = 14;

/**
 * A cut through the assembly: one band per layer, as thick as the layer (a
 * membrane still gets a thin band you can see), framing hatched and
 * insulation dotted, from one face to the other.
 */
export function SectionDrawing({
  layers,
  faces,
}: {
  layers: readonly SectionLayer[];
  faces: { top: string; bottom: string };
}) {
  const { t, d, language } = useI18n();
  const fmt = (n: number) => n.toLocaleString(language, { maximumFractionDigits: 1 });
  const total = layers.reduce((sum, layer) => sum + layer.thicknessMm, 0);
  return (
    <figure className="section-drawing">
      <p className="section-face">{faces.top}</p>
      <ol aria-label={t.sectionLayers}>
        {layers.map((layer, index) => (
          <li key={index} className={`section-layer role-${layer.role}`}>
            <span
              className="section-band"
              aria-hidden="true"
              style={{ height: Math.max(MIN_BAND, layer.thicknessMm * SCALE) }}
            />
            <span className="section-text">
              <span className="layer-role">{t.roles[layer.role]}</span>
              <span>{d(layer.label)}</span>
              <span className="muted small">{t.thickness(fmt(layer.thicknessMm))}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="section-face">{faces.bottom}</p>
      <figcaption className="muted small">{t.sectionTotal(fmt(total))}</figcaption>
    </figure>
  );
}

/**
 * What is usually inside this wall, floor, attic or roof, for the years the
 * house was built. The answer is kept with the house-age question elsewhere
 * in the app, so it is asked once.
 */
export function ExistingSectionView({ kind }: { kind: SectionKind }) {
  const { t, d } = useI18n();
  const [built, setBuilt] = useSavedState<HouseAge>(HOUSE_AGE_KEY, "unknown", isHouseAge);
  const section = existingSection(built, kind);
  return (
    <section className="existing" aria-label={t.existingTitle}>
      <h2>{t.existingTitle}</h2>
      <label className="calc-field">
        <span>{t.builtWhen}</span>
        <select value={built} onChange={(e) => setBuilt(e.target.value as HouseAge)}>
          {HOUSE_AGES.map((age) => (
            <option key={age} value={age}>
              {t.houseAges[age]}
            </option>
          ))}
        </select>
      </label>
      {section ? (
        <>
          <p className="buildup-title">{d(section.title)}</p>
          <p className="muted small">{d(section.summary)}</p>
          <SectionDrawing layers={section.layers} faces={t.sectionFaces[kind]} />
          <p className="guide-hint">{t.existingNote}</p>
        </>
      ) : (
        <p className="muted small">{t.existingPick}</p>
      )}
    </section>
  );
}
