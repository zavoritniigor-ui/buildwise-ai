import { expect, test } from "vitest";
import { ROOMS } from "./house/model";
import {
  KNOWLEDGE,
  findItem,
  proceduresFor,
  appliesToHouse,
  stillHolds,
  today,
  areaMaterials,
  fittingBuildups,
  fittingItems,
  readOn,
  searchAreas,
  sourceOf,
} from "./knowledge";

test("the whole house is offered, the bathroom first", () => {
  expect(KNOWLEDGE.areas).toHaveLength(12);
  expect(KNOWLEDGE.areas[0]?.id).toBe("bathroom");
});

test("every fact links to the page it was read from", () => {
  for (const area of KNOWLEDGE.areas) {
    for (const fact of area.facts) {
      expect(fact.sources.length).toBeGreaterThan(0);
      for (const id of fact.sources) expect(sourceOf(id).url).toMatch(/^https:\/\//);
    }
  }
});

test("a planner is always a room of the 3D house", () => {
  const rooms: string[] = ROOMS.map((r) => r.id);
  for (const area of KNOWLEDGE.areas) {
    if (area.module !== undefined) expect(rooms).toContain(area.module);
  }
});

test("asbestos warnings hide only for houses built in 1990 or later", () => {
  const warning = KNOWLEDGE.areas.flatMap((a) => a.facts).find((f) => f.builtBefore !== undefined);
  expect(warning).toBeDefined();
  if (!warning) return;
  expect(appliesToHouse(warning, "unknown")).toBe(true);
  expect(appliesToHouse(warning, "from1970")).toBe(true);
  expect(appliesToHouse(warning, "after1990")).toBe(false);
});

test("the lead water line warning hides for houses built in 1970 or later", () => {
  const lead = KNOWLEDGE.areas
    .flatMap((a) => a.facts)
    .find((f) => f.sources.includes("mtl-spot-lead-line"));
  expect(lead).toBeDefined();
  if (!lead) return;
  expect(appliesToHouse(lead, "unknown")).toBe(true);
  expect(appliesToHouse(lead, "before1960")).toBe(true);
  expect(appliesToHouse(lead, "from1960")).toBe(true);
  expect(appliesToHouse(lead, "from1970")).toBe(false);
  expect(appliesToHouse(lead, "after1990")).toBe(false);
});

test("every area's materials are build-ups and items of the knowledge base", () => {
  for (const area of KNOWLEDGE.areas) {
    const { buildups, items } = areaMaterials(area);
    expect(buildups.length).toBe(area.materials?.buildups.length ?? 0);
    expect(items.length).toBe(area.materials?.items.length ?? 0);
  }
});

test("the kitchen takes cabinets, a counter, a sink and a range hood", () => {
  const kitchen = KNOWLEDGE.areas.find((a) => a.id === "kitchen");
  expect(kitchen?.module).toBe("kitchen");
  const ids = kitchen ? areaMaterials(kitchen).items.map((i) => i.id) : [];
  for (const id of ["base_cabinet", "countertop", "kitchen_sink", "range_hood"])
    expect(ids).toContain(id);
});

test("every part of the house, the roof and the yard included, lists something to buy", () => {
  for (const area of KNOWLEDGE.areas) expect(areaMaterials(area).items.length).toBeGreaterThan(0);
  const roof = KNOWLEDGE.areas.find((a) => a.id === "attic-roof");
  const ids = roof ? areaMaterials(roof).items.map((i) => i.id) : [];
  for (const id of ["loose_fill_insulation", "rafter_vent", "asphalt_shingle"])
    expect(ids).toContain(id);
});

test("an area's question picks the build-ups that fit the job", () => {
  const attic = KNOWLEDGE.areas.find((a) => a.id === "attic-roof");
  const choice = attic?.materials?.choice;
  if (!attic || !choice) throw new Error("the attic asks what is being redone");
  const all = areaMaterials(attic).buildups;
  expect(fittingBuildups(all).map((b) => b.id)).toEqual(["attic-floor-loose-fill", "asphalt-roof"]);
  const roof = choice.answers.find((a) => a.label === "The roof covering");
  expect(fittingBuildups(all, roof).map((b) => b.id)).toEqual(["asphalt-roof"]);
});

test("every answer picks something, and only its area's own build-ups and items", () => {
  for (const area of KNOWLEDGE.areas) {
    const buildups = area.materials?.buildups ?? [];
    const items = area.materials?.items ?? [];
    const materials = areaMaterials(area);
    for (const answer of area.materials?.choice?.answers ?? []) {
      const kept =
        fittingBuildups(materials.buildups, answer).length +
        fittingItems(materials.items, answer).length;
      expect(kept).toBeGreaterThan(0);
      for (const id of answer.buildups ?? []) expect(buildups).toContain(id);
      for (const id of answer.items ?? []) expect(items).toContain(id);
    }
  }
});

test("the plumbing question splits the water supply from the drains", () => {
  const plumbing = KNOWLEDGE.areas.find((a) => a.id === "plumbing");
  if (!plumbing) throw new Error("no plumbing");
  const { items } = areaMaterials(plumbing);
  const [supply, drains] = plumbing.materials?.choice?.answers ?? [];
  const ids = (answer?: { items?: string[] }) => fittingItems(items, answer).map((i) => i.id);
  expect(ids(supply)).toContain("pex_pipe_1_2");
  expect(ids(supply)).not.toContain("abs_pipe_3");
  expect(ids(drains)).toContain("p_trap");
  expect(ids(undefined)).toHaveLength(items.length);
});

const inLanguage = (language: "uk" | "fr") => (text: string) =>
  KNOWLEDGE.translations[language]?.[text] ?? text;
const english = (text: string) => text;

test("an empty search offers every part of the house", () => {
  expect(searchAreas("  ", english)).toHaveLength(KNOWLEDGE.areas.length);
});

test("a search finds the part of the house by what the work takes", () => {
  expect(searchAreas("shower", english)).toEqual([
    { area: expect.objectContaining({ id: "bathroom" }), via: "Curbless shower floor" },
  ]);
  expect(searchAreas("deck screws", english).map((hit) => hit.area.id)).toEqual(["porches-yard"]);
  expect(searchAreas("xyzzy", english)).toEqual([]);
});

test("a search works in the person's language, whatever the case and accents", () => {
  expect(searchAreas("тераса", inLanguage("uk"))[0]?.via).toBe(
    "Дерев'яна тераса на бетонних опорах",
  );
  expect(searchAreas("TERRASSE", inLanguage("fr")).map((hit) => hit.area.id)).toEqual([
    "porches-yard",
  ]);
  expect(searchAreas("beton", inLanguage("fr")).length).toBeGreaterThan(0);
});

test("the outside walls keep only the siding being put up", () => {
  const walls = KNOWLEDGE.areas.find((a) => a.id === "exterior-walls");
  if (!walls) throw new Error("no exterior walls");
  const { items, buildups } = areaMaterials(walls);
  const [vinyl, fibre] = walls.materials?.choice?.answers ?? [];
  const ids = (answer?: { items?: string[] }) => fittingItems(items, answer).map((i) => i.id);
  expect(ids(vinyl)).toContain("vinyl_siding");
  expect(ids(vinyl)).not.toContain("fibre_cement_siding");
  expect(ids(fibre)).toContain("fibre_cement_siding");
  expect(ids(fibre)).toContain("housewrap");
  expect(fittingBuildups(buildups, fibre)).toHaveLength(buildups.length);
});

test("a door needs no wall build-up, and a window keeps its own", () => {
  const openings = KNOWLEDGE.areas.find((a) => a.id === "windows-doors");
  if (!openings) throw new Error("no windows and doors");
  const { buildups, items } = areaMaterials(openings);
  const [window, entryDoor] = openings.materials?.choice?.answers ?? [];
  expect(fittingBuildups(buildups, window).map((b) => b.id)).toEqual(["window-install"]);
  expect(fittingBuildups(buildups, entryDoor)).toEqual([]);
  expect(fittingItems(items, entryDoor).map((i) => i.id)).toContain("entry_handleset");
  expect(fittingItems(items, entryDoor).map((i) => i.id)).not.toContain("window");
});

test("the floors take what finishes and levels them, whether wet or dry", () => {
  const floors = KNOWLEDGE.areas.find((area) => area.id === "floors");
  if (!floors) throw new Error("no floors");
  const items = areaMaterials(floors).items.map((item) => item.id);
  expect(items).toEqual(
    expect.arrayContaining([
      "quarter_round",
      "floor_transition",
      "floor_underlayment",
      "self_levelling_compound",
    ]),
  );
  expect(searchAreas("underlayment", english).map((hit) => hit.area.id)).toContain("floors");
});

test("the attic insulation leaves out the shingles, and the roof the insulation", () => {
  const attic = KNOWLEDGE.areas.find((a) => a.id === "attic-roof");
  if (!attic) throw new Error("no attic");
  const { items } = areaMaterials(attic);
  const answers = attic.materials?.choice?.answers ?? [];
  const [insulation, roof] = answers;
  const both = answers.find((a) => a.label === "Both");
  expect(both).toBeDefined();
  const ids = (answer?: { items?: string[] }) => fittingItems(items, answer).map((i) => i.id);
  expect(ids(insulation)).toContain("loose_fill_insulation");
  expect(ids(insulation)).not.toContain("asphalt_shingle");
  expect(ids(roof)).toContain("asphalt_shingle");
  expect(ids(roof)).not.toContain("loose_fill_insulation");
  expect(ids(both)).toHaveLength(items.length);
});

test("a room's parts each keep their own things to buy, and the whole room keeps all", () => {
  for (const id of ["bathroom", "kitchen", "living-bedroom"]) {
    const area = KNOWLEDGE.areas.find((a) => a.id === id);
    if (!area) throw new Error(`no ${id}`);
    const { buildups, items } = areaMaterials(area);
    const answers = area.materials?.choice?.answers ?? [];
    const whole = answers.at(-1);
    expect(whole?.label).toMatch(/^The whole /);
    expect(fittingBuildups(buildups, whole)).toHaveLength(buildups.length);
    expect(fittingItems(items, whole)).toHaveLength(items.length);
  }
  const kitchen = KNOWLEDGE.areas.find((a) => a.id === "kitchen");
  if (!kitchen) throw new Error("no kitchen");
  const { buildups, items } = areaMaterials(kitchen);
  const [floor, , cabinets] = kitchen.materials?.choice?.answers ?? [];
  expect(fittingItems(items, floor)).toEqual([]);
  expect(fittingBuildups(buildups, cabinets)).toEqual([]);
  expect(fittingItems(items, cabinets).map((i) => i.id)).toContain("countertop");
});

test("an area says when its official pages were read", () => {
  expect(readOn(["rbq-own-house", "mtl-interior"])).toBe("2026-12-11");
  expect(readOn(["aura-bath-spa-tds"])).toBeUndefined();
});

test("the kitchen backsplash takes tile, adhesive, grout and spacers, and no build-up", () => {
  const kitchen = KNOWLEDGE.areas.find((a) => a.id === "kitchen");
  if (!kitchen) throw new Error("no kitchen");
  const { buildups, items } = areaMaterials(kitchen);
  const backsplash = kitchen.materials?.choice?.answers.find((a) => a.label === "The backsplash");
  expect(fittingBuildups(buildups, backsplash)).toEqual([]);
  const tile = fittingItems(items, backsplash);
  expect(new Set(tile.map((i) => i.category))).toEqual(new Set(["tile"]));
  const ids = tile.map((i) => i.id);
  for (const id of ["backsplash_tile", "tile_adhesive", "tile_grout", "tile_edge_trim"])
    expect(ids).toContain(id);
});

test("the yard warns to have buried lines located before digging", () => {
  const yard = KNOWLEDGE.areas.find((area) => area.id === "porches-yard");
  const dig = yard?.facts.find((fact) => fact.text.startsWith("Before you dig"));
  expect(dig?.kind).toBe("hazard");
  expect(dig?.sources.map((id) => sourceOf(id).url)).toEqual([
    "https://hydroquebec.com/safety/power-lines/underground-lines.html",
    "https://hydroquebec.com/safety/digging-five-myths-debunk.html",
  ]);
});

test("rooms with a smoke alarm to buy say where Montreal asks for one", () => {
  for (const id of ["living-bedroom", "basement", "electrical"]) {
    const area = KNOWLEDGE.areas.find((a) => a.id === id);
    const alarm = area?.facts.find((fact) => fact.text.includes("smoke alarm on each floor"));
    expect(alarm?.sources.map((source) => sourceOf(source).url)).toEqual([
      "https://sim.montreal.ca/en/smoke-alarm-faqs-0",
    ]);
  }
});

test("rooms with fuel-burning heating say when Montreal asks for a CO alarm", () => {
  for (const id of ["living-bedroom", "basement", "electrical", "heating-ventilation"]) {
    const area = KNOWLEDGE.areas.find((a) => a.id === id);
    const alarm = area?.facts.find((fact) => fact.text.includes("carbon monoxide alarm"));
    expect(alarm?.sources.map((source) => sourceOf(source).url)).toEqual([
      "https://sim.montreal.ca/en/protecting-yourself-carbon-monoxide-poisoning-co",
    ]);
  }
});

test("the basement and plumbing say where Montreal wants check valves against sewer back-up", () => {
  for (const id of ["basement", "plumbing"]) {
    const area = KNOWLEDGE.areas.find((a) => a.id === id);
    const valves = area?.facts.find((fact) => fact.text.includes("11-010"));
    expect(valves?.kind).toBe("code");
    expect(valves?.sources).toEqual(["mtl-backflow-valves"]);
  }
});

test("outside work says what Montreal's own page on that work asks", () => {
  const pages: Record<string, string[]> = {
    "exterior-walls": ["mtl-siding"],
    "windows-doors": ["mtl-windows-new", "mtl-windows-same"],
    "attic-roof": ["mtl-roof-flat", "mtl-roof-sloped"],
    "porches-yard": ["mtl-outdoor-stairs"],
  };
  const yard = KNOWLEDGE.areas.find((a) => a.id === "porches-yard");
  for (const sources of [["mtl-terrace"], ["mtl-fence-hedge"], ["mtl-landscaping"]]) {
    expect(yard?.facts.map((fact) => fact.sources)).toContainEqual(sources);
  }
  for (const [id, sources] of Object.entries(pages)) {
    const area = KNOWLEDGE.areas.find((a) => a.id === id);
    const permits = area?.facts.filter((fact) => fact.kind === "permit") ?? [];
    expect(permits.map((fact) => fact.sources)).toContainEqual(sources);
    expect(permits.every((fact) => !fact.text.startsWith("So far only"))).toBe(true);
  }
});

test("heating and plumbing say what Rénoclimat pays for, and that heat pumps went elsewhere", () => {
  const grants = (id: string) =>
    KNOWLEDGE.areas
      .find((a) => a.id === id)
      ?.facts.filter((fact) => fact.sources.includes("renoclimat-mechanical"))
      .map((fact) => fact.kind) ?? [];
  expect(grants("heating-ventilation")).toEqual(["grant", "grant"]);
  expect(grants("plumbing")).toEqual(["grant"]);
});

test("Hydro-Québec's LogisVert grants show where the work is", () => {
  const count = (id: string) =>
    KNOWLEDGE.areas
      .find((a) => a.id === id)
      ?.facts.filter((fact) => fact.kind === "grant" && fact.sources.includes("hq-logisvert"))
      .length;
  expect(count("heating-ventilation")).toBe(3);
  expect(count("attic-roof")).toBe(1);
  expect(count("kitchen")).toBe(1);
});

test("windows and doors show Rénoclimat's grant per opening", () => {
  const area = KNOWLEDGE.areas.find((a) => a.id === "windows-doors");
  const grants =
    area?.facts.filter(
      (fact) => fact.kind === "grant" && fact.sources.includes("renoclimat-doors-windows"),
    ) ?? [];
  expect(grants.length).toBe(1);
  expect(grants[0]?.text).toContain("$150 per rough opening");
});

test("the basement and plumbing show Rénoclimat's flood grants", () => {
  for (const id of ["basement", "plumbing"]) {
    const area = KNOWLEDGE.areas.find((a) => a.id === id);
    const flood = area?.facts.filter((fact) => fact.sources.includes("renoclimat-flood")) ?? [];
    expect(flood.map((fact) => fact.kind)).toEqual(["grant"]);
  }
});

test("when no material matches, a search looks in the permits, grants and rules", () => {
  expect(searchAreas("LogisVert", english)).toEqual([
    { area: expect.objectContaining({ id: "kitchen" }), fact: "grant" },
    { area: expect.objectContaining({ id: "attic-roof" }), fact: "grant" },
    { area: expect.objectContaining({ id: "heating-ventilation" }), fact: "grant" },
  ]);
  expect(searchAreas("Info-Excavation", english).map((hit) => hit.area.id)).toEqual([
    "porches-yard",
  ]);
  expect(searchAreas("shower", english).every((hit) => hit.fact === undefined)).toBe(true);
});

test("the parts where air leaks show Rénoclimat's air sealing grant", () => {
  const sealing = KNOWLEDGE.areas
    .filter((area) => area.facts.some((fact) => fact.sources.includes("renoclimat-air-sealing")))
    .map((area) => area.id);
  expect(sealing).toEqual(["basement", "attic-roof", "exterior-walls", "windows-doors"]);
});

test("Montreal's RénoPlex shows where its amounts apply", () => {
  const renoplex = KNOWLEDGE.areas
    .filter((area) => area.facts.some((fact) => fact.sources.includes("mtl-renoplex")))
    .map((area) => area.id);
  expect(renoplex).toEqual(["basement", "windows-doors", "plumbing", "heating-ventilation"]);
});

test("heating says the oil conversion grant has ended", () => {
  const heating = KNOWLEDGE.areas.find((a) => a.id === "heating-ventilation");
  const ended = heating?.facts.find((fact) => fact.sources.includes("chauffez-vert"));
  expect(ended?.kind).toBe("grant");
  expect(ended?.text).toContain("March 31, 2026");
});

test("heating says oil can't be replaced with another fossil fuel", () => {
  const heating = KNOWLEDGE.areas.find((a) => a.id === "heating-ventilation");
  const oil = heating?.facts.find((fact) => fact.sources.includes("qc-oil-heating"));
  expect(oil?.kind).toBe("code");
  expect(oil?.text).toContain("600 m²");
});

test("a fact with an end date stops showing after that day", () => {
  const roof = KNOWLEDGE.areas.find((a) => a.id === "attic-roof");
  const ending = roof?.facts.find((fact) => fact.until !== undefined);
  expect(ending?.until).toBe("2027-03-01");
  if (!ending) return;
  expect(stillHolds(ending, "2026-12-11")).toBe(true);
  expect(stillHolds(ending, "2027-03-01")).toBe(true);
  expect(stillHolds(ending, "2027-03-02")).toBe(false);
  expect(
    stillHolds({ kind: "grant", text: "", sources: [], status: ending.status }, "2099-01-01"),
  ).toBe(true);
  expect(today(new Date(2026, 11, 1))).toBe("2026-12-01");
});

test("every part of the house says how to check a contractor's licence", () => {
  for (const area of KNOWLEDGE.areas) {
    const check = area.facts.filter((fact) => fact.sources.includes("rbq-check-licence"));
    expect(
      check.map((fact) => fact.kind),
      area.id,
    ).toEqual(["who"]);
  }
});

test("every part of the house says what to put in a renovation contract", () => {
  for (const area of KNOWLEDGE.areas) {
    const contract = area.facts.filter((fact) => fact.sources.includes("rbq-renovation-contract"));
    expect(
      contract.map((fact) => fact.kind),
      area.id,
    ).toEqual(["who"]);
  }
});

test("electrical shows the home charging station grant", () => {
  const electrical = KNOWLEDGE.areas.find((a) => a.id === "electrical");
  const charger = electrical?.facts.find((fact) => fact.sources.includes("qc-ev-home-charger"));
  expect(charger?.kind).toBe("grant");
  expect(charger?.text).toContain("$600");
  expect(charger?.text).toContain("Level 2");
  expect(charger?.sources).toEqual([
    "qc-ev-home-charger",
    "qc-ev-charger-when",
    "qc-ev-charger-install",
  ]);
});

test("heating and ventilation forbids once-through water cooling in Montreal", () => {
  const hvac = KNOWLEDGE.areas.find((a) => a.id === "heating-ventilation");
  const water = hvac?.facts.find((fact) => fact.sources.includes("mtl-water-use"));
  expect(water?.kind).toBe("code");
  expect(water?.text).toContain("recirculation loop");
});

test("every area says a street container needs a permit in Montreal", () => {
  for (const area of KNOWLEDGE.areas) {
    const street = area.facts.filter((fact) => fact.sources.includes("mtl-renovation-steps"));
    expect(
      street.map((fact) => fact.kind),
      area.id,
    ).toEqual(["permit"]);
  }
});

test("every area says where renovation debris goes", () => {
  for (const area of KNOWLEDGE.areas) {
    const debris = area.facts.filter((fact) => fact.kind === "waste");
    expect(
      debris.map((fact) => fact.sources),
      area.id,
    ).toEqual([["mtl-ecocentre"], ["mtl-ecocentre"]]);
    expect(debris[1]?.text, area.id).toContain("20 litres");
  }
});

test("energy areas say the federal Greener Homes grant and loan are closed", () => {
  const withFederal = KNOWLEDGE.areas
    .filter((area) => area.facts.some((fact) => fact.sources.includes("ca-greener-homes")))
    .map((area) => area.id);
  expect(withFederal).toEqual([
    "basement",
    "attic-roof",
    "exterior-walls",
    "windows-doors",
    "heating-ventilation",
  ]);
});

test("the basement, attic and walls warn about radon", () => {
  const withRadon = KNOWLEDGE.areas
    .filter((area) =>
      area.facts.some((fact) => fact.kind === "hazard" && fact.sources.includes("qc-radon")),
    )
    .map((area) => area.id);
  expect(withRadon).toEqual(["basement", "attic-roof", "exterior-walls"]);
});

test("painted areas warn about lead paint in houses built before 1990", () => {
  const withLead = KNOWLEDGE.areas.flatMap((area) =>
    area.facts
      .filter((fact) => fact.sources.includes("hc-lead-paint"))
      .map((fact) => [area.id, fact.kind, fact.builtBefore]),
  );
  expect(withLead).toEqual([
    ["bathroom", "hazard", 1990],
    ["kitchen", "hazard", 1990],
    ["living-bedroom", "hazard", 1990],
    ["basement", "hazard", 1990],
    ["exterior-walls", "hazard", 1990],
    ["windows-doors", "hazard", 1990],
    ["porches-yard", "hazard", 1990],
  ]);
});

test("wet areas say when mould needs a specialised company", () => {
  const withMould = KNOWLEDGE.areas
    .filter((area) =>
      area.facts.some((fact) => fact.kind === "hazard" && fact.sources.includes("qc-mould")),
    )
    .map((area) => area.id);
  expect(withMould).toEqual(["bathroom", "basement", "attic-roof", "plumbing"]);
});

test("areas that door-to-door sellers target say a contract signed at home can be cancelled", () => {
  const withRule = KNOWLEDGE.areas
    .filter((area) =>
      area.facts.some(
        (fact) => fact.kind === "who" && fact.sources.includes("opc-cancel-renovation"),
      ),
    )
    .map((area) => area.id);
  expect(withRule).toEqual([
    "basement",
    "attic-roof",
    "exterior-walls",
    "windows-doors",
    "heating-ventilation",
  ]);
});

test("plumbing says a change to the sewer connection needs a city permit", () => {
  const plumbing = KNOWLEDGE.areas.find((a) => a.id === "plumbing");
  const sewer = plumbing?.facts.find((fact) => fact.sources.includes("mtl-plumbing-sewer"));
  expect(sewer?.kind).toBe("permit");
  expect(sewer?.text).toContain("sewer connection");
});

test("plumbing says a lead water service line must be replaced in Montreal", () => {
  const plumbing = KNOWLEDGE.areas.find((a) => a.id === "plumbing");
  const lead = plumbing?.facts.find((fact) => fact.sources.includes("mtl-lead-service-line"));
  expect(lead?.kind).toBe("code");
  expect(lead?.text).toContain("24 months");
});

test("plumbing says how to spot a lead service line in an older building", () => {
  const plumbing = KNOWLEDGE.areas.find((a) => a.id === "plumbing");
  const spot = plumbing?.facts.find((fact) => fact.sources.includes("mtl-spot-lead-line"));
  expect(spot?.kind).toBe("hazard");
  expect(spot?.builtBefore).toBe(1970);
  expect(spot?.text).toContain("magnet");
});

test("heating says an outdoor heat pump follows the borough's rules in Montreal", () => {
  const heating = KNOWLEDGE.areas.find((a) => a.id === "heating-ventilation");
  const permit = heating?.facts.find((fact) => fact.sources.includes("mtl-heat-pump-permit"));
  expect(permit?.kind).toBe("permit");
  expect(permit?.text).toContain("front yard");
});

test("rooms with bedrooms say how big an escape window must be", () => {
  const withRule = KNOWLEDGE.areas
    .filter((a) => a.facts.some((fact) => fact.sources.includes("acq-egress-windows")))
    .map((a) => a.id);
  expect(withRule).toEqual(["living-bedroom", "basement", "windows-doors"]);
  const basement = KNOWLEDGE.areas.find((a) => a.id === "basement");
  const rule = basement?.facts.find((fact) => fact.sources.includes("acq-egress-windows"));
  expect(rule?.kind).toBe("code");
  expect(rule?.text).toContain("380 mm");
});

test("bathroom and plumbing say how hot a shower or tub faucet may run", () => {
  const withRule = KNOWLEDGE.areas
    .filter((a) => a.facts.some((fact) => fact.sources.includes("rbq-hot-water-faucets")))
    .map((a) => a.id);
  expect(withRule).toEqual(["bathroom", "plumbing"]);
  const bathroom = KNOWLEDGE.areas.find((a) => a.id === "bathroom");
  const rule = bathroom?.facts.find((fact) => fact.sources.includes("rbq-hot-water-faucets"));
  expect(rule?.kind).toBe("code");
  expect(rule?.text).toContain("49 °C");
});

test("electrical says which receptacles need shutters and arc-fault protection", () => {
  const electrical = KNOWLEDGE.areas.find((a) => a.id === "electrical");
  const rule = electrical?.facts.find((fact) => fact.sources.includes("rbq-electrical-changes"));
  expect(rule?.kind).toBe("code");
  expect(rule?.text).toContain("tamper-resistant");
});

test("each area shows a repair, then a new build, step by step", () => {
  for (const area of KNOWLEDGE.areas) {
    const procedures = proceduresFor(area.id);
    expect(procedures.map((p) => p.kind)).toEqual(["repair", "build"]);
    for (const procedure of procedures) {
      expect(procedure.steps.length).toBeGreaterThanOrEqual(3);
      for (const id of procedure.items) expect(findItem(id), id).toBeDefined();
    }
  }
});
