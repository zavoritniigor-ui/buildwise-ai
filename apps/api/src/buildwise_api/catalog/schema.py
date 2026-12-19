"""Schema of the catalogue data files in `data/`."""

from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Literal, Self

import yaml
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, model_validator

from buildwise_api.db.models import DocumentType, RuleKind, VerificationStatus


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class SourceRef(_Strict):
    document: str
    page: int = Field(gt=0)


class Document(_Strict):
    id: str
    type: DocumentType
    title: str
    url: HttpUrl
    version: str
    pages: int = Field(gt=0)
    sha256: str | None = Field(default=None, pattern=r"^[0-9a-f]{64}$")
    """The downloaded file's checksum; None for a document only read online."""
    retrieved_on: date


class Category(_Strict):
    slug: str
    name: str


class _Reviewed(_Strict):
    source: SourceRef
    status: VerificationStatus
    verified_by: str | None = None
    verified_on: date | None = None

    @model_validator(mode="after")
    def _review_is_complete(self) -> Self:
        verified = self.status is VerificationStatus.HUMAN_VERIFIED
        if verified != (self.verified_by is not None and self.verified_on is not None):
            raise ValueError("human_verified needs verified_by and verified_on, and only then")
        return self


class Alternative(_Strict):
    group: str
    number: int = Field(gt=0)


class Rule(_Reviewed):
    slug: str
    category: str | None = None
    assembly: str | None = None
    alternative: Alternative | None = None
    kind: RuleKind
    condition: str
    material_attribute: str | None = None
    min_attribute: str | None = None
    max_attribute: str | None = None
    description: str

    @model_validator(mode="after")
    def _one_scope(self) -> Self:
        if (self.category is None) == (self.assembly is None):
            raise ValueError("a rule needs exactly one of category or assembly")
        return self


class Attribute(_Reviewed):
    key: str
    value: list[str] | Decimal | str
    unit: str | None = None
    note: str | None = None


type Dimension = Literal["width_mm", "length_mm", "thickness_mm", "height_mm"]


class Variant(_Strict):
    sku: str
    package_quantity: Decimal = Field(gt=0)
    package_unit: str
    dimensions: dict[Dimension, Decimal] = {}


class Minimum(_Strict):
    option: str
    min: Decimal = Field(gt=0)
    source: SourceRef


class DerivedOptions(_Strict):
    """Options a variant qualifies for, derived from one of its dimensions.

    A variant gets every option whose minimum its dimension meets or exceeds.
    Example: a 12.5 mm panel may be spot-bonded (9 mm minimum) but not used as
    a countertop (38 mm minimum).
    """

    key: str
    from_dimension: Dimension
    minimums: list[Minimum] = Field(min_length=1)
    status: VerificationStatus
    verified_by: str | None = None
    verified_on: date | None = None

    @model_validator(mode="after")
    def _review_is_complete(self) -> Self:
        verified = self.status is VerificationStatus.HUMAN_VERIFIED
        if verified != (self.verified_by is not None and self.verified_on is not None):
            raise ValueError("human_verified needs verified_by and verified_on, and only then")
        return self

    def options_for(self, variant: Variant) -> list[Minimum]:
        size = variant.dimensions.get(self.from_dimension)
        if size is None:
            return []
        return [m for m in self.minimums if size >= m.min]


class Family(_Strict):
    name: str
    category: str
    attributes: list[Attribute]
    derived_options: list[DerivedOptions] = []
    variants: list[Variant] = Field(min_length=1)
    variants_source: SourceRef


class Assembly(_Strict):
    slug: str
    name: str
    description: str
    attributes: list[Attribute] = Field(min_length=1)


class Manufacturer(_Strict):
    name: str
    brand: str
    """The name shoppers search for in stores, e.g. Schluter."""
    website: HttpUrl


class CatalogFile(_Strict):
    manufacturer: Manufacturer
    documents: list[Document]
    categories: list[Category]
    rules: list[Rule] = []
    assemblies: list[Assembly] = []
    families: list[Family] = []


class ConditionLabel(_Strict):
    label: str
    unit: str | None = None


