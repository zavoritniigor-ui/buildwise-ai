/**
 * The knowledge base snapshot exported by the API package
 * (`python -m buildwise_api.catalog.export`). It is generated, never edited by
 * hand; a Python test fails when it is out of date.
 */
import snapshot from "./generated/knowledge.json";

export type Status = "unverified" | "ai_extracted" | "human_verified" | "rejected";
export type AttributeValue = string | number | readonly string[];

export interface SourceRef {
  document: string;
  page: number;
}

export interface Attribute {
  key: string;
  value: AttributeValue;
  status: Status;
  source: SourceRef;
  unit?: string;
  note?: string;
}

export interface RuleSpec {
  id: string;
  kind: "membership" | "range";
  condition: string;
  status: Status;
  description: string;
  source: SourceRef;
  material_attribute?: string;
  min_attribute?: string;
  max_attribute?: string;
  alternative?: { group: string; number: number };
}

export interface Condition {
  label: string;
  unit?: string;
  options?: string;
}

export interface Manufacturer {
  name: string;
  /** The name shoppers search for in stores. */
  brand: string;
}

export interface AssemblySpec {
  slug: string;
  name: string;
  description: string;
  manufacturer: Manufacturer;
  attributes: Attribute[];
  rules: RuleSpec[];
}

export interface Variant {
  sku: string;
  dimensions: Record<string, number>;
  attributes: Attribute[];
}

export interface Family {
  name: string;
  category: string;
  manufacturer: Manufacturer;
  attributes: Attribute[];
  variants_source: SourceRef;
  variants: Variant[];
}

export type JobValue = string | number;
export type Job = Record<string, JobValue>;

export interface Outcome {
  verdict: "compatible" | "incompatible" | "unknown";
  missing: string[];
}

export interface ScenarioCase {
  id: string;
  title: string;
  assembly?: string;
  sku?: string;
  job: Job;
  expected: { verified: Outcome; preview: Outcome };
}

export interface Scenario {
  id: string;
  title: string;
  job: Job;
  cases: ScenarioCase[];
}

export type BuildupRole =
  | "structure"
  | "substrate"
  | "insulation"
  | "underlayment"
  | "membrane"
  | "drain"
  | "mortar"
  | "covering"
  | "grout"
  | "finish";

export interface Package {
  size: number;
  kind: "bag" | "roll" | "box" | "pail" | "can" | "sheet" | "coil" | "length" | "bundle";
}

export interface Quantity {
  /** area: per m² of the surface; perimeter: per metre of floor/wall joint; each: a fixed count */
  per: "area" | "perimeter" | "each" | "eaves" | "rakes" | "ridge";
  amount: number;
  unit: "kg" | "m2" | "m" | "L" | "pcs";
  /** extra fraction for cuts and overlaps */
  waste: number;
  /** manufacturer: cited rate; geometry: the surface itself; estimate: common practice */
  basis: "manufacturer" | "geometry" | "estimate";
  source?: SourceRef;
  package?: Package;
  /** the query opened in the retailers' own search */
  search: string;
}

export interface Layer {
  role: BuildupRole;
  label: string;
  material?: string;
  source?: SourceRef;
  quantity?: Quantity;
  /** a product slot: the person may swap this layer's product */
  slot?: string;
}

/** A product sold in Canada that can fill a slot, with its own cited rate. */
export interface Product {
  id: string;
  slot: string;
  brand: string;
  name: string;
  quantity: Quantity;
}

export interface Buildup {
  id: string;
  title: string;
  summary: string;
  layers: Layer[];
}

export type ItemCategory =
  | "cabinetry"
  | "plumbing"
  | "electrical"
  | "lighting"
  | "heating"
  | "ventilation"
  | "door"
  | "window"
  | "hardware"
  | "trim"
  | "framing"
  | "insulation"
  | "membrane"
  | "roofing"
  | "cladding"
  | "decking"
  | "concrete"
  | "drainage"
  | "tile"
  | "drywall"
  | "flooring"
  | "paint"
  | "sealant"
  | "masonry"
  | "stairs"
  | "landscaping"
  | "safety";

