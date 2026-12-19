import { useState } from "react";
import { useI18n } from "../i18n";
import {
  type ApplicationField,
  type ApplicationType,
  KNOWLEDGE,
  fieldCitations,
  findItem,
  roomsOf,
  typesFor,
  zonesOf,
  methodsOf,
  typesForSpot,
} from "../knowledge";
import { StoreLinks } from "../StoreLinks";

/** The sheets a field was read from, or a mark that it is an estimate. */
function FieldSource({ type, field }: { type: ApplicationType; field: ApplicationField }) {
  const { t } = useI18n();
  const citations = fieldCitations(type, field);
  if (citations.length === 0)
    return <span className="basis basis-estimate"> {t.byUse.estimate}</span>;
  return (
    <>
      {citations.map((c) => (
        <a key={c.url} className="citation" href={c.url} target="_blank" rel="noopener noreferrer">
          {[c.publisher, ...c.pages.map((p) => t.page(p))].join(", ")}
        </a>
      ))}
    </>
  );
}

/** One type of material: what it is for, where it may and may not go, its
 * limits, how it goes on and what its package says, each with its source. */
export function TypeCard({ type, compact = false }: { type: ApplicationType; compact?: boolean }) {
  const { t, d } = useI18n();
  const words = KNOWLEDGE.applications.vocabulary;
  const list = (ids: readonly string[], labels: Record<string, string>) =>
    ids.map((id) => d(labels[id] ?? id)).join(", ");
  const item = findItem(type.items[0] ?? "");
  return (
    <article className="use-type" aria-label={d(type.name)}>
      <h3>{d(type.name)}</h3>
      <p>
        {d(type.purpose)} <FieldSource type={type} field="purpose" />
      </p>
      <p className="use-badges">
        <span className="use-badge">{t.byUse.placements[type.placement]}</span>
        {type.paintable !== undefined && (
          <span className="use-badge">
            {type.paintable ? t.byUse.paintable : t.byUse.notPaintable}
          </span>
        )}
        {type.moisture.map((m) => (
          <span key={m} className="use-badge">
            {d(words.moisture[m] ?? m)}
          </span>
        ))}
      </p>
      <dl className="use-facts">
        {!compact && (
          <>
            <dt>{t.byUse.rooms}</dt>
            <dd>
              {list(type.rooms, words.rooms)} <FieldSource type={type} field="rooms" />
            </dd>
            <dt>{t.byUse.zones}</dt>
            <dd>
              {list(type.zones, words.zones)} <FieldSource type={type} field="zones" />
            </dd>
            <dt>{t.byUse.surfaces}</dt>
            <dd>
              {list(type.substrates, words.substrates)}{" "}
              <FieldSource type={type} field="substrates" />
            </dd>
          </>
        )}
        <dt className="use-not">{t.byUse.notFor}</dt>
        <dd>
          <ul>
            {type.notFor.map((text) => (
              <li key={text}>{d(text)}</li>
            ))}
          </ul>
          <FieldSource type={type} field="not_for" />
        </dd>
        {!compact && type.limits.length > 0 && (
          <>
            <dt>{t.byUse.limits}</dt>
            <dd>
              <ul>
                {type.limits.map((text) => (
                  <li key={text}>{d(text)}</li>
                ))}
              </ul>
              <FieldSource type={type} field="limits" />
            </dd>
          </>
        )}
        {!compact && type.apply.length > 0 && (
          <>
            <dt>{t.byUse.apply}</dt>
            <dd>
              <ul>
                {type.apply.map((text) => (
                  <li key={text}>{d(text)}</li>
                ))}
              </ul>
              {type.tools.length > 0 && (
                <p className="small">
                  {t.byUse.tools}: {list(type.tools, words.tools)}
                </p>
              )}
              <FieldSource type={type} field="apply" />
            </dd>
          </>
        )}
        <dt>{t.byUse.label}</dt>
        <dd>
          {type.label.map((word) => (
            <span key={word} className="use-label">
              {word}
            </span>
          ))}{" "}
          <FieldSource type={type} field="label" />
        </dd>
      </dl>
      {!compact && item && <StoreLinks query={item.search} label={t.findIn(d(item.name))} />}
    </article>
  );
}

