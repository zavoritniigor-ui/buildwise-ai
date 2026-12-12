import { useI18n } from "../i18n";
import { MODES, type Mode } from "../mode";

/** Asked on the first visit: a tradesperson or someone planning a first renovation. */
export function ModeChooser({ onChoose }: { onChoose: (mode: Mode) => void }) {
  const { t } = useI18n();
  return (
    <div className="mode-backdrop">
      <section
        className="mode-chooser"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mode-title"
      >
        <h1 id="mode-title">{t.modeTitle}</h1>
        <div className="mode-options">
          {MODES.map((mode) => (
            <button key={mode} type="button" onClick={() => onChoose(mode)}>
              <strong>{t.modeChoices[mode]}</strong>
              <span>{t.modeNotes[mode]}</span>
            </button>
          ))}
        </div>
        <p className="muted small">{t.modeIntro}</p>
      </section>
    </div>
  );
}
