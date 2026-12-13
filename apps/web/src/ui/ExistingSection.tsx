import { useI18n } from "../i18n";
import { useHouseAge } from "../houseAge";
import { type SectionKind, type SectionLayer, citationUrl, existingSection } from "../knowledge";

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
 * What is inside this wall, floor, attic or roof, for the year the house was
 * built as the start menu asked it: the typical layers of that era, or for a
 * new house the layers of today's standards. Nothing is drawn until the year
 * is known; it is changed in the menu at the top, not here.
 */
export function ExistingSectionView({ kind }: { kind: SectionKind }) {
  const { t, d } = useI18n();
  const [built] = useHouseAge();
  const section = built === null ? undefined : existingSection(built, kind);
  const fresh = built === "new";
  return (
    <section className="existing" aria-label={fresh ? t.newSectionTitle : t.existingTitle}>
      <h2>{fresh ? t.newSectionTitle : t.existingTitle}</h2>
      {section ? (
        <>
          <p className="buildup-title">{d(section.title)}</p>
          <p className="muted small">{d(section.summary)}</p>
          <SectionDrawing layers={section.layers} faces={t.sectionFaces[kind]} />
          <h3>{t.framingTitle}</h3>
          {section.framing.length ? (
            <dl className="framing" aria-label={t.framingTitle}>
              {section.framing.map((member) => (
                <div key={member.part}>
                  <dt>{d(member.part)}</dt>
                  <dd>
                    {d(member.size)}
                    {member.spacingMm !== undefined && (
                      <span className="muted small"> · {t.framingSpacing(member.spacingMm)}</span>
                    )}
                    {member.source && member.clause && (
                      <>
                        {" "}
                        <a
                          className="citation"
                          href={citationUrl(member.source)}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {member.clause}, {t.page(member.source.page)}
                        </a>
                      </>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="muted small">{t.framingAwaitsCode}</p>
          )}
          {section.framing.some((member) => member.source) && (
            <p className="muted small">{t.framingFromCode}</p>
          )}
          <p className="guide-hint">{fresh ? t.newSectionNote : t.existingNote}</p>
        </>
      ) : (
        <p className="muted small">{t.existingPick}</p>
      )}
    </section>
  );
}