class Vocabulary(_Strict):
    units: list[str]
    option_attributes: dict[str, str]
    substrate: dict[str, str]
    application: dict[str, str]
    bonding_mortar: dict[str, str]
    mounting: dict[str, str]
    subfloor: dict[str, str]
    subfloor_edge: dict[str, str]
    joist_type: dict[str, str]
    shower_base: dict[str, str]
    floor_waterproofing: dict[str, str]
    tile_material: dict[str, str]
    uncoupling_membrane: dict[str, str]
    drain_system: dict[str, str]
    pipe_connection: dict[str, str]
    waste_pipe_size: dict[str, str]
    country: dict[str, str]
    conditions: dict[str, ConditionLabel]
    attributes: dict[str, str]
    values: dict[str, str]

    def options(self, name: str) -> dict[str, str]:
        values: dict[str, str] = getattr(self, name)
        return values


BuildupRole = Literal[
    "structure",
    "substrate",
    "insulation",
    "underlayment",
    "membrane",
    "drain",
    "mortar",
    "covering",
    "grout",
    "finish",
]


class Package(_Strict):
    size: Decimal = Field(gt=0)
    kind: Literal["bag", "roll", "box", "pail", "can", "sheet", "coil", "length", "bundle"]


class Quantity(_Strict):
    """How much of a layer's material one surface needs.

    per: area (m² of the surface), perimeter (m of its floor/wall joint), each
    (a count per surface), or, for a roof, eaves, rakes or ridge (m of that
    edge)."""

    per: Literal["area", "perimeter", "each", "eaves", "rakes", "ridge"]
    amount: Decimal = Field(gt=0)
    unit: Literal["kg", "m2", "m", "L", "pcs"]
    waste: Decimal = Field(default=Decimal(0), ge=0, lt=1)
    basis: Literal["manufacturer", "geometry", "estimate"]
    source: SourceRef | None = None
    package: Package | None = None
    search: str = Field(min_length=2)

    @model_validator(mode="after")
    def _manufacturer_is_cited(self) -> Self:
        if self.basis == "manufacturer" and self.source is None:
            raise ValueError("a manufacturer rate must cite its document and page")
        return self


class Layer(_Strict):
    role: BuildupRole
    label: str
    material: str | None = None
    source: SourceRef | None = None
    quantity: Quantity | None = None
    slot: str | None = None
    """A product slot (products.yaml): the person may swap this layer's product."""


class Buildup(_Strict):
    id: str
    title: str
    summary: str
    layers: list[Layer] = Field(min_length=1)


HouseEra = Literal["before1960", "from1960", "from1970", "after1990", "new"]
"""The years when the way houses were built changed, as the start menu asks, and a
new house built now to today's standards."""

SectionKind = Literal["exterior-wall", "floor", "attic", "roof"]


class SectionLayer(_Strict):
    role: BuildupRole
    label: str
    thickness_mm: Decimal = Field(gt=0)


class FramingPart(_Strict):
    """One member of the framing: its usual size and spacing for an older era,
    or what the building code asks for today, with the page it comes from."""

    part: str
    size: str
    spacing_mm: Decimal | None = Field(default=None, gt=0)
    source: SourceRef | None = None
    """The code page the size comes from; None for a typical value of an era."""
    clause: str | None = None
    """The article or table on that page, such as Table 9.23.10.1."""

    @model_validator(mode="after")
    def _cited_with_its_clause(self) -> Self:
        if (self.source is None) != (self.clause is None):
            raise ValueError("a framing part cites both a page and a clause, or neither")
        return self


class ExistingSection(_Strict):
    """What a wall, floor, attic or roof of a house built in an era is usually
    made of, layer by layer from one face to the other: inside to outside for a
    wall, top to bottom for a floor or an attic, outside to inside for a roof.
    These are typical assemblies for the era, not facts about one house, and
    stay marked as not yet checked against a source."""

    era: HouseEra
    kind: SectionKind
    title: str
    summary: str
    layers: list[SectionLayer] = Field(min_length=2)
    framing: list[FramingPart] = []
    """The framing members: typical for an older era, cited from the code for today's."""


class BuildupFile(_Strict):
    buildups: list[Buildup] = Field(min_length=1)
    existing: list[ExistingSection] = []
    """Typical assemblies of older houses, per era and kind, to show what is inside."""
    surfaces: dict[str, dict[str, list[str]]]
    """room -> surface -> build-ups offered as technologies; the first is the default."""

    @model_validator(mode="after")
    def _every_surface_offers_one(self) -> Self:
        for room, surfaces in self.surfaces.items():
            for surface, options in surfaces.items():
                if not options or len(set(options)) != len(options):
                    raise ValueError(f"{room}.{surface} needs distinct build-ups")
        seen = [(e.era, e.kind) for e in self.existing]
        if len(set(seen)) != len(seen):
            raise ValueError("each era and kind has one existing section")
        return self


