"""Surface build-ups and their per-surface quantities (data/buildups.yaml)."""

import json
from decimal import Decimal
from pathlib import Path

import pytest
from pydantic import ValidationError

from buildwise_api.catalog.schema import BuildupFile, FramingPart, Quantity, load_buildups

DATA_DIR = Path(__file__).resolve().parents[3] / "data"


def test_a_manufacturer_rate_must_cite_its_page() -> None:
    with pytest.raises(ValidationError, match="cite"):
        Quantity.model_validate(
            {"per": "area", "amount": 2, "unit": "kg", "basis": "manufacturer", "search": "x y"}
        )


def test_every_surface_of_the_demo_house_has_a_build_up() -> None:
    buildups = load_buildups(DATA_DIR)
    layout = json.loads((DATA_DIR.parent / "apps/web/src/house/layout.json").read_text())
    offered = {(room["id"], surface) for room in layout["rooms"] for surface in room["surfaces"]}
    assert offered == {
        (room, surface) for room, surfaces in buildups.surfaces.items() for surface in surfaces
    }
    assert buildups.surfaces["bathroom"] == {
        "floor": ["wet-floor-wood", "wet-floor-cement-board", "wet-floor-mapeguard"],
        "walls": [
            "tiled-wet-wall",
            "tiled-wall-cement-board",
            "tiled-wall-mapeguard",
            "painted-moisture-wall",
        ],
        "shower": ["curbless-shower-floor"],
        "ceiling": ["painted-moisture-ceiling"],
    }


def test_ditra_mortar_rates_come_from_the_handbook() -> None:
    """DITRA handbook p. 19: one 22.68 kg bag bonds 10.7 m² of DITRA and sets
    3.7 m² of tile on it (the conservative end of 3.7-4.6 m²)."""
    wet = next(b for b in load_buildups(DATA_DIR).buildups if b.id == "wet-floor-wood")
    rates = [
        layer.quantity
        for layer in wet.layers
        if layer.quantity is not None
        and layer.quantity.basis == "manufacturer"
        and layer.quantity.source is not None
        and layer.quantity.source.document == "ditra-handbook"
    ]
    assert [(float(q.amount), q.source.page if q.source else None) for q in rates] == [
        (2.12, 19),
        (6.13, 19),
    ]
    for q in rates:
        assert q.package is not None and float(q.package.size) == 22.68


def _rate(buildup_id: str, search: str) -> Quantity:
    buildup = next(b for b in load_buildups(DATA_DIR).buildups if b.id == buildup_id)
    found = [layer.quantity for layer in buildup.layers if layer.quantity]
    return next(q for q in found if q.search == search)


def test_liquid_membrane_and_paint_rates_come_from_their_data_sheets() -> None:
    redgard = _rate("tiled-wall-cement-board", "RedGard waterproofing membrane")
    assert redgard.basis == "manufacturer"
    assert redgard.source is not None and redgard.source.document == "redgard-sell-sheet"
    # 3.78 L covers 5.1 m2 as a waterproof membrane
    assert redgard.amount == Decimal("0.74")
    assert redgard.package is not None and redgard.package.size == Decimal("3.78")
    paint = _rate("painted-moisture-ceiling", "Benjamin Moore Aura Bath and Spa")
    # two coats at 32.5 m2 per 3.79 L
    assert paint.amount == Decimal("0.23")
    assert paint.source is not None and paint.source.page == 1


def test_gypsum_finishing_rates_come_from_the_cgc_handbook() -> None:
    for search, amount in (
        ("drywall joint tape", "1.13"),
        ("Sheetrock all purpose lite joint compound", "0.36"),
    ):
        rate = _rate("painted-moisture-wall", search)
        assert rate.amount == Decimal(amount)
        assert rate.source is not None
        assert (rate.source.document, rate.source.page) == ("cgc-handbook-ch03", 3)
    compound = _rate("painted-wall", "Sheetrock all purpose lite joint compound")
    assert compound.package is not None
    assert (compound.package.size, compound.package.kind) == (Decimal("17"), "pail")


