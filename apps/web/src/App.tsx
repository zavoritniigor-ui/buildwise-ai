import { type PipeSystem, systemStyle } from "./materialSystems";
import { Suspense, lazy, useState } from "react";
import { isTexts, useSavedState } from "./saved";
import { LANGUAGES, type Language, useI18n } from "./i18n";
import { type LevelId, ROOMS, type RoomId, type SurfaceId, findRoom, roomsOn } from "./house/model";

import PlanView from "./house/PlanView";
import { supportsWebGL } from "./house/webgl";

import { AreasSheet } from "./ui/AreasSheet";
import { CalculatorSheet } from "./ui/CalculatorSheet";
import { MyBathroomSheet } from "./ui/MyBathroomSheet";
import { InventorySheet } from "./ui/InventorySheet";
import { CartSheet } from "./ui/CartSheet";
import { ApplicationsSheet } from "./ui/ApplicationsSheet";
import { CartButton, CartProvider } from "./ui/CartContext";
import { ItemSheet, type Selection } from "./ui/ItemSheet";
import { SurfaceSheet } from "./ui/SurfaceSheet";
import { SystemsLegend } from "./ui/SystemsLegend";
import { FrameLegend } from "./ui/FrameLegend";
import { ModeChooser } from "./ui/ModeChooser";
import { GuideSheet } from "./ui/GuideSheet";
import { MODES, MODE_KEY, type Mode, isMode } from "./mode";
import { useHouseAge } from "./houseAge";
import { HEATINGS, type Heating } from "./heating";
import { useHeating } from "./useHeating";
import { HOUSE_AGES, type HouseAge, findItem } from "./knowledge";

const HouseScene = lazy(() => import("./house/HouseScene"));
const has3D = supportsWebGL();

/** The storeys, top to bottom as they stand, then the outside. */
const LEVEL_ORDER: readonly LevelId[] = ["attic", "ground", "basement", "outside"];

/** The app, with the cart every shopping list can add to. */
export function App() {
  return (
    <CartProvider>
      <House />
    </CartProvider>
  );
}