def load_buildups(data_dir: Path) -> BuildupFile:
    return BuildupFile.model_validate(read_yaml(data_dir / "buildups.yaml"))


class _UniqueKeyLoader(yaml.SafeLoader):
    """Refuses a mapping that names the same key twice: plain YAML keeps the last one
    silently, so a repeated translation or id would hide the first."""


def _unique_mapping(loader: yaml.SafeLoader, node: yaml.Node) -> object:
    if not isinstance(node, yaml.MappingNode):
        raise yaml.constructor.ConstructorError(None, None, "expected a mapping", node.start_mark)
    seen: set[object] = set()
    for key_node, _ in node.value:
        key = loader.construct_object(key_node, deep=True)
        if key in seen:
            raise yaml.constructor.ConstructorError(
                None, None, f"the key {key!r} is repeated", key_node.start_mark
            )
        seen.add(key)
    return loader.construct_mapping(node, deep=True)


_UniqueKeyLoader.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _unique_mapping)


def read_yaml(path: Path) -> object:
    with path.open(encoding="utf-8") as handle:
        return yaml.load(handle, Loader=_UniqueKeyLoader)  # noqa: S506 - a SafeLoader


def load_vocabulary(data_dir: Path) -> Vocabulary:
    return Vocabulary.model_validate(read_yaml(data_dir / "vocabulary.yaml"))


def load_catalog_files(data_dir: Path) -> dict[Path, CatalogFile]:
    return {
        path: CatalogFile.model_validate(read_yaml(path))
        for path in sorted((data_dir / "catalog").glob("*.yaml"))
    }


ItemCategory = Literal[
    "cabinetry",
    "plumbing",
    "electrical",
    "lighting",
    "heating",
    "ventilation",
    "door",
    "window",
    "hardware",
    "trim",
    "framing",
    "insulation",
    "membrane",
    "roofing",
    "cladding",
    "decking",
    "concrete",
    "drainage",
    "tile",
    "drywall",
    "flooring",
    "paint",
    "sealant",
    "masonry",
    "stairs",
    "landscaping",
    "safety",
]


class Item(_Strict):
    """Something in the example house a person can click and go and buy."""

    id: str = Field(pattern=r"^[a-z][a-z0-9_]*$")
    name: str
    category: ItemCategory
    measure: Literal["each", "length"] = "each"
    """each: counted in pieces; length: bought by the metre, such as baseboard."""
    summary: str
    use: str | None = None
    """Where it goes and what it does, in a sentence, for someone new to the work."""
    search: str = Field(min_length=2)
    slot: str | None = None
    """A product slot (products.yaml item_products): the person may pick the brand."""


class ItemFile(_Strict):
    items: list[Item] = Field(min_length=1)

    @model_validator(mode="after")
    def _unique_ids(self) -> Self:
        ids = [item.id for item in self.items]
        duplicates = sorted({i for i in ids if ids.count(i) > 1})
        if duplicates:
            raise ValueError(f"duplicate item ids: {duplicates}")
        return self


def load_items(data_dir: Path) -> ItemFile:
    return ItemFile.model_validate(read_yaml(data_dir / "items.yaml"))


class Slot(_Strict):
    name: str


class Product(_Strict):
    """A product sold in Canada that can fill a slot, with its own rate."""

    id: str = Field(pattern=r"^[a-z][a-z0-9-]*$")
    slot: str
    brand: str
    name: str
    quantity: Quantity

    @model_validator(mode="after")
    def _rate_is_cited(self) -> Self:
        if self.quantity.basis != "manufacturer" or self.quantity.source is None:
            raise ValueError(f"product {self.id!r} needs a cited manufacturer rate")
        return self


class ItemPackage(_Strict):
    """How one item is sold by this product: its package and the store search."""

    package: Package | None = None
    """None when the item is bought by the piece, such as a fan."""
    search: str = Field(min_length=2)


class FanRating(_Strict):
    """One HVI-certified rating point of a fan."""

    setting: int | None = None
    """The speed setting (cfm) on fans with a selector."""
    in_wg: Decimal = Field(gt=0)
    """External static pressure, inches of water."""
    cfm: Decimal = Field(gt=0)
    sones: Decimal | None = Field(default=None, gt=0)