def test_gypsum_board_is_counted_in_4x8_sheets() -> None:
    board = _rate("painted-wall", "Sheetrock drywall 1/2 4x8")
    assert board.package is not None and board.package.kind == "sheet"
    # 1220 x 2440 mm
    assert board.package.size == Decimal("2.97")


def test_wall_paint_rate_comes_from_regal_select() -> None:
    paint = _rate("painted-wall", "Benjamin Moore Regal Select")
    assert paint.basis == "manufacturer"
    # two coats at 37.1 m2 per 3.79 L
    assert paint.amount == Decimal("0.21")


def test_a_surface_must_offer_distinct_build_ups() -> None:
    with pytest.raises(ValidationError, match="distinct"):
        BuildupFile.model_validate(
            {
                "buildups": [
                    {
                        "id": "a",
                        "title": "A",
                        "summary": "s",
                        "layers": [{"role": "structure", "label": "Joists"}],
                    }
                ],
                "surfaces": {"bathroom": {"floor": ["a", "a"]}},
            }
        )


def test_grout_and_mortar_rates_follow_their_data_sheets() -> None:
    grout = _rate("wet-floor-wood", "Polyblend Plus sanded grout")
    # 11.34 kg bag grouts 32.3 m2 of 12 x 12 in tile with 1/8 in joints
    assert grout.amount == Decimal("0.36")
    assert grout.source is not None and grout.source.page == 9
    mortar = _rate("tiled-wall-cement-board", "VersaBond thinset mortar")
    # 22.68 kg bag covers 7.9 m2 with a 1/4 in square-notch trowel
    assert mortar.amount == Decimal("2.88")
    assert mortar.basis == "manufacturer"


def test_adhesive_sealant_and_mosaic_grout_follow_their_data_sheets() -> None:
    adhesive = _rate("dry-floor-wood", "LePage PL Premium construction adhesive")
    # a 6 mm bead runs 9.3 m from a 295 ml tube; joists 400 mm apart: 2.5 m per m2
    assert adhesive.amount == Decimal("0.27")
    assert adhesive.source is not None and adhesive.source.document == "pl-premium-tds"
    silicone = _rate("wet-floor-wood", "GE Silicone 2 kitchen bath")
    # a 5 mm bead runs 15.5 m from a 298 ml tube
    assert silicone.amount == Decimal("0.065")
    assert silicone.source is not None and silicone.source.page == 2
    mosaic = _rate("curbless-shower-floor", "Polyblend Plus sanded grout")
    # 11.34 kg bag grouts 8.9 m2 of 2 x 2 in mosaic with 1/8 in joints
    assert mosaic.amount == Decimal("1.27")


def test_no_tile_build_up_estimates_its_grout_any_more() -> None:
    for buildup in load_buildups(DATA_DIR).buildups:
        for layer in buildup.layers:
            if layer.role == "grout" and layer.quantity is not None:
                assert layer.quantity.basis == "manufacturer", buildup.id


def test_basement_build_ups_insulate_the_wall_and_let_the_slab_dry() -> None:
    by_id = {b.id: b for b in load_buildups(DATA_DIR).buildups}
    wall = by_id["basement-wall-foam"]
    assert [layer.role for layer in wall.layers].count("insulation") == 2
    # framing counts are estimates until a manufacturer or the code gives them
    framing = [layer for layer in wall.layers if layer.role == "structure" and layer.quantity]
    assert framing
    assert all(layer.quantity and layer.quantity.basis == "estimate" for layer in framing)
    floor = by_id["basement-floor-dimpled"]
    assert floor.layers[1].role == "membrane"


