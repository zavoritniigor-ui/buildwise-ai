import { useState } from "react";
import { type RoomSize, areas } from "../calculator";
import { useI18n } from "../i18n";
import type { ProductPicks } from "../knowledge";
import {
  PROJECTS_KEY,
  type Projects,
  addProject,
  currentProject,
  isProjects,
  newProject,
  removeCurrent,
  updateCurrent,
} from "../projects";
import { useSavedState } from "../saved";
import { BudgetSection } from "./BudgetSection";
import { RoomLists } from "./RoomLists";

type SizeField = Exclude<keyof RoomSize, "notch">;

const DEFAULT_NOTCH = { length: 0.9, width: 0.8 };

/**
 * The person's own bathroom: their sizes (an L-shaped room included), the
 * technology for each surface, what it all needs and what it costs, kept as
 * named projects in the browser and printable as a PDF with the budget.
 */
export function MyBathroomSheet({
  picks,
  onPick,
  onClose,
}: {
  picks: ProductPicks;
  onPick: (slot: string, product: string) => void;
  onClose: () => void;
}) {
  const { t, language } = useI18n();
  const [blank] = useState(() => blankProjects(t.defaultProjectName(1)));
  const [projects, setProjects] = useSavedState<Projects>(PROJECTS_KEY, blank, isProjects);
  const project = currentProject(projects);
  const { size } = project;
  const fmt = (n: number) => n.toLocaleString(language, { maximumFractionDigits: 2 });
  const a = areas(size);
  const setSize = (next: RoomSize) => setProjects((p) => updateCurrent(p, { size: next }));
  const updated = new Date(project.updatedAt).toLocaleString(language, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const number = (label: string, value: number, step: number, onValue: (n: number) => void) => (
    <label className="calc-field">
      <span>{label}</span>
      <input
        type="number"
        min={0}
        step={step}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n) && n >= 0) onValue(n);
        }}
      />
    </label>
  );
  const field = (key: SizeField, label: string, step: number) =>
    number(label, size[key], step, (n) => setSize({ ...size, [key]: n }));

  return (
    <aside className="sheet calculator print-area" aria-labelledby="sheet-title">
      <header>
        <div>
          <p className="sheet-kicker">BuildWise · {t.myBathroom}</p>
          <h1 id="sheet-title">{project.name || t.myBathroom}</h1>
        </div>
        <button type="button" className="icon no-print" onClick={onClose} aria-label={t.close}>
          ×
        </button>
      </header>
      <p className="muted small">{t.projectSaved(updated)}</p>

      <div className="no-print">
        <label className="calc-field calc-wide">
          <span>{t.projectLabel}</span>
          <select
            value={project.id}
            onChange={(e) => {
              const current = e.target.value;
              setProjects((p) => ({ ...p, current }));
            }}
          >
            {projects.list.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name || t.myBathroom}
              </option>
            ))}
          </select>
        </label>
        <label className="calc-field calc-wide">
          <span>{t.projectName}</span>
          <input
            type="text"
            value={project.name}
            onChange={(e) => {
              const name = e.target.value;
              setProjects((p) => updateCurrent(p, { name }));
            }}
          />
        </label>
        <div className="project-actions">
          <button
            type="button"
            className="calc-button"
            onClick={() =>
              setProjects((p) => addProject(p, newProject(t.defaultProjectName(p.list.length + 1))))
            }
          >
            {t.newProject}
          </button>
          {projects.list.length > 1 && (
            <button
              type="button"
              className="calc-button"
              onClick={() => setProjects((p) => removeCurrent(p))}
            >
              {t.deleteProject}
            </button>
          )}
        </div>
      </div>

      <fieldset className="technology">
        <legend>{t.shapeLabel}</legend>
        <label>
          <input
            type="radio"
            name="bathroom-shape"
            checked={!size.notch}
            onChange={() => setSize(withoutNotch(size))}
          />
          <span>{t.shapes.rectangle}</span>
        </label>
        <label>
          <input
            type="radio"
            name="bathroom-shape"
            checked={!!size.notch}
            onChange={() => setSize({ ...size, notch: DEFAULT_NOTCH })}
          />
          <span>{t.shapes.l}</span>
        </label>
      </fieldset>
      <div className="calc-grid">
        {field("length", t.lengthM, 0.1)}
        {field("width", t.widthM, 0.1)}
        {size.notch && (
          <>
            {number(t.notchLengthM, size.notch.length, 0.1, (n) =>
              setSize({ ...size, notch: { width: size.notch?.width ?? 0, length: n } }),
            )}
            {number(t.notchWidthM, size.notch.width, 0.1, (n) =>
              setSize({ ...size, notch: { length: size.notch?.length ?? 0, width: n } }),
            )}
          </>
        )}
        {field("height", t.heightM, 0.1)}
        {field("doors", t.doorsN, 1)}
        {field("windows", t.windowsN, 1)}
      </div>
      {size.notch && <p className="muted small">{t.notchNote}</p>}
      <p className="sheet-area">{t.calcAreas(fmt(a.floor), fmt(a.walls), fmt(a.ceiling))}</p>
      <p className="muted small">{t.openingsNote}</p>

      <RoomLists
        type="bathroom"
        size={size}
        chosen={project.chosen}
        onChoose={(surface, id) =>
          setProjects((p) =>
            updateCurrent(p, { chosen: { ...currentProject(p).chosen, [surface]: id } }),
          )
        }
        picks={picks}
        onPick={onPick}
      />

      <BudgetSection
        type="bathroom"
        size={size}
        chosen={project.chosen}
        picks={picks}
        labour={project.labour ?? 0}
        onLabour={(labour) => setProjects((p) => updateCurrent(p, { labour }))}
      />

      <p className="muted small">{t.printDisclaimer}</p>
      <div className="no-print">
        <button type="button" className="calc-button" onClick={printProject}>
          {t.printPdf}
        </button>
        <p className="muted small">{t.printNote}</p>
      </div>
    </aside>
  );
}

/** Prints only this sheet: the print styles apply while the body carries the class. */
function printProject() {
  const marked = "print-bathroom";
  document.body.classList.add(marked);
  window.addEventListener("afterprint", () => document.body.classList.remove(marked), {
    once: true,
  });
  window.print();
}

function blankProjects(name: string): Projects {
  const first = newProject(name);
  return { current: first.id, list: [first] };
}

function withoutNotch(size: RoomSize): RoomSize {
  const next = { ...size };
  delete next.notch;
  return next;
}