class Fan(_Strict):
    duct: int = Field(gt=0)
    """Round duct diameter at the fan's collar, mm."""
    ratings: list[FanRating] = Field(min_length=1)


class ItemProduct(_Strict):
    """A brand that can supply items of the house, such as pipe or cable."""

    id: str = Field(pattern=r"^[a-z][a-z0-9-]*$")
    slot: str
    brand: str
    name: str
    source: SourceRef
    """The data-sheet page that gives the packages."""
    items: dict[str, ItemPackage] = Field(min_length=1)
    swaps: dict[str, str] = Field(default_factory=dict)
    """Items this product needs in place of others, e.g. its own fitting rings."""
    fan: Fan | None = None
    """Ratings of an exhaust fan, checked against the building code."""


class ProductFile(_Strict):
    slots: dict[str, Slot]
    products: list[Product] = Field(min_length=1)
    item_products: list[ItemProduct] = Field(default_factory=list)

    @model_validator(mode="after")
    def _consistent(self) -> Self:
        every: list[Product | ItemProduct] = [*self.products, *self.item_products]
        ids = [p.id for p in every]
        if len(ids) != len(set(ids)):
            raise ValueError("duplicate product ids")
        for product in every:
            if product.slot not in self.slots:
                raise ValueError(f"product {product.id!r} uses unknown slot {product.slot!r}")
        for slot in self.slots:
            if not any(p.slot == slot for p in every):
                raise ValueError(f"slot {slot!r} has no product")
        layer_slots = {p.slot for p in self.products}
        for item_product in self.item_products:
            if item_product.slot in layer_slots:
                raise ValueError(f"slot {item_product.slot!r} mixes layer and item products")
        return self


def load_products(data_dir: Path) -> ProductFile:
    return ProductFile.model_validate(read_yaml(data_dir / "products.yaml"))


class Reference(_Strict):
    """An official web page a renovation fact was read from."""

    id: str
    title: str
    publisher: str
    url: HttpUrl
    retrieved_on: date


type FactKind = Literal["who", "permit", "code", "hazard", "waste", "grant"]


class AreaFact(_Strict):
    """Something to know before renovating an area, with the pages it rests on.

    `sources` name references in data/areas.yaml or documents in data/catalog/.
    """

    kind: FactKind
    text: str
    sources: list[str] = Field(min_length=1)
    status: VerificationStatus
    verified_by: str | None = None
    verified_on: date | None = None
    built_before: int | None = Field(default=None, gt=1800)
    """Only for houses built before this year."""
    until: date | None = None
    """The last day the fact holds, such as a grant's end; the app stops showing it after."""

    @model_validator(mode="after")
    def _review_is_complete(self) -> Self:
        verified = self.status is VerificationStatus.HUMAN_VERIFIED
        if verified != (self.verified_by is not None and self.verified_on is not None):
            raise ValueError("human_verified needs verified_by and verified_on, and only then")
        if len(set(self.sources)) != len(self.sources):
            raise ValueError(f"fact {self.text!r} cites a source twice")
        return self


class MaterialAnswer(_Strict):
    """One answer to an area's question, and the build-ups and items that fit it.

    Leaving out ``buildups`` keeps all of the area's build-ups, and ``buildups: []``
    keeps none (a door needs no wall build-up). ``items`` works the same way: left
    out, all items; ``items: []``, none (a floor alone needs no vanity). An answer
    that leaves out both keeps everything, as for "the whole room"."""

    label: str
    buildups: list[str] | None = None
    items: list[str] | None = None
    note: str | None = None
    """Advice that comes with this answer, such as what to fix first."""

    @model_validator(mode="after")
    def _picks_something(self) -> Self:
        if self.buildups == [] and self.items == []:
            raise ValueError(f"answer {self.label!r} picks neither build-ups nor items")
        return self


class MaterialChoice(_Strict):
    """A question that picks, from an area's build-ups and items, the ones that fit the job."""

    question: str
    answers: list[MaterialAnswer] = Field(min_length=2)