def test_the_roof_and_the_outside_walls_are_built_up_in_order() -> None:
    by_id = {b.id: b for b in load_buildups(DATA_DIR).buildups}
    roof = [layer.role for layer in by_id["asphalt-roof"].layers]
    assert roof.index("membrane") < roof.index("covering")
    attic = by_id["attic-floor-loose-fill"]
    assert any(layer.role == "insulation" for layer in attic.layers)
    wall = [layer.role for layer in by_id["exterior-wall-rainscreen"].layers]
    assert wall[0] == "structure" and wall.index("membrane") < wall.index("covering")


def test_the_deck_leaves_its_piers_to_the_design() -> None:
    deck = {b.id: b for b in load_buildups(DATA_DIR).buildups}["wood-deck"]
    piers = deck.layers[0]
    assert piers.role == "structure" and piers.quantity is None
    joists = deck.layers[1]
    assert joists.quantity is not None and joists.quantity.basis == "estimate"


def test_a_window_is_flashed_before_it_goes_in() -> None:
    window = {b.id: b for b in load_buildups(DATA_DIR).buildups}["window-install"]
    roles = [layer.role for layer in window.layers]
    assert roles.index("membrane") < roles.index("insulation")


def test_the_roof_counts_its_trims_along_its_edges() -> None:
    roof = next(b for b in load_buildups(DATA_DIR).buildups if b.id == "asphalt-roof")
    pers = {layer.quantity.per for layer in roof.layers if layer.quantity}
    assert {"area", "eaves", "rakes", "ridge"} <= pers


def test_every_era_shows_the_layers_of_each_part_of_the_house() -> None:
    existing = load_buildups(DATA_DIR).existing
    eras = ("before1960", "from1960", "from1970", "after1990", "new")
    kinds = ("exterior-wall", "floor", "attic", "roof")
    assert sorted((e.era, e.kind) for e in existing) == sorted(
        (era, kind) for era in eras for kind in kinds
    )
    for section in existing:
        # the framing is always one of the layers, as the trades draw it
        assert [layer.role for layer in section.layers].count("structure") == 1, section.title


def test_each_older_era_names_its_framing_and_today_cites_the_code() -> None:
    existing = load_buildups(DATA_DIR).existing
    for section in existing:
        assert section.framing, section.title
        if section.era == "new":
            # today's sizes come from the National Building Code, page by page
            for part in section.framing:
                assert part.source is not None and part.source.document == "nbc-2020", part.part
                assert part.clause, part.part
        else:
            assert any(f.spacing_mm for f in section.framing), section.title
            assert all(f.source is None for f in section.framing), section.title


def test_todays_wall_studs_come_from_the_stud_table() -> None:
    wall = next(
        s for s in load_buildups(DATA_DIR).existing if s.era == "new" and s.kind == "exterior-wall"
    )
    studs = next(f for f in wall.framing if f.part == "Studs")
    assert studs.clause == "Table 9.23.10.1"
    assert studs.source is not None and studs.source.page == 959
    assert "600 mm" in studs.size


def test_a_framing_part_cites_a_page_and_a_clause_together() -> None:
    with pytest.raises(ValidationError, match="both a page and a clause"):
        FramingPart.model_validate(
            {"part": "Studs", "size": "2x6", "source": {"document": "nbc-2020", "page": 959}}
        )


def test_an_era_and_kind_has_one_existing_section() -> None:
    data = {
        "buildups": [
            {"id": "x", "title": "X", "summary": "X", "layers": [{"role": "finish", "label": "X"}]}
        ],
        "surfaces": {},
        "existing": [
            {
                "era": "from1960",
                "kind": "roof",
                "title": "R",
                "summary": "R",
                "layers": [
                    {"role": "covering", "label": "A", "thickness_mm": 6},
                    {"role": "structure", "label": "B", "thickness_mm": 140},
                ],
            }
        ]
        * 2,
    }
    with pytest.raises(ValidationError, match="one existing section"):
        BuildupFile.model_validate(data)