/** Something in the house a person can click and go and buy (data/items.yaml). */
export interface Item {
  id: string;
  name: string;
  category: ItemCategory;
  /** each: counted in pieces; length: bought by the metre. */
  measure: "each" | "length";
  /** What to check before buying. */
  summary: string;
  /** Where it goes and what it does, for someone new to the work. */
  use?: string;
  /** The query opened in the retailers' own search. */
  search: string;
  /** a product slot: the person may pick the brand that supplies it */
  slot?: string;
}

/** A brand that supplies items of the house, such as pipe or cable. */
export interface ItemProduct {
  id: string;
  slot: string;
  brand: string;
  name: string;
  /** the data-sheet page that gives the packages */
  source: SourceRef;
  /** per item id: how this product sells it (no package: bought by the piece) */
  items: Record<string, { package?: Package; search: string }>;
  /** items this product needs in place of others, such as its own fitting rings */
  swaps: Record<string, string>;
  /** an exhaust fan's HVI ratings and duct size, checked against the building code */
  fan?: {
    /** round duct diameter at the collar, mm */
    duct: number;
    ratings: { setting?: number; inWg: number; cfm: number; sones?: number }[];
  };
}

export type FactKind = "who" | "permit" | "code" | "hazard" | "waste" | "grant";

/** Something to know before renovating an area, with the pages it rests on. */
export interface AreaFact {
  kind: FactKind;
  text: string;
  /** reference or document ids */
  sources: string[];
  status: Status;
  /** shown only for houses built before this year */
  builtBefore?: number;
  /** the last day the fact holds (YYYY-MM-DD), such as a grant's end */
  until?: string;
}

/** A part of the house a person can choose to renovate (data/areas.yaml). */
export interface Area {
  id: string;
  name: string;
  summary: string;
  /** whether the owner of a single-family house may do the work themselves */
  owner: "yes" | "partly" | "no";
  /** the room of the 3D house whose planner covers the area */
  module?: string;
  /** the build-ups and items a renovation of the area takes, by id */
  materials?: { buildups: string[]; items: string[]; choice?: MaterialChoice };
  facts: AreaFact[];
}

/** A question that picks, from an area's build-ups, the ones that fit the job. */
export interface MaterialChoice {
  question: string;
  /** each answer keeps the build-ups and items it names; a missing `buildups` or `items`
   * keeps them all, and `[]` keeps none */
  answers: { label: string; buildups?: string[]; items?: string[]; note?: string }[];
}

/** An official web page a fact was read from. */
export interface Reference {
  title: string;
  publisher: string;
  url: string;
  retrievedOn: string;
}

/** The app's check that applies a code requirement. */
export type CheckKind = "ventilation" | "lighting" | "plumbing";

/** A rule of a code that the app checks, with its page (data/requirements.yaml). */
export interface Requirement {
  /** the article, sentence or table as the code numbers it */
  id: string;
  document: string;
  page: number;
  /** the parts of the house it belongs to (Area ids) */
  areas: string[];
  check: CheckKind;
  text: string;
  status: Status;
  value?: number;
  unit?: string;
  values?: Record<string, number>;
  /** row key -> column key -> one limit per entry of `columns` */
  table?: { columns: number[]; rows: Record<string, Record<string, number[]>> };
}

/** How some materials behave together (data/pairings.yaml). */
export type PairingKind = "works-with" | "keep-apart" | "check";

export interface Pairing {
  id: string;
  kind: PairingKind;
  /** the items the rule is about; it is shown on each */
  items: string[];
  text: string;
  /** reference or document ids */
  sources: string[];
  status: Status;
}

