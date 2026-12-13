import { type MaterialSystem, groupBySystem } from "../materialSystems";
import { SystemIcon } from "./SystemIcon";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { ROOMS, type RoomId } from "../house/model";
import { StoreLinks } from "../StoreLinks";
import { Citations, ItemPairings } from "./ItemPairings";
import { BuildupEstimate, FEET, NO_MEASURE, isMeasured } from "./BuildupEstimate";
import { PurchaseLineRow, PurchaseLines } from "./PurchaseList";
import { ItemLine } from "./ItemLine";
import { CopyTextButton, ShareTextButton } from "./CopyListButton";
import { itemsText, purchaseText } from "../purchaseText";
import {
  type Units,
  isAmounts,
  isAnswer,
  isMeasures,
  isNames,
  isUnits,
  readSaved,
  useSavedState,
} from "../saved";
import {
  BOUGHT_KEY,
  clearHouse,
  houseFacts,
  housePlan,
  houseText,
  HOUSE_BEFORE as BEFORE,
  houseTotal,
  itemKey,
  lineKey,
  savedKey,
} from "../plan";
import { type Measure, mergePurchases, purchaseList } from "../quantities";
import { AddAllToCart } from "./AddToCart";
import { useHouseAge } from "../houseAge";
import { lineFromItem, lineFromPurchase } from "../cart";
import {
  type Area,
  type FactKind,
  type HouseAge,
  HOUSE_AGES,
  KNOWLEDGE,
  appliesToHouse,
  areaMaterials,
  fittingBuildups,
  fittingItems,
  citationUrl,
  findItem,
  proceduresFor,
  readOn,
  requirementsFor,
  searchAreas,
  stillHolds,
} from "../knowledge";

const KINDS: readonly FactKind[] = ["who", "permit", "code", "hazard", "waste", "grant"];
/** A kind of fact with more than this many starts folded, so a long page stays short;
 * hazards always start open. */
const FOLD_AFTER = 3;

const roomOf = (area: Area): RoomId | undefined =>
  ROOMS.find((room) => room.id === area.module)?.id;

/** Prints only the house list: the print styles apply while the body carries the class. */
function printHouseList() {
  const marked = "print-house-list";
  document.body.classList.add(marked);
  window.addEventListener("afterprint", () => document.body.classList.remove(marked), {
    once: true,
  });
  window.print();
}

/** Opens the folded fact sections while the page prints, and folds them back after. */
function useUnfoldForPrint() {
  useEffect(() => {
    let folded: HTMLDetailsElement[] = [];
    const unfold = () => {
      folded = [...document.querySelectorAll<HTMLDetailsElement>("details.area-facts")].filter(
        (section) => !section.open,
      );
      for (const section of folded) section.open = true;
    };
    const fold = () => {
      for (const section of folded) section.open = false;
      folded = [];
    };
    window.addEventListener("beforeprint", unfold);
    window.addEventListener("afterprint", fold);
    return () => {
      window.removeEventListener("beforeprint", unfold);
      window.removeEventListener("afterprint", fold);
    };
  }, []);
}

/** "What are we renovating?": every part of the house, and for the chosen one
 * who may do the work, the permit question, the code, hazards, debris, grants, what
 * the work takes (build-ups and items, with retailer searches) and the code
 * rules the app checks. */