class AreaMaterials(_Strict):
    """What a renovation of an area takes: build-ups and items, by id."""

    buildups: list[str] = []
    items: list[str] = Field(min_length=1)
    choice: MaterialChoice | None = None

    @model_validator(mode="after")
    def _no_repeats(self) -> Self:
        for name, ids in (("build-up", self.buildups), ("item", self.items)):
            if len(ids) != len(set(ids)):
                raise ValueError(f"materials name a {name} twice")
        return self

    @model_validator(mode="after")
    def _choices_pick_from_the_build_ups(self) -> Self:
        if self.choice is None:
            return self
        for answer in self.choice.answers:
            extra = set(answer.buildups or []) - set(self.buildups)
            if extra:
                raise ValueError(f"answer {answer.label!r} picks build-ups the area lacks: {extra}")
            extra = set(answer.items or []) - set(self.items)
            if extra:
                raise ValueError(f"answer {answer.label!r} picks items the area lacks: {extra}")
        return self


class Area(_Strict):
    """A part of the house a person can choose to renovate."""

    id: str = Field(pattern=r"^[a-z][a-z0-9-]*$")
    name: str
    summary: str
    owner: Literal["yes", "partly", "no"]
    """Whether the owner of a single-family house may do the work themselves."""
    module: str | None = None
    """The room of the 3D house whose planner covers this area."""
    materials: AreaMaterials | None = None
    facts: list[AreaFact] = Field(min_length=1)

    @model_validator(mode="after")
    def _says_who_permit_and_code(self) -> Self:
        kinds = {fact.kind for fact in self.facts}
        for needed in ("who", "permit", "code"):
            if needed not in kinds:
                raise ValueError(f"area {self.id!r} has no {needed!r} fact")
        texts = [fact.text for fact in self.facts]
        if len(texts) != len(set(texts)):
            raise ValueError(f"area {self.id!r} repeats a fact")
        return self


class AreaFile(_Strict):
    references: list[Reference] = Field(min_length=1)
    shared: list[AreaFact] = []
    """Facts several areas reuse through YAML anchors; not shown by themselves."""
    areas: list[Area] = Field(min_length=1)

    @model_validator(mode="after")
    def _unique_ids(self) -> Self:
        for name, ids in (
            ("reference", [r.id for r in self.references]),
            ("area", [a.id for a in self.areas]),
        ):
            if len(ids) != len(set(ids)):
                raise ValueError(f"duplicate {name} ids")
        return self


def load_areas(data_dir: Path) -> AreaFile:
    return AreaFile.model_validate(read_yaml(data_dir / "areas.yaml"))


type PairingKind = Literal["works-with", "keep-apart", "check"]


class Pairing(_Strict):
    """How some materials behave together: use them together, keep them apart,
    or combine them only as the text says."""

    id: str = Field(pattern=r"^[a-z][a-z0-9-]*$")
    kind: PairingKind
    items: list[str] = Field(min_length=1)
    text: str
    sources: list[str] = Field(min_length=1)
    status: VerificationStatus


class Substitute(_Strict):
    """When `instead` can take the place of `item`."""

    item: str
    instead: str
    when: str
    sources: list[str] = Field(min_length=1)
    status: VerificationStatus

    @model_validator(mode="after")
    def _two_items(self) -> Self:
        if self.item == self.instead:
            raise ValueError(f"{self.item!r} cannot stand in for itself")
        return self


class PairingFile(_Strict):
    references: list[Reference] = Field(min_length=1)
    pairings: list[Pairing] = Field(min_length=1)
    substitutes: list[Substitute] = []

    @model_validator(mode="after")
    def _unique(self) -> Self:
        for name, ids in (
            ("reference", [r.id for r in self.references]),
            ("pairing", [p.id for p in self.pairings]),
            ("substitute", [f"{s.item}->{s.instead}" for s in self.substitutes]),
        ):
            if len(ids) != len(set(ids)):
                raise ValueError(f"duplicate {name} ids")
        return self


def load_pairings(data_dir: Path) -> PairingFile:
    return PairingFile.model_validate(read_yaml(data_dir / "pairings.yaml"))


type Placement = Literal["interior", "exterior", "both"]

type ApplicationField = Literal[
    "purpose",
    "rooms",
    "zones",
    "placement",
    "moisture",
    "substrates",
    "limits",
    "apply",
    "tools",
    "not_for",
    "label",
    "paintable",
]
"""The fields of a type of material that a source can back."""