/** When `instead` can take the place of `item` (data/pairings.yaml). */
export interface Substitute {
  item: string;
  instead: string;
  when: string;
  sources: string[];
  status: Status;
}

/** The order of work for one repair or new build in an area (data/procedures.yaml):
 * general workmanship, not the code; the area's facts say who may do it. */
export interface Procedure {
  id: string;
  area: string;
  kind: "repair" | "build";
  title: string;
  steps: string[];
  /** the materials the work uses */
  items: string[];
}

/** One part of a kit: an item and how much of it one object takes. */
export interface KitPart {
  item: string;
  /** each: per object; width: per metre across it; perimeter: per metre round
   * its front; area: per m² of its front */
  per: "each" | "width" | "perimeter" | "area";
  amount: number;
  /** extra fraction for cuts and overlaps */
  waste: number;
}

/** What it takes to install or replace one kind of object, beyond the object. */
export interface Kit {
  item: string;
  note?: string;
  parts: KitPart[];
}

export interface Knowledge {
  documents: Record<string, { title: string; url: string; version: string }>;
  references: Record<string, Reference>;
  pairings: Pairing[];
  substitutes: Substitute[];
  areas: Area[];
  procedures: Procedure[];
  kits: Kit[];
  requirements: Requirement[];
  conditions: Record<string, Condition>;
  vocabulary: Record<string, Record<string, string>>;
  categories: Record<string, { name: string; rules: RuleSpec[] }>;
  assemblies: AssemblySpec[];
  families: Family[];
  scenarios: Scenario[];
  attribute_labels: Record<string, string>;
  value_labels: Record<string, string>;
  buildups: Buildup[];
  /** room id -> surface -> build-ups offered as technologies; the first is the default */
  surfaceBuildups: Record<string, Record<string, string[]>>;
  /** the usual layers of an older house's walls, floors, attic and roof, per era */
  existingSections: ExistingSection[];
  items: Item[];
  slots: Record<string, { name: string }>;
  products: Product[];
  itemProducts: ItemProduct[];
  /** every type of material, by where and what for it is used (data/applications.yaml) */
  applications: Applications;
  /** English text to its translation, per language. */
  translations: Record<string, Record<string, string>>;
}

export const KNOWLEDGE = snapshot as unknown as Knowledge;

/** Inside, outside, or both. */
export type Placement = "interior" | "exterior" | "both";

/** The fields of a type of material a source can back; one without a source is an estimate. */
export type ApplicationField =
  | "purpose"
  | "rooms"
  | "zones"
  | "placement"
  | "moisture"
  | "substrates"
  | "limits"
  | "apply"
  | "tools"
  | "not_for"
  | "label"
  | "paintable";

/** A manufacturer's sheet and the pages a field was read from; no pages: the
 * whole sheet, which has no page numbers. */
export interface FieldSource {
  reference: string;
  pages: number[];
}

/** One type of material, sorted by where and what for it is used, not by brand. */
export interface ApplicationType {
  id: string;
  name: string;
  purpose: string;
  rooms: string[];
  zones: string[];
  placement: Placement;
  moisture: string[];
  substrates: string[];
  limits: string[];
  apply: string[];
  tools: string[];
  notFor: string[];
  /** words printed on the package, kept as printed */
  label: string[];
  /** absent: no source says */
  paintable?: boolean;
  /** the items of this type */
  items: string[];
  sources: Partial<Record<ApplicationField, FieldSource[]>>;
  status: Status;
}

/** A store department: silicones and sealants, fillers, tile, paints. */
export interface ApplicationGroup {
  id: string;
  name: string;
  types: ApplicationType[];
}

export interface Applications {
  /** id -> English label, per list */
  vocabulary: Record<
    "rooms" | "zones" | "moisture" | "substrates" | "tools",
    Record<string, string>
  >;
  groups: ApplicationGroup[];
}

