import { useI18n } from "../i18n";
import { citationUrl, existingSection } from "../knowledge";
import { FRAME_LEGEND, PART_COLOURS } from "../newFrame";

/**
 * The framing view of a new house: what each colour is, its size and spacing,
 * and the page of the National Building Code it comes from.
 */
export function FrameLegend() {
  const { t, d } = useI18n();
  return (
    <section className="systems-legend frame-legend" aria-label={t.frameLegendTitle}>
      <p className="frame-legend-title">{t.frameLegendTitle}</p>
      <ul>
        {FRAME_LEGEND.map((line) => {
          const member = existingSection("new", line.kind)?.framing.find(
            (f) => f.part === line.name,
          );
          if (!member) return null;
          return (
            <li key={line.name}>
              <span
                className="swatch"
                style={{ background: PART_COLOURS[line.part] }}
                aria-hidden="true"
              />
              <span>
                <strong>{d(member.part)}</strong>
                {line.spacingM !== undefined && (
                  <span> · {t.framingSpacing(Math.round(line.spacingM * 1000))}</span>
                )}
                <span className="muted"> · {d(member.size)}</span>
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
              </span>
            </li>
          );
        })}
      </ul>
      <p className="muted">{t.frameLegendNote}</p>
    </section>
  );
}