/** Every type of material in a group, narrowed to a room and a spot in it. */
export function ApplicationsSheet({ onClose }: { onClose: () => void }) {
  const { t, d } = useI18n();
  const groups = KNOWLEDGE.applications.groups;
  const words = KNOWLEDGE.applications.vocabulary;
  const [group, setGroup] = useState(groups[0]?.id ?? "");
  const [room, setRoom] = useState("");
  const [zone, setZone] = useState("");
  const [method, setMethod] = useState("");
  const rooms = roomsOf(group);
  const zones = zonesOf(group, room || undefined);
  const where = { room: room || undefined, zone: zone || undefined };
  const methods = methodsOf(group, where);
  const shown = typesFor(group, { ...where, tool: method || undefined });
  return (
    <aside className="sheet" aria-labelledby="sheet-title">
      <header>
        <div>
          <p className="sheet-kicker">BuildWise</p>
          <h1 id="sheet-title">{t.byUse.title}</h1>
        </div>
        <button type="button" className="icon" onClick={onClose} aria-label={t.close}>
          ×
        </button>
      </header>
      <p className="muted small">{t.byUse.intro}</p>
      <label className="calc-field calc-wide">
        <span>{t.byUse.group}</span>
        <select
          value={group}
          onChange={(e) => {
            setGroup(e.target.value);
            setRoom("");
            setZone("");
            setMethod("");
          }}
        >
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {d(g.name)}
            </option>
          ))}
        </select>
      </label>
      <div className="calc-grid">
        <label className="calc-field">
          <span>{t.byUse.room}</span>
          <select
            value={room}
            onChange={(e) => {
              setRoom(e.target.value);
              setZone("");
              setMethod("");
            }}
          >
            <option value="">{t.byUse.anyRoom}</option>
            {rooms.map((r) => (
              <option key={r} value={r}>
                {d(words.rooms[r] ?? r)}
              </option>
            ))}
          </select>
        </label>
        <label className="calc-field">
          <span>{t.byUse.zone}</span>
          <select
            value={zone}
            onChange={(e) => {
              setZone(e.target.value);
              setMethod("");
            }}
          >
            <option value="">{t.byUse.anyZone}</option>
            {zones.map((z) => (
              <option key={z} value={z}>
                {d(words.zones[z] ?? z)}
              </option>
            ))}
          </select>
        </label>
        {methods.length > 0 && (
          <label className="calc-field">
            <span>{t.byUse.method}</span>
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="">{t.byUse.anyMethod}</option>
              {methods.map((m) => (
                <option key={m} value={m}>
                  {d(words.tools[m] ?? m)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className="muted small" role="status">
        {t.byUse.count(shown.length)}
      </p>
      {shown.length === 0 && <p>{t.byUse.none}</p>}
      {shown.map((type) => (
        <TypeCard key={type.id} type={type} />
      ))}
      <p className="muted small">{t.byUse.unchecked}</p>
    </aside>
  );
}

/** The types of every group that suit one spot of a room, for the repair guide. */
export function SpotTypes({ room, zone }: { room: string; zone: string }) {
  const { t, d } = useI18n();
  const found = typesForSpot(room, zone);
  if (found.length === 0) return null;
  return (
    <section className="spot-types" aria-label={t.byUse.spotTitle}>
      <h3>{t.byUse.spotTitle}</h3>
      <p className="muted small">{t.byUse.spotIntro}</p>
      {found.map(({ group, types }) => (
        <details key={group.id}>
          <summary>
            {d(group.name)} ({types.length})
          </summary>
          {types.map((type) => (
            <TypeCard key={type.id} type={type} compact />
          ))}
        </details>
      ))}
    </section>
  );
}