function House() {
  const { t, d, language, setLanguage } = useI18n();
  /** the storey shown on the plan */
  const [level, setLevel] = useState<LevelId>("ground");
  /** the whole storey is shown in 3D rather than as a plan */
  const [floor3D, setFloor3D] = useState(false);
  const [room, setRoom] = useState<RoomId | null>(null);
  const [surface, setSurface] = useState<SurfaceId | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [listing, setListing] = useState(false);
  const [xray, setXray] = useState(false);
  /** the framing view, which replaces the pipe view while it is on */
  const [framing, setFraming] = useState(false);
  /** the pipe view shows only these systems, as picked from a materials list */
  const [onlyPipes, setOnlyPipes] = useState<readonly PipeSystem[] | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [bathing, setBathing] = useState(false);
  const [carting, setCarting] = useState(false);
  /** the materials-by-use panel is open */
  const [byUse, setByUse] = useState(false);
  /** the "What are we renovating?" panel is open */
  const [exploring, setExploring] = useState(false);
  /** the beginner's step-by-step guide is open */
  const [guiding, setGuiding] = useState(false);
  /** another panel covers the room's sheets */
  const covered = calculating || exploring || carting || guiding || bathing || byUse;
  /** tradesperson or beginner, chosen on the first visit; null until then */
  const [mode, setMode] = useSavedState<Mode | null>(MODE_KEY, null, isMode);
  const pro = mode === "pro";
  const [built, setBuilt] = useHouseAge();
  /** how the house is heated: the furnace, baseboards or both */
  const [heating, setHeating] = useHeating();
  /** the product picked per slot, shared by every surface and list */
  const [picks, setPicks] = useSavedState<Record<string, string>>(
    "buildwise:planner:picks",
    {},
    isTexts,
  );
  const pick = (slot: string, product: string) => setPicks((p) => ({ ...p, [slot]: product }));
  /** the technology picked per "room.surface" */
  const [choices, setChoices] = useSavedState<Record<string, string>>(
    "buildwise:planner:choices",
    {},
    isTexts,
  );

  const selectRoom = (next: RoomId | null) => {
    if (next) setLevel(findRoom(next).level);
    setRoom(next);
    setSurface(null);
    setSelection(null);
    setListing(false);
  };
  const selectSurface = (next: SurfaceId | null) => {
    setSurface(next);
    setSelection(null);
    setListing(false);
  };
  const selectItem = (next: Selection) => {
    setLevel(findRoom(next.room).level);
    setRoom(next.room);
    setSurface(null);
    setSelection(next);
    setListing(false);
  };
  const itemName = selection && findItem(selection.item)?.name;
  const leaf = surface ? t.surfaces[surface] : itemName ? d(itemName) : null;

  return (
    <div className="app">
      <Suspense fallback={<div className="scene-loading" aria-hidden="true" />}>
        <div className="scene">
          {/* the house opens on the plan; a room, or the whole storey on request, opens in 3D */}
          {has3D && (room || floor3D) ? (
            <HouseScene
              level={level}
              room={room}
              surface={surface}
              selected={selection?.object ?? null}
              xray={xray && !framing}
              framing={framing}
              newFrame={built === "new"}
              heating={heating}
              only={onlyPipes}
              onRoom={selectRoom}
              onSurface={selectSurface}
              onItem={selectItem}
            />
          ) : (
            <PlanView
              level={level}
              room={room}
              surface={surface}
              selected={null}
              onRoom={selectRoom}
              onSurface={selectSurface}
              onItem={selectItem}
            />
          )}
        </div>
      </Suspense>
      {has3D && (room || floor3D) && xray && !framing && <SystemsLegend only={onlyPipes} />}
      {has3D && (room || floor3D) && framing && built === "new" && <FrameLegend />}

      <header className="topbar">
        <div className="brand">
          <strong>BuildWise</strong>
          <span>{t.tagline}</span>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="calc-button"
            aria-expanded={bathing}
            onClick={() => {
              setBathing((open) => !open);
              setExploring(false);
              setByUse(false);
              setCalculating(false);
              setCarting(false);
              setGuiding(false);
            }}
          >
            {t.myBathroom}
          </button>
          {mode === "beginner" && (
            <button
              type="button"
              className="calc-button"
              aria-expanded={guiding}
              onClick={() => {
                setGuiding((open) => !open);
                setExploring(false);
                setByUse(false);
                setCalculating(false);
                setCarting(false);
                setBathing(false);
              }}
            >
              {t.guideButton}
            </button>
          )}
          <button
            type="button"
            className="calc-button"
            aria-expanded={exploring}
            onClick={() => {
              setExploring((open) => !open);
              setByUse(false);
              setCalculating(false);
              setCarting(false);
              setGuiding(false);
              setBathing(false);
            }}
          >
            {t.areasButton}
          </button>
          <button
            type="button"
            className="calc-button"
            aria-expanded={byUse}
            onClick={() => {
              setByUse((open) => !open);
              setExploring(false);
              setCalculating(false);
              setCarting(false);
              setGuiding(false);
              setBathing(false);
            }}
          >
            {t.byUse.button}
          </button>
          <button
            type="button"
            className="calc-button"
            aria-expanded={calculating}
            onClick={() => {
              setCalculating((open) => !open);
              setExploring(false);
              setByUse(false);
              setCarting(false);
              setGuiding(false);
              setBathing(false);
            }}
          >
            {t.calculator}
          </button>
          <CartButton
            open={carting}
            onToggle={() => {
              setCarting((open) => !open);
              setExploring(false);
              setByUse(false);
              setCalculating(false);
              setGuiding(false);
              setBathing(false);
            }}
          />
          {mode && (
            <label className="language">
              <span className="visually-hidden">{t.modeLabel}</span>
              <select
                aria-label={t.modeLabel}
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value as Mode);
                  setGuiding(false);
                }}
              >
                {MODES.map((m) => (
                  <option key={m} value={m}>
                    {t.modes[m]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {built !== null && (
            <label className="language">
              <span className="visually-hidden">{t.builtLabel}</span>
              <select
                aria-label={t.builtLabel}
                value={built}
                onChange={(e) => setBuilt(e.target.value as HouseAge)}
              >
                {HOUSE_AGES.map((age) => (
                  <option key={age} value={age}>
                    {t.houseAges[age]}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="language">
            <span className="visually-hidden">{t.heatingLabel}</span>
            <select
              aria-label={t.heatingLabel}
              value={heating}
              onChange={(e) => setHeating(e.target.value as Heating)}
            >
              {HEATINGS.map((h) => (
                <option key={h} value={h}>
                  {t.heatings[h]}
                </option>
              ))}
            </select>
          </label>
          <label className="language">
            <span className="visually-hidden">{t.language}</span>
            <select value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <nav className="crumbs" aria-label={t.house}>
        <button
          type="button"
          onClick={() => selectRoom(null)}
          aria-current={room ? undefined : "page"}
        >
          {t.house}
        </button>
        {room && (
          <>
            <span aria-hidden="true">›</span>
            <button
              type="button"
              onClick={() => selectSurface(null)}
              aria-current={leaf ? undefined : "page"}
            >
              {t.rooms[room]}
            </button>
          </>
        )}
        {room && leaf && (
          <>
            <span aria-hidden="true">›</span>
            <span aria-current="page">{leaf}</span>
          </>
        )}
      </nav>

      {!room && !covered && (
        <div className="levels" role="group" aria-label={t.levelsLabel}>
          {LEVEL_ORDER.filter((l) => roomsOn(l).length > 0).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={l === level}
              onClick={() => {
                setLevel(l);
                setListing(false);
              }}
            >
              {t.levels[l]}
            </button>
          ))}
        </div>
      )}

      {!leaf && !pro && (
        <p className="hint" role="status">
          {room ? t.chooseSurface : has3D && !floor3D ? t.tapRoom : t.chooseRoom}
        </p>
      )}

      {!leaf && (
        <div className="surface-picker" role="group" aria-label={room ? t.chooseSurface : t.house}>
          {room &&
            findRoom(room).surfaces.map((s) => (
              <button key={s} type="button" onClick={() => selectSurface(s)}>
                {t.surfaces[s]}
              </button>
            ))}
          {has3D && !room && (
            <button
              type="button"
              className="list-button"
              aria-pressed={floor3D}
              onClick={() => setFloor3D((on) => !on)}
            >
              {floor3D ? t.planView : t.wholeFloor3D}
            </button>
          )}
          {has3D && (room || floor3D) && (
            <button
              type="button"
              className="list-button"
              aria-pressed={xray && !framing}
              onClick={() => {
                setXray(framing || !xray);
                setFraming(false);
                setOnlyPipes(null);
              }}
            >
              {t.showPipes}
            </button>
          )}
          {has3D && (room || floor3D) && (
            <button
              type="button"
              className="list-button"
              aria-pressed={framing}
              onClick={() => {
                setFraming((on) => !on);
                setXray(false);
                setOnlyPipes(null);
              }}
            >
              {t.showFraming}
            </button>
          )}
          <button
            type="button"
            className="list-button"
            aria-expanded={listing}
            onClick={() => setListing((open) => !open)}
          >
            {room ? t.roomList : t.houseList}
          </button>
        </div>
      )}

      {listing && !leaf && !covered && (
        <InventorySheet
          rooms={room ? [room] : ROOMS.map((r) => r.id)}
          title={room ? t.roomList : t.houseList}
          kicker={room ? t.rooms[room] : t.house}
          choices={choices}
          picks={picks}
          onPick={pick}
          onClose={() => setListing(false)}
        />
      )}

      {room && surface && !covered && (
        <SurfaceSheet
          room={room}
          surface={surface}
          chosen={choices[`${room}.${surface}`]}
          onChoose={(id) => setChoices((c) => ({ ...c, [`${room}.${surface}`]: id }))}
          picks={picks}
          onPick={pick}
          listFirst={pro}
          onClose={() => selectSurface(null)}
        />
      )}

      {selection && !covered && (
        <ItemSheet selection={selection} onClose={() => setSelection(null)} />
      )}

      {exploring && (
        <AreasSheet
          onPlan={(next) => {
            setExploring(false);
            selectRoom(next);
          }}
          onShow3D={(next, system) => {
            const style = systemStyle(system);
            setExploring(false);
            selectRoom(next);
            setFraming(!!style.framing);
            setXray(!!style.pipes);
            setOnlyPipes(style.pipes ?? null);
          }}
          onClose={() => setExploring(false)}
        />
      )}

      {calculating && (
        <CalculatorSheet picks={picks} onPick={pick} onClose={() => setCalculating(false)} />
      )}

      {bathing && <MyBathroomSheet picks={picks} onPick={pick} onClose={() => setBathing(false)} />}

      {carting && <CartSheet onClose={() => setCarting(false)} />}

      {byUse && <ApplicationsSheet onClose={() => setByUse(false)} />}

      {guiding && (
        <GuideSheet
          choices={choices}
          onChoose={(key, buildup) => setChoices((c) => ({ ...c, [key]: buildup }))}
          picks={picks}
          onPick={pick}
          onClose={() => setGuiding(false)}
        />
      )}

      {(mode === null || built === null) && (
        <ModeChooser
          askMode={mode === null}
          askYear={built === null}
          onDone={(answers) => {
            if (answers.built) setBuilt(answers.built);
            if (answers.mode) {
              setMode(answers.mode);
              setGuiding(answers.mode === "beginner");
            }
          }}
        />
      )}
    </div>
  );
}