/** The types of a group that suit a room and a zone; all of them when neither is given. */
export function typesFor(
  group: string,
  where: { room?: string; zone?: string; tool?: string } = {},
  knowledge: Knowledge = KNOWLEDGE,
): ApplicationType[] {
  const found = knowledge.applications.groups.find((g) => g.id === group);
  if (!found) return [];
  return found.types.filter(
    (type) =>
      (!where.room || type.rooms.includes(where.room)) &&
      (!where.zone || type.zones.includes(where.zone)) &&
      (!where.tool || type.tools.includes(where.tool)),
  );
}

/** The rooms of the by-use lists that each room of the house stands for. */
export const HOUSE_ROOM_USE: Record<string, readonly string[]> = {
  living: ["living"],
  kitchen: ["kitchen"],
  bedroom: ["living"],
  hallway: ["living"],
  bathroom: ["bathroom"],
  family: ["basement"],
  utility: ["laundry", "basement"],
  attic: ["attic"],
  facade: ["exterior_walls"],
  porch: ["deck"],
  yard: ["deck", "foundation"],
};

/** Every group's types that suit a spot (a zone) in a room of the house, groups with none left out. */
export function typesForSpot(
  houseRoom: string,
  zone: string,
  knowledge: Knowledge = KNOWLEDGE,
): { group: ApplicationGroup; types: ApplicationType[] }[] {
  const rooms = HOUSE_ROOM_USE[houseRoom] ?? [];
  return knowledge.applications.groups
    .map((group) => ({
      group,
      types: group.types.filter(
        (type) => type.zones.includes(zone) && rooms.some((room) => type.rooms.includes(room)),
      ),
    }))
    .filter((found) => found.types.length > 0);
}

/** The tools that put a coating on, for the "how you apply it" filter. */
export const APPLY_METHODS = ["brush", "roller", "airless_sprayer", "hvlp"];

/** The ways of applying that the types of a group, in a room and spot, list. */
export function methodsOf(
  group: string,
  where: { room?: string; zone?: string } = {},
  knowledge: Knowledge = KNOWLEDGE,
): string[] {
  const tools = new Set(typesFor(group, where, knowledge).flatMap((t) => t.tools));
  return APPLY_METHODS.filter((m) => tools.has(m));
}

/** The types an item belongs to. */
export function typesOfItem(item: string, knowledge: Knowledge = KNOWLEDGE): ApplicationType[] {
  return knowledge.applications.groups.flatMap((g) =>
    g.types.filter((t) => t.items.includes(item)),
  );
}

/** The zones any type of a group is used in, so a filter offers only those. */
export function zonesOf(group: string, room?: string, knowledge: Knowledge = KNOWLEDGE): string[] {
  const zones = new Set(typesFor(group, { room }, knowledge).flatMap((t) => t.zones));
  return Object.keys(knowledge.applications.vocabulary.zones).filter((z) => zones.has(z));
}

/** The rooms any type of a group is used in. */
export function roomsOf(group: string, knowledge: Knowledge = KNOWLEDGE): string[] {
  const rooms = new Set(typesFor(group, {}, knowledge).flatMap((t) => t.rooms));
  return Object.keys(knowledge.applications.vocabulary.rooms).filter((r) => rooms.has(r));
}

/** The sheets and pages a field was read from; empty when the field is an estimate. */
export function fieldCitations(
  type: ApplicationType,
  field: ApplicationField,
  knowledge: Knowledge = KNOWLEDGE,
): { publisher: string; pages: number[]; url: string }[] {
  return (type.sources[field] ?? []).map((source) => {
    const reference = knowledge.references[source.reference];
    if (!reference) throw new Error(`Unknown reference ${source.reference}`);
    return {
      publisher: reference.publisher,
      pages: source.pages,
      url: source.pages[0] ? `${reference.url}#page=${source.pages[0]}` : reference.url,
    };
  });
}