class ApplicationReference(_Strict):
    """A manufacturer's data sheet or standard a type's facts were read from."""

    id: str = Field(pattern=r"^[a-z0-9][a-z0-9-]*$")
    title: str
    publisher: str
    url: HttpUrl
    version: str
    pages: int | None = Field(default=None, gt=0)
    """None: the sheet as read online had no page numbers."""
    retrieved_on: date


class FieldSource(_Strict):
    reference: str
    pages: list[int] = []
    """Empty: the whole sheet, which has no page numbers."""


class ApplicationType(_Strict):
    """One type of material within a group, sorted by where and what for it is
    used rather than by brand. A field without a source is an estimate."""

    id: str = Field(pattern=r"^[a-z][a-z0-9_]*$")
    name: str
    purpose: str
    rooms: list[str] = Field(min_length=1)
    zones: list[str] = Field(min_length=1)
    placement: Placement
    moisture: list[str] = Field(min_length=1)
    substrates: list[str] = Field(min_length=1)
    limits: list[str] = []
    apply: list[str] = []
    tools: list[str] = []
    not_for: list[str] = Field(min_length=1)
    label: list[str] = Field(min_length=1)
    """Words printed on the package, as sold in Quebec; kept as printed."""
    paintable: bool | None = None
    """None: no source says."""
    items: list[str] = Field(min_length=1)
    """The items in items.yaml of this type."""
    sources: dict[ApplicationField, list[FieldSource]] = {}
    status: VerificationStatus

    @model_validator(mode="after")
    def _sourced(self) -> Self:
        if not self.sources:
            raise ValueError(f"type {self.id!r} has no source for any field")
        return self


class ApplicationGroup(_Strict):
    id: str = Field(pattern=r"^[a-z][a-z0-9_]*$")
    name: str
    types: list[ApplicationType] = Field(min_length=1)


class ApplicationVocabulary(_Strict):
    rooms: dict[str, str] = Field(min_length=1)
    zones: dict[str, str] = Field(min_length=1)
    moisture: dict[str, str] = Field(min_length=1)
    substrates: dict[str, str] = Field(min_length=1)
    tools: dict[str, str] = Field(min_length=1)


class ApplicationFile(_Strict):
    vocabulary: ApplicationVocabulary
    references: list[ApplicationReference] = Field(min_length=1)
    groups: list[ApplicationGroup] = Field(min_length=1)

    @model_validator(mode="after")
    def _consistent(self) -> Self:
        refs = {r.id: r for r in self.references}
        if len(refs) != len(self.references):
            raise ValueError("duplicate reference ids")
        types = [t for g in self.groups for t in g.types]
        if len({g.id for g in self.groups}) != len(self.groups):
            raise ValueError("duplicate group ids")
        if len({t.id for t in types}) != len(types):
            raise ValueError("duplicate type ids")
        v = self.vocabulary
        for t in types:
            for name, values, known in (
                ("room", t.rooms, v.rooms),
                ("zone", t.zones, v.zones),
                ("moisture", t.moisture, v.moisture),
                ("substrate", t.substrates, v.substrates),
                ("tool", t.tools, v.tools),
            ):
                unknown = set(values) - known.keys()
                if unknown:
                    raise ValueError(f"type {t.id!r}: unknown {name} {sorted(unknown)}")
            for sources in t.sources.values():
                for source in sources:
                    ref = refs.get(source.reference)
                    if ref is None:
                        raise ValueError(
                            f"type {t.id!r} cites unknown reference {source.reference!r}"
                        )
                    if source.pages and ref.pages is None:
                        raise ValueError(f"type {t.id!r} cites pages of unnumbered {ref.id!r}")
                    if source.pages and ref.pages and max(source.pages) > ref.pages:
                        raise ValueError(
                            f"type {t.id!r} cites page {max(source.pages)} of {ref.pages} "
                            f"in {ref.id!r}"
                        )
        return self


def load_applications(data_dir: Path) -> ApplicationFile:
    return ApplicationFile.model_validate(read_yaml(data_dir / "applications.yaml"))


type ProcedureKind = Literal["repair", "build"]


class Procedure(_Strict):
    """The order of work for one repair or new build in a part of the house.
    General workmanship in plain steps, not the code: the area's facts carry who
    may do it, the permit and the code, with their sources."""

    id: str = Field(pattern=r"^[a-z][a-z0-9-]*$")
    area: str
    kind: ProcedureKind
    title: str
    steps: list[str] = Field(min_length=3)
    items: list[str] = []
    """The materials the work uses (items.yaml)."""

    @model_validator(mode="after")
    def _distinct_steps(self) -> Self:
        if len(self.steps) != len(set(self.steps)):
            raise ValueError(f"procedure {self.id!r} repeats a step")
        if len(self.items) != len(set(self.items)):
            raise ValueError(f"procedure {self.id!r} lists an item twice")
        return self


