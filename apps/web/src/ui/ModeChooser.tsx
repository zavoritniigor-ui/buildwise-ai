import { useState } from "react";
import { useI18n } from "../i18n";
import { HOUSE_AGES, type HouseAge } from "../knowledge";
import { MODES, type Mode } from "../mode";

/**
 * The start menu, asked on the first visit: a tradesperson or someone planning
 * a first renovation, then when the house was built, which decides the layers
 * the app shows inside its walls, floors and roof. Only the questions not yet
 * answered are asked.
 */
export function ModeChooser({
  askMode,
  askYear,
  onDone,
}: {
  askMode: boolean;
  askYear: boolean;
  onDone: (answers: { mode?: Mode; built?: HouseAge }) => void;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode | undefined>(undefined);
  const onYear = !askMode || mode !== undefined;
  if (onYear && askYear) {
    return (
      <div className="mode-backdrop">
        <section
          className="mode-chooser"
          role="dialog"
          aria-modal="true"
          aria-labelledby="year-title"
        >
          <h1 id="year-title">{t.builtWhen}</h1>
          <p className="muted small">{t.builtIntro}</p>
          <div className="mode-options">
            {HOUSE_AGES.map((age) => (
              <button key={age} type="button" onClick={() => onDone({ mode, built: age })}>
                <strong>{t.houseAges[age]}</strong>
              </button>
            ))}
          </div>
          <p className="muted small">{t.builtLater}</p>
        </section>
      </div>
    );
  }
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
          {MODES.map((choice) => (
            <button
              key={choice}
              type="button"
              onClick={() => (askYear ? setMode(choice) : onDone({ mode: choice }))}
            >
              <strong>{t.modeChoices[choice]}</strong>
              <span>{t.modeNotes[choice]}</span>
            </button>
          ))}
        </div>
        <p className="muted small">{t.modeIntro}</p>
      </section>
    </div>
  );
}