/** A link to the cited page of a manufacturer document. */
export function citationUrl(source: SourceRef, knowledge: Knowledge = KNOWLEDGE): string {
  const document = knowledge.documents[source.document];
  if (!document) throw new Error(`Unknown document ${source.document}`);
  return `${document.url}#page=${source.page}`;
}

/** The build-ups ("sandwiches") a surface of the demo house offers, as
 * technologies to choose from; the first is the default. */
export function buildupsForSurface(
  room: string,
  surface: string,
  knowledge: Knowledge = KNOWLEDGE,
): Buildup[] {
  const ids = knowledge.surfaceBuildups[room]?.[surface] ?? [];
  return ids.flatMap((id) => knowledge.buildups.filter((b) => b.id === id));
}

/** The build-up proposed for a surface: the chosen one, else the default. */
export function buildupForSurface(
  room: string,
  surface: string,
  chosen?: string,
  knowledge: Knowledge = KNOWLEDGE,
): Buildup | undefined {
  const options = buildupsForSurface(room, surface, knowledge);
  return options.find((b) => b.id === chosen) ?? options[0];
}

/** An item of the house by id, or undefined when the knowledge base lacks it. */
export function findItem(id: string, knowledge: Knowledge = KNOWLEDGE): Item | undefined {
  return knowledge.items.find((item) => item.id === id);
}

/** The rules on what an item goes with, keeps apart from, or needs checking with. */
/** The repairs and new builds described for an area, repairs first. */
export function proceduresFor(area: string, knowledge: Knowledge = KNOWLEDGE): Procedure[] {
  const order = { repair: 0, build: 1 };
  return knowledge.procedures
    .filter((p) => p.area === area)
    .sort((a, b) => order[a.kind] - order[b.kind]);
}

export function pairingsFor(id: string, knowledge: Knowledge = KNOWLEDGE): Pairing[] {
  return knowledge.pairings.filter((p) => p.items.includes(id));
}

/** What can stand in for an item, and when, with the substitute's own item. */
export function substitutesFor(
  id: string,
  knowledge: Knowledge = KNOWLEDGE,
): { substitute: Substitute; item: Item }[] {
  return knowledge.substitutes.flatMap((substitute) => {
    if (substitute.item !== id) return [];
    const item = findItem(substitute.instead, knowledge);
    return item ? [{ substitute, item }] : [];
  });
}

/** The products that can fill a slot; the first is the default. */
export function productsForSlot(slot: string, knowledge: Knowledge = KNOWLEDGE): Product[] {
  return knowledge.products.filter((p) => p.slot === slot);
}

/** The chosen product per slot; a slot left out keeps its default. */
export type ProductPicks = Readonly<Record<string, string>>;

/** The build-up with each slot layer filled by the picked product. */
export function applyProducts(
  buildup: Buildup,
  picks: ProductPicks = {},
  knowledge: Knowledge = KNOWLEDGE,
): Buildup {
  return {
    ...buildup,
    layers: buildup.layers.map((layer) => {
      const id = layer.slot ? picks[layer.slot] : undefined;
      const product = id ? knowledge.products.find((p) => p.id === id) : undefined;
      if (!product || product.slot !== layer.slot) return layer;
      return {
        ...layer,
        material: `${product.brand} ${product.name}`,
        source: product.quantity.source,
        quantity: product.quantity,
      };
    }),
  };
}

/** The slots the layers of these build-ups offer, in order. */
export function slotsOf(buildups: readonly Buildup[]): string[] {
  return [...new Set(buildups.flatMap((b) => b.layers.flatMap((l) => (l.slot ? [l.slot] : []))))];
}

/** The brands that can supply an item slot; the first is the default. */
export function itemProductsForSlot(slot: string, knowledge: Knowledge = KNOWLEDGE): ItemProduct[] {
  return knowledge.itemProducts.filter((p) => p.slot === slot);
}