class ProcedureFile(_Strict):
    procedures: list[Procedure] = Field(min_length=1)

    @model_validator(mode="after")
    def _unique(self) -> Self:
        ids = [p.id for p in self.procedures]
        if len(ids) != len(set(ids)):
            raise ValueError("duplicate procedure ids")
        return self


def load_procedures(data_dir: Path) -> ProcedureFile:
    return ProcedureFile.model_validate(read_yaml(data_dir / "procedures.yaml"))


type KitPer = Literal["each", "width", "perimeter", "area"]


class KitPart(_Strict):
    """One part of a kit: an item and how much of it one object takes."""

    item: str
    per: KitPer
    """each: per object; width: per metre across it; perimeter: per metre round
    its front; area: per m² of its front."""
    amount: float = Field(gt=0)
    waste: float = Field(default=0, ge=0, lt=1)


class Kit(_Strict):
    """What it takes to install or replace one kind of object, beyond the object."""

    item: str
    note: str | None = None
    parts: list[KitPart] = Field(min_length=1)

    @model_validator(mode="after")
    def _distinct_parts(self) -> Self:
        ids = [p.item for p in self.parts]
        if len(ids) != len(set(ids)):
            raise ValueError(f"kit {self.item!r} lists a part twice")
        if self.item in ids:
            raise ValueError(f"kit {self.item!r} lists itself as a part")
        return self


class KitFile(_Strict):
    kits: list[Kit] = Field(min_length=1)

    @model_validator(mode="after")
    def _unique(self) -> Self:
        ids = [k.item for k in self.kits]
        if len(ids) != len(set(ids)):
            raise ValueError("an item has two kits")
        return self


def load_kits(data_dir: Path) -> KitFile:
    return KitFile.model_validate(read_yaml(data_dir / "kits.yaml"))


type CheckKind = Literal["ventilation", "lighting", "plumbing"]


class RequirementTable(_Strict):
    """A code table: row key -> column key -> one limit per entry of `columns`."""

    columns: list[float] = Field(min_length=1)
    rows: dict[str, dict[str, list[float]]] = Field(min_length=1)

    @model_validator(mode="after")
    def _rows_match_columns(self) -> Self:
        for row, cells in self.rows.items():
            for key, limits in cells.items():
                if len(limits) != len(self.columns):
                    raise ValueError(f"table row {row}/{key} has the wrong number of limits")
        return self


class Requirement(_Strict):
    """A rule of a code that the app checks, with the page it is on."""

    id: str = Field(min_length=1)
    """The article, sentence or table as the code numbers it."""
    document: str
    page: int = Field(gt=0)
    areas: list[str] = Field(min_length=1)
    check: CheckKind
    text: str
    value: float | None = None
    unit: str | None = None
    values: dict[str, float] | None = None
    table: RequirementTable | None = None
    status: VerificationStatus
    verified_by: str | None = None
    verified_on: date | None = None

    @model_validator(mode="after")
    def _limits_are_consistent(self) -> Self:
        verified = self.status is VerificationStatus.HUMAN_VERIFIED
        if verified != (self.verified_by is not None and self.verified_on is not None):
            raise ValueError("human_verified needs verified_by and verified_on, and only then")
        if self.value is not None and self.values is not None:
            raise ValueError(f"requirement {self.id!r} has both a value and values")
        if (self.value is not None or self.values is not None) and self.unit is None:
            raise ValueError(f"requirement {self.id!r} gives a limit without a unit")
        if len(set(self.areas)) != len(self.areas):
            raise ValueError(f"requirement {self.id!r} names an area twice")
        return self


class RequirementFile(_Strict):
    requirements: list[Requirement] = Field(min_length=1)

    @model_validator(mode="after")
    def _unique_ids(self) -> Self:
        ids = [r.id for r in self.requirements]
        if len(ids) != len(set(ids)):
            raise ValueError("duplicate requirement ids")
        return self


def load_requirements(data_dir: Path) -> RequirementFile:
    return RequirementFile.model_validate(read_yaml(data_dir / "requirements.yaml"))