export function AreasSheet({
  onPlan,
  onShow3D,
  onClose,
}: {
  /** open the 3D planner of a room */
  onPlan: (room: RoomId) => void;
  /** open a room in 3D with one system of the house shown */
  onShow3D: (room: RoomId, system: MaterialSystem) => void;
  onClose: () => void;
}) {
  const { t, d, language } = useI18n();
  const [chosen, setChosen] = useState<string | null>(null);
  const [answer, setBuilt] = useHouseAge();
  const built: HouseAge = answer ?? "unknown";
  const [query, setQuery] = useState("");
  const [, setCleared] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const area = KNOWLEDGE.areas.find((a) => a.id === chosen);
  const hits = searchAreas(query, d);
  const plans = area ? [] : housePlan();
  const total = houseTotal(plans);
  const before = houseFacts(plans, BEFORE, built);
  const feet = readSaved<Units>("buildwise:units", "metric", isUnits) === "imperial";
  const listed = new Set(plans.map((plan) => plan.area.id));
  const [bought, setBought] = useSavedState<string[]>(BOUGHT_KEY, [], isNames);
  const tick = (key: string) => ({
    checked: bought.includes(key),
    onToggle: () =>
      setBought((all) => (all.includes(key) ? all.filter((k) => k !== key) : [...all, key])),
  });
  const keys = new Set([
    ...total.lines.map(lineKey),
    ...total.counted.map(([item]) => itemKey(item)),
  ]);
  const boughtHere = [...keys].filter((key) => bought.includes(key)).length;

  return (
    <aside className="sheet" aria-labelledby="sheet-title">
      <header>
        <div>
          <p className="sheet-kicker">{area ? t.areasButton : t.house}</p>
          <h1 id="sheet-title">{area ? d(area.name) : t.areasButton}</h1>
        </div>
        <button type="button" className="icon" onClick={onClose} aria-label={t.close}>
          ×
        </button>
      </header>

      {!area && (
        <>
          <p className="muted small">{t.areasIntro}</p>
          <input
            type="search"
            className="area-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.areasSearch}
            aria-label={t.areasSearch}
          />
          {hits.length === 0 && <p className="muted small">{t.areasNoMatch}</p>}
          <ul className="area-list">
            {hits.map(({ area: a, via, fact }) => (
              <li key={a.id}>
                <button type="button" onClick={() => setChosen(a.id)}>
                  <strong>{d(a.name)}</strong>
                  {via !== undefined && <span className="area-via">{via}</span>}
                  {fact !== undefined && <span className="area-via">{t.factKinds[fact]}</span>}
                  <span className={`owner owner-${a.owner}`}>{t.owner[a.owner]}</span>
                  {listed.has(a.id) && <span className="area-listed">{t.inYourList}</span>}
                </button>
              </li>
            ))}
          </ul>
          {plans.length > 0 && (
            <section className="house-list" aria-label={t.houseListTitle}>
              <h2>{t.houseListTitle}</h2>
              <p className="muted small">{t.houseListIntro}</p>
              {boughtHere > 0 && (
                <p className="bought-count">{t.boughtCount(boughtHere, keys.size)}</p>
              )}
              {plans.map((plan) => (
                <div key={plan.area.id}>
                  <h3>
                    <button
                      type="button"
                      className="link-button house-area-link"
                      onClick={() => setChosen(plan.area.id)}
                    >
                      {d(plan.area.name)}
                    </button>
                  </h3>
                  <ul className="purchase-lines">
                    {plan.lines.map((line) => (
                      <PurchaseLineRow
                        key={`${line.quantity.search}-${line.quantity.unit}`}
                        line={line}
                        feet={feet}
                        tick={tick(lineKey(line))}
                      />
                    ))}
                    {plan.counted.map(([item, amount]) => (
                      <ItemLine
                        key={item.id}
                        item={item}
                        amount={amount}
                        picks={{}}
                        feet={feet}
                        tick={tick(itemKey(item))}
                      />
                    ))}
                  </ul>
                </div>
              ))}
              {plans.length > 1 && (
                <div className="house-total">
                  <h3>{t.houseTotalTitle}</h3>
                  <ul className="purchase-lines">
                    {total.lines.map((line) => (
                      <PurchaseLineRow
                        key={`${line.quantity.search}-${line.quantity.unit}`}
                        line={line}
                        feet={feet}
                        tick={tick(lineKey(line))}
                      />
                    ))}
                    {total.counted.map(([item, amount]) => (
                      <ItemLine
                        key={item.id}
                        item={item}
                        amount={amount}
                        picks={{}}
                        feet={feet}
                        tick={tick(itemKey(item))}
                      />
                    ))}
                  </ul>
                </div>
              )}
              <AddAllToCart
                entries={[
                  ...total.lines.map(lineFromPurchase),
                  ...total.counted.map(([item, amount]) => lineFromItem(item, amount, {})),
                ]}
              />
              {before.length > 0 && (
                <div className="house-before">
                  <h3>{t.houseBeforeTitle}</h3>
                  {BEFORE.map((kind) => {
                    const ofKind = before.filter(({ fact }) => fact.kind === kind);
                    if (!ofKind.length) return null;
                    return (
                      <section key={kind} className={`area-facts facts-${kind}`}>
                        <h4>{t.factKinds[kind]}</h4>
                        <ul>
                          {ofKind.map(({ fact, areas }) => (
                            <li key={fact.text}>
                              <span className="fact-areas">
                                {areas.map((a) => d(a.name)).join(", ")}:
                              </span>{" "}
                              {d(fact.text)} <Citations sources={fact.sources} />
                            </li>
                          ))}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              )}
              <CopyTextButton
                label={t.copyHouseList}
                text={houseText(plans, t, d, language, feet, before, new Set(bought))}
              />
              <ShareTextButton
                label={t.shareHouseList}
                title={t.houseListTitle}
                text={houseText(plans, t, d, language, feet, before, new Set(bought))}
              />
              <button type="button" className="link-button" onClick={printHouseList}>
                {t.printHouseList}
              </button>
              {confirming ? (
                <p className="clear-house">
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => {
                      clearHouse();
                      setBought([]);
                      setConfirming(false);
                      setCleared((n) => n + 1);
                    }}
                  >
                    {t.clearHouseConfirm}
                  </button>
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => setConfirming(false)}
                  >
                    {t.keepHouse}
                  </button>
                </p>
              ) : (
                <button type="button" className="link-button" onClick={() => setConfirming(true)}>
                  {t.clearHouse}
                </button>
              )}
            </section>
          )}
        </>
      )}

      {area && (
        <AreaDetails
          key={area.id}
          area={area}
          built={built}
          onBuilt={setBuilt}
          onPlan={onPlan}
          onShow3D={onShow3D}
        />
      )}

      {area && (
        <button type="button" className="link-button" onClick={() => setChosen(null)}>
          ‹ {t.allAreas}
        </button>
      )}
    </aside>
  );
}

function AreaDetails({
  area,
  built,
  onBuilt,
  onPlan,
  onShow3D,
}: {
  area: Area;
  built: HouseAge;
  onBuilt: (age: HouseAge) => void;
  onPlan: (room: RoomId) => void;
  onShow3D: (room: RoomId, system: MaterialSystem) => void;
}) {
  const { t, d, language } = useI18n();
  useUnfoldForPrint();
  const room = roomOf(area);
  const askAge = area.facts.some((fact) => fact.builtBefore !== undefined);
  const facts = area.facts.filter((fact) => appliesToHouse(fact, built) && stillHolds(fact));
  const read = readOn(area.facts.flatMap((fact) => fact.sources));
  const checks = requirementsFor(area.id);
  const procedures = proceduresFor(area.id);
  const materials = areaMaterials(area);
  const choice = area.materials?.choice;
  const [answered, setAnswered] = useSavedState<number | null>(
    savedKey(area.id, "answer"),
    null,
    isAnswer,
  );
  const answer = answered === null ? undefined : choice?.answers[answered];
  const buildups = fittingBuildups(materials.buildups, answer);
  const [measures, setMeasures] = useSavedState<Record<string, Measure>>(
    savedKey(area.id, "measures"),
    {},
    isMeasures,
  );
  const [counts, setCounts] = useSavedState<Record<string, number>>(
    savedKey(area.id, "counts"),
    {},
    isAmounts,
  );
  const [units, setUnits] = useSavedState<Units>("buildwise:units", "metric", isUnits);
  const feet = units === "imperial";
  const entered =
    answered !== null ||
    Object.values(measures).some(isMeasured) ||
    Object.values(counts).some((n) => n > 0);
  const items = fittingItems(materials.items, answer);
  const counted = items.flatMap((item) => {
    const amount = counts[item.id] ?? 0;
    return amount > 0 ? [[item, amount] as const] : [];
  });
  const sized = buildups.filter((buildup) => isMeasured(measures[buildup.id]));
  const total = mergePurchases(
    sized.map((buildup) => purchaseList(buildup, measures[buildup.id] ?? NO_MEASURE)),
  );
  return (
    <>
      <p>{d(area.summary)}</p>
      <p className={`owner owner-${area.owner}`}>{t.owner[area.owner]}</p>
      {askAge && (
        <label className="house-age">
          <span>{t.builtWhen}</span>
          <select value={built} onChange={(e) => onBuilt(e.target.value as HouseAge)}>
            {HOUSE_AGES.map((age) => (
              <option key={age} value={age}>
                {t.houseAges[age]}
              </option>
            ))}
          </select>
        </label>
      )}
      {KINDS.map((kind) => {
        const ofKind = facts.filter((fact) => fact.kind === kind);
        if (!ofKind.length) return null;
        return (
          <details
            key={kind}
            className={`area-facts facts-${kind}`}
            open={kind === "hazard" || ofKind.length <= FOLD_AFTER}
          >
            <summary>
              <h2>{t.factKinds[kind]}</h2>
              <span className="fact-count">{ofKind.length}</span>
            </summary>
            <ul>
              {ofKind.map((fact) => (
                <li key={fact.text}>
                  {d(fact.text)} <Citations sources={fact.sources} />
                </li>
              ))}
            </ul>
          </details>
        );
      })}
      {procedures.length > 0 && (
        <section className="area-procedures">
          <h2>{t.proceduresTitle}</h2>
          {procedures.map((procedure) => (
            <details key={procedure.id} className="procedure">
              <summary>
                <span className={`procedure-kind kind-${procedure.kind}`}>
                  {t.procedureKinds[procedure.kind]}
                </span>{" "}
                {d(procedure.title)}
              </summary>
              <ol>
                {procedure.steps.map((step) => (
                  <li key={step}>{d(step)}</li>
                ))}
              </ol>
              {procedure.items.length > 0 && (
                <p className="muted small">
                  {t.procedureMaterials}{" "}
                  {procedure.items
                    .map((id) => findItem(id)?.name)
                    .filter((name): name is string => name !== undefined)
                    .map((name) => d(name))
                    .join(", ")}
                </p>
              )}
            </details>
          ))}
          <p className="muted small">{t.proceduresNote}</p>
        </section>
      )}
      {materials.items.length > 0 && (
        <section className="area-materials">
          <h2>{t.needTitle}</h2>
          {choice && (
            <fieldset className="material-choice">
              <legend>{d(choice.question)}</legend>
              {choice.answers.map((option, index) => (
                <label key={option.label}>
                  <input
                    type="radio"
                    name={`choice-${area.id}`}
                    checked={answered === index}
                    onChange={() => setAnswered(index)}
                  />
                  {d(option.label)}
                </label>
              ))}
              {answer?.note && <p className="choice-note">{d(answer.note)}</p>}
            </fieldset>
          )}
          <fieldset className="material-choice units-choice">
            <legend>{t.unitsLabel}</legend>
            {(["metric", "imperial"] as const).map((option) => (
              <label key={option}>
                <input
                  type="radio"
                  name={`units-${area.id}`}
                  checked={units === option}
                  onChange={() => setUnits(option)}
                />
                {t.unitsNames[option]}
              </label>
            ))}
          </fieldset>
          {buildups.length > 0 && (
            <>
              <h3>{t.buildupsTitle}</h3>
              <ul className="area-buildups">
                {buildups.map((buildup) => (
                  <li key={buildup.id}>
                    <details>
                      <summary>{d(buildup.title)}</summary>
                      <p className="muted small">{d(buildup.summary)}</p>
                      <ol className="area-layers">
                        {[...buildup.layers].reverse().map((layer, index) => (
                          <li key={index}>
                            <span className="layer-role">{t.roles[layer.role]}</span>{" "}
                            {d(layer.label)}
                            {layer.material && <> · {d(layer.material)}</>}
                          </li>
                        ))}
                      </ol>
                      <BuildupEstimate
                        units={units}
                        buildup={buildup}
                        measure={measures[buildup.id] ?? NO_MEASURE}
                        onMeasure={(measure) =>
                          setMeasures((all) => ({ ...all, [buildup.id]: measure }))
                        }
                      />
                    </details>
                  </li>
                ))}
              </ul>
              {sized.length > 1 && (
                <PurchaseLines title={t.areaTotalTitle} lines={total} feet={feet} />
              )}
            </>
          )}
          {items.length > 0 && (
            <>
              <h3>{t.itemsTitle}</h3>
              <p className="muted small">{t.itemCountIntro}</p>
              <p className="muted small">{t.systemsIntro}</p>
              {groupBySystem(items).map(({ system, items: group }) => (
                <section
                  key={system.id}
                  className="system-group"
                  aria-label={t.materialSystems[system.id]}
                >
                  <h4 className="system-head">
                    <SystemIcon system={system.id} color={system.color} />
                    <span>{t.materialSystems[system.id]}</span>
                    {room && (system.pipes || system.framing) && (
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => onShow3D(room, system.id)}
                      >
                        {t.showIn3D}
                      </button>
                    )}
                  </h4>
                  <ul className="purchase-lines">
                    {group.map((item) => {
                      const length = item.measure === "length";
                      const factor = length && units === "imperial" ? FEET.perimeter : 1;
                      const shown = Number(((counts[item.id] ?? 0) * factor).toFixed(2));
                      return (
                        <li
                          key={item.id}
                          className="purchase-line system-line"
                          style={{ borderInlineStartColor: system.color }}
                        >
                          <span className="purchase-name">
                            <SystemIcon system={system.id} color={system.color} />
                            {d(item.name)}
                          </span>
                          {item.use && (
                            <span className="item-use small">
                              <strong>{t.whereUsed}:</strong> {d(item.use)}
                            </span>
                          )}
                          <span className="muted small">{d(item.summary)}</span>
                          <label className="item-count">
                            <input
                              type="number"
                              min={0}
                              step={length && factor === 1 ? 0.1 : 1}
                              inputMode="decimal"
                              value={shown > 0 ? shown : ""}
                              aria-label={t.itemCountLabel(d(item.name))}
                              onChange={(e) => {
                                const amount = Number(e.target.value);
                                setCounts((all) => ({
                                  ...all,
                                  [item.id]:
                                    Number.isFinite(amount) && amount > 0 ? amount / factor : 0,
                                }));
                              }}
                            />
                            <span>
                              {length ? (factor === 1 ? t.units.m : t.feetShort) : t.units.pcs}
                            </span>
                          </label>
                          <StoreLinks query={item.search} label={t.findIn(d(item.name))} />
                          <ItemPairings item={item.id} folded />
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </>
          )}
          {counted.length > 0 && (
            <section className="item-list">
              <h3>{t.itemListTitle}</h3>
              <ul className="purchase-lines">
                {counted.map(([item, amount]) => (
                  <ItemLine key={item.id} item={item} amount={amount} picks={{}} feet={feet} />
                ))}
              </ul>
              <CopyTextButton text={itemsText(counted, t, d, language, feet)} />
            </section>
          )}
          {sized.length > 0 && counted.length > 0 && (
            <CopyTextButton
              label={t.copyEverything}
              text={`${purchaseText(total, t, d, language, feet)}\n${itemsText(counted, t, d, language, feet)}`}
            />
          )}
        </section>
      )}
      {entered && (
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setAnswered(null);
            setMeasures({});
            setCounts({});
          }}
        >
          {t.clearArea}
        </button>
      )}
      {checks.length > 0 && (
        <section className="area-facts facts-checks">
          <h2>{t.checksTitle}</h2>
          <ul>
            {checks.map((req) => (
              <li key={req.id}>
                {d(req.text)}{" "}
                <a
                  className="citation"
                  href={citationUrl(req)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {req.id}, {t.page(req.page)}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {room ? (
        <button type="button" className="primary" onClick={() => onPlan(room)}>
          {t.planIn3D}
        </button>
      ) : (
        <p className="placeholder">{t.inDevelopment}</p>
      )}
      {read !== undefined && (
        <p className="muted small">
          {t.pagesReadOn(
            new Date(`${read}T12:00:00`).toLocaleDateString(language, { dateStyle: "long" }),
          )}
        </p>
      )}
      <p className="muted small">{t.areasNote}</p>
    </>
  );
}