/** The brand chosen for an item slot, else the slot's default. */
export function chosenItemProduct(
  slot: string,
  picks: ProductPicks = {},
  knowledge: Knowledge = KNOWLEDGE,
): ItemProduct | undefined {
  const offered = itemProductsForSlot(slot, knowledge);
  return offered.find((p) => p.id === picks[slot]) ?? offered[0];
}

/** How an item is bought with the chosen brand: the product, its package and
 * how many packages cover the amount. Undefined for items without a slot. */
export function itemPurchase(
  id: string,
  amount: number,
  picks: ProductPicks = {},
  knowledge: Knowledge = KNOWLEDGE,
): { product: ItemProduct; package?: Package; search: string; packages?: number } | undefined {
  const slot = findItem(id, knowledge)?.slot;
  const product = slot ? chosenItemProduct(slot, picks, knowledge) : undefined;
  const sold = product?.items[id];
  if (!product || !sold) return undefined;
  if (!sold.package) return { product, search: sold.search };
  const packages = Math.max(1, Math.ceil(amount / sold.package.size - 1e-9));
  return { product, package: sold.package, search: sold.search, packages };
}

/** The items again, with those the chosen brands replace swapped for theirs
 * (Uponor PEX-a takes ProPEX expansion rings in place of crimp rings). */
export function swapItems(
  amounts: Iterable<readonly [string, number]>,
  picks: ProductPicks = {},
  knowledge: Knowledge = KNOWLEDGE,
): Map<string, number> {
  const swaps = new Map<string, string>();
  for (const slot of new Set(knowledge.itemProducts.map((p) => p.slot))) {
    const product = chosenItemProduct(slot, picks, knowledge);
    for (const [from, to] of Object.entries(product?.swaps ?? {})) swaps.set(from, to);
  }
  const out = new Map<string, number>();
  for (const [id, n] of amounts) {
    const to = swaps.get(id) ?? id;
    out.set(to, (out.get(to) ?? 0) + n);
  }
  return out;
}

/** The item slots these items offer, in order. */
export function itemSlotsOf(ids: Iterable<string>, knowledge: Knowledge = KNOWLEDGE): string[] {
  return [...new Set([...ids].flatMap((id) => findItem(id, knowledge)?.slot ?? []))];
}

/** Where a renovation fact comes from: an official page or a code document. */
export function sourceOf(
  id: string,
  knowledge: Knowledge = KNOWLEDGE,
): { label: string; url: string } {
  const reference = knowledge.references[id];
  if (reference) return { label: reference.publisher, url: reference.url };
  const document = knowledge.documents[id];
  if (document) return { label: document.title, url: document.url };
  throw new Error(`Unknown source ${id}`);
}

/** The earliest day any of these sources' official pages was read, as YYYY-MM-DD;
 * undefined when none of them is a web page (documents carry a version instead). */
export function readOn(sources: readonly string[], knowledge: Knowledge = KNOWLEDGE) {
  const days = sources.flatMap((id) => {
    const reference = knowledge.references[id];
    return reference ? [reference.retrievedOn] : [];
  });
  return days.sort()[0];
}

/** When the house was built, as far as the person knows: the years where the
 * hazards of older houses change (lead paint, lead water lines, asbestos), and
 * a new house being built now, to today's standards. */
export type HouseAge = "unknown" | "before1960" | "from1960" | "from1970" | "after1990" | "new";

/** Every house age the question offers, in its order. */
export const HOUSE_AGES: readonly HouseAge[] = [
  "unknown",
  "before1960",
  "from1960",
  "from1970",
  "after1990",
  "new",
];

/** Whether a saved value is one of the house ages. */
export const isHouseAge = (value: unknown): value is HouseAge =>
  typeof value === "string" && (HOUSE_AGES as readonly string[]).includes(value);

/** Where the browser keeps the house's age between visits. Nothing kept means
 * the start menu has not asked yet. */
export const HOUSE_AGE_KEY = "buildwise:house-age";

