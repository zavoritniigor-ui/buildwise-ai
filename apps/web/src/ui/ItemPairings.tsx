import { useI18n } from "../i18n";
import { pairingsFor, sourceOf, substitutesFor } from "../knowledge";

/** Links to the pages a fact rests on. */
export function Citations({ sources }: { sources: readonly string[] }) {
  return (
    <>
      {sources.map((id) => {
        const source = sourceOf(id);
        return (
          <a
            key={id}
            className="citation"
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {source.label}
          </a>
        );
      })}
    </>
  );
}

/** What an item goes with, must be kept apart from, and what can replace it,
 * each with the pages it was read from. Folded into a line when `folded`. */
export function ItemPairings({ item, folded = false }: { item: string; folded?: boolean }) {
  const { t, d } = useI18n();
  const rules = pairingsFor(item);
  const substitutes = substitutesFor(item);
  const count = rules.length + substitutes.length;
  if (count === 0) return null;
  const body = (
    <>
      {rules.length > 0 && (
        <>
          <h3>{t.pairingsTitle}</h3>
          <ul className="pairings">
            {rules.map((rule) => (
              <li key={rule.id} className={`pairing pairing-${rule.kind}`}>
                <strong>{t.pairingKinds[rule.kind]}:</strong> {d(rule.text)}{" "}
                <Citations sources={rule.sources} />
              </li>
            ))}
          </ul>
        </>
      )}
      {substitutes.length > 0 && (
        <>
          <h3>{t.substitutesTitle}</h3>
          <ul className="pairings">
            {substitutes.map(({ substitute, item: other }) => (
              <li key={other.id}>
                <strong>{d(other.name)}:</strong> {d(substitute.when)}{" "}
                <Citations sources={substitute.sources} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
  if (!folded) return <section className="item-pairings">{body}</section>;
  return (
    <details className="item-pairings">
      <summary>{t.pairingsSummary(count)}</summary>
      {body}
    </details>
  );
}