/** The first year a house of the given age may have been built. */
const FIRST_YEAR: Record<Exclude<HouseAge, "unknown">, number> = {
  before1960: 0,
  from1960: 1960,
  from1970: 1970,
  after1990: 1990,
  // a house built now has none of the hazards of older houses
  new: Number.POSITIVE_INFINITY,
};

/** Whether a fact applies to a house of the given age; unknown age shows every fact. */
export function appliesToHouse(fact: AreaFact, built: HouseAge): boolean {
  return (
    fact.builtBefore === undefined || built === "unknown" || FIRST_YEAR[built] < fact.builtBefore
  );
}

/** Today as YYYY-MM-DD, in the person's own time zone. */
export function today(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Whether a fact still holds on the given day; a fact with no end date always does. */
export function stillHolds(fact: AreaFact, on: string = today()): boolean {
  return fact.until === undefined || on <= fact.until;
}

/** A code requirement the app checks, by its article, sentence or table. */
export function requirement(id: string, knowledge: Knowledge = KNOWLEDGE): Requirement {
  const found = knowledge.requirements.find((r) => r.id === id);
  if (!found) throw new Error(`Unknown requirement ${id}`);
  return found;
}

/** A requirement's single limit. */
export function limitOf(id: string, knowledge: Knowledge = KNOWLEDGE): number {
  const value = requirement(id, knowledge).value;
  if (value === undefined) throw new Error(`Requirement ${id} has no value`);
  return value;
}

/** A requirement's limits by key. */
export function limitsOf(id: string, knowledge: Knowledge = KNOWLEDGE): Record<string, number> {
  const values = requirement(id, knowledge).values;
  if (!values) throw new Error(`Requirement ${id} has no values`);
  return values;
}

/** The rule and page a breach of a requirement cites. */
export function cite(id: string, knowledge: Knowledge = KNOWLEDGE): { rule: string; page: number } {
  return { rule: id, page: requirement(id, knowledge).page };
}

/** The pages of the code a check reads, in order. */
export function checkedPages(check: CheckKind, knowledge: Knowledge = KNOWLEDGE): number[] {
  const pages = knowledge.requirements.filter((r) => r.check === check).map((r) => r.page);
  return [...new Set(pages)].sort((a, b) => a - b);
}

/** The requirements the app checks for a part of the house. */
export function requirementsFor(area: string, knowledge: Knowledge = KNOWLEDGE): Requirement[] {
  return knowledge.requirements.filter((r) => r.areas.includes(area));
}

/** The build-ups that fit an answer to the area's question, or all of them before any answer. */
export function fittingBuildups(buildups: readonly Buildup[], answer?: { buildups?: string[] }) {
  const picked = answer?.buildups;
  if (picked === undefined) return [...buildups];
  return buildups.filter((b) => picked.includes(b.id));
}

/** The items that fit the answer to an area's question; all of them before an
 * answer or when the answer leaves them out, none for `items: []`. */
export function fittingItems(items: readonly Item[], answer?: { items?: string[] }) {
  const picked = answer?.items;
  if (picked === undefined) return [...items];
  return items.filter((item) => picked.includes(item.id));
}

/** The build-ups and items a renovation of an area takes, in the data's order. */
export function areaMaterials(
  area: Area,
  knowledge: Knowledge = KNOWLEDGE,
): { buildups: Buildup[]; items: Item[] } {
  const materials = area.materials ?? { buildups: [], items: [] };
  return {
    buildups: materials.buildups.map((id) => {
      const found = knowledge.buildups.find((b) => b.id === id);
      if (!found) throw new Error(`Unknown build-up ${id}`);
      return found;
    }),
    items: materials.items.map((id) => {
      const found = findItem(id, knowledge);
      if (!found) throw new Error(`Unknown item ${id}`);
      return found;
    }),
  };
}

/** Lower case, without accents, so "Тераса", "terrasse" and "Terrasse" match alike. */
function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** An area that matches a search, with the build-up or item that matched when
 * the area's own name did not. */
export interface AreaHit {
  area: Area;
  via?: string;
  /** the kind of fact the search found, when only the area's facts match */
  fact?: FactKind;
}

/** The parts of the house that a search such as "shower" or "тераса" finds:
 * by name, summary, build-ups, items and the answers of the area's question,
 * in the person's language and in English. Every word must match. When
 * nothing there matches, the areas' facts (permits, grants, rules) are searched. */
export function searchAreas(
  query: string,
  translate: (text: string) => string,
  knowledge: Knowledge = KNOWLEDGE,
): AreaHit[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return knowledge.areas.map((area) => ({ area }));
  const matches = (texts: readonly string[]) => {
    const folded = texts.map((text) => fold(`${translate(text)} ${text}`)).join(" ");
    return words.every((word) => folded.includes(word));
  };
  const hits: AreaHit[] = [];
  for (const area of knowledge.areas) {
    const { buildups, items } = areaMaterials(area, knowledge);
    const parts = [
      ...buildups.map((buildup) => buildup.title),
      ...items.map((item) => item.name),
      ...(area.materials?.choice?.answers.map((answer) => answer.label) ?? []),
    ];
    if (!matches([area.name, area.summary, ...parts])) continue;
    if (matches([area.name])) hits.push({ area });
    else {
      const via = parts.find((part) => matches([part]));
      hits.push(via === undefined ? { area } : { area, via: translate(via) });
    }
  }
  if (hits.length > 0) return hits;
  return knowledge.areas.flatMap((area) => {
    const fact = area.facts.find((f) => matches([f.text]));
    return fact === undefined ? [] : [{ area, fact: fact.kind }];
  });
}

/** The parts of a house whose usual layers in an older house the app can show. */
export type SectionKind = "exterior-wall" | "floor" | "attic" | "roof";

/** One layer of an existing assembly, with its usual thickness. */
export interface SectionLayer {
  role: BuildupRole;
  label: string;
  thicknessMm: number;
}

/**
 * What a wall, floor, attic or roof of a house built in an era is usually made
 * of, from one face to the other: inside to outside for a wall, top to bottom
 * for a floor or an attic, outside to inside for a roof. Typical for the era,
 * not a fact about one house, and not yet checked against a source.
 */
/** One framing member of an assembly, with its usual size and spacing. */
export interface FramingPart {
  part: string;
  size: string;
  spacingMm?: number;
  /** the code page today's size comes from; absent for an older era's typical value */
  source?: SourceRef;
  /** the article or table on that page */
  clause?: string;
}

export interface ExistingSection {
  era: Exclude<HouseAge, "unknown">;
  kind: SectionKind;
  title: string;
  summary: string;
  layers: SectionLayer[];
  /** typical for the era; empty for a new house until the code text is read */
  framing: FramingPart[];
}

/** The typical assembly of a part of a house built in an era, if the app has one. */
export function existingSection(
  era: HouseAge,
  kind: SectionKind,
  knowledge: Knowledge = KNOWLEDGE,
): ExistingSection | undefined {
  return knowledge.existingSections.find((s) => s.era === era && s.kind === kind);
}

/** Basement rooms and the yard are left out: their walls and floors are concrete or ground. */
const NO_SECTION = new Set(["family", "utility", "porch", "yard"]);

/**
 * Which existing assembly a room's surface shows: a room's walls are the
 * outside walls of the house, its floor the floor between storeys, the attic's
 * floor the insulated attic floor, and the roof the roof.
 */
export function sectionKindOf(room: string, surface: string): SectionKind | undefined {
  if (surface === "roof") return "roof";
  if (NO_SECTION.has(room)) return undefined;
  if (surface === "walls") return room === "attic" ? undefined : "exterior-wall";
  if (surface === "floor") return room === "attic" ? "attic" : "floor";
  return undefined;
}
