"""Every type of material, by where and what for it is used (data/applications.yaml)."""

from pathlib import Path
from typing import Any

import pytest
from pydantic import ValidationError

from buildwise_api.catalog.schema import ApplicationFile, load_applications, load_items

DATA_DIR = Path(__file__).resolve().parents[3] / "data"

VOCABULARY = {
    "rooms": {"bathroom": "Bathroom"},
    "zones": {"shower": "Shower"},
    "moisture": {"wet": "Wet"},
    "substrates": {"ceramic": "Ceramic"},
    "tools": {"caulking_gun": "Caulking gun"},
}

REFERENCE = {
    "id": "a-sheet",
    "title": "A data sheet",
    "publisher": "A maker",
    "url": "https://example.com/sheet.pdf",
    "version": "2026",
    "pages": 2,
    "retrieved_on": "2026-12-19",
}


def _file(**changes: Any) -> dict[str, Any]:
    kind: dict[str, Any] = {
        "id": "a_silicone",
        "name": "A silicone",
        "purpose": "Seals.",
        "rooms": ["bathroom"],
        "zones": ["shower"],
        "placement": "interior",
        "moisture": ["wet"],
        "substrates": ["ceramic"],
        "not_for": ["Pools."],
        "label": ["100% silicone"],
        "items": ["silicone_sealant"],
        "sources": {"purpose": [{"reference": "a-sheet", "pages": [1]}]},
        "status": "ai_extracted",
    }
    kind.update(changes)
    return {
        "vocabulary": VOCABULARY,
        "references": [REFERENCE],
        "groups": [{"id": "sealants", "name": "Sealants", "types": [kind]}],
    }


def test_sealants_are_sorted_into_types_with_known_items_and_sources() -> None:
    applications = load_applications(DATA_DIR)
    known = {item.id for item in load_items(DATA_DIR).items}
    sealants = next(g for g in applications.groups if g.id == "sealants")
    assert len(sealants.types) == 16
    for kind in sealants.types:
        assert set(kind.items) <= known, kind.id
        assert kind.sources, kind.id
        assert kind.not_for, kind.id


def test_every_sealant_item_has_a_type() -> None:
    typed = {i for g in load_applications(DATA_DIR).groups for t in g.types for i in t.items}
    helpers = {"weatherstripping", "door_sweep", "backer_rod", "outlet_gasket"}
    sealants = {
        item.id
        for item in load_items(DATA_DIR).items
        if item.category == "sealant" and item.id not in helpers
    }
    assert sealants - typed == set()


def test_the_bathroom_types_say_where_they_must_not_go() -> None:
    kinds = {t.id: t for g in load_applications(DATA_DIR).groups for t in g.types}
    assert "shower" in kinds["sanitary_silicone"].zones
    assert "shower" not in kinds["acrylic_caulk"].zones
    assert any("aquarium" in text for text in kinds["sanitary_silicone"].not_for)
    assert kinds["sanitary_silicone"].paintable is False


def test_a_type_needs_a_source() -> None:
    with pytest.raises(ValidationError, match="no source"):
        ApplicationFile.model_validate(_file(sources={}))


def test_a_value_outside_the_vocabulary_is_rejected() -> None:
    with pytest.raises(ValidationError, match="unknown zone"):
        ApplicationFile.model_validate(_file(zones=["pool"]))


def test_a_page_past_the_end_of_the_sheet_is_rejected() -> None:
    with pytest.raises(ValidationError, match="page 3 of 2"):
        ApplicationFile.model_validate(
            _file(sources={"limits": [{"reference": "a-sheet", "pages": [3]}]})
        )


def test_an_unknown_reference_is_rejected() -> None:
    with pytest.raises(ValidationError, match="unknown reference"):
        ApplicationFile.model_validate(
            _file(sources={"limits": [{"reference": "elsewhere", "pages": [1]}]})
        )


def test_fillers_keep_gypsum_out_of_the_wet_and_say_when_they_set() -> None:
    kinds = {t.id: t for g in load_applications(DATA_DIR).groups for t in g.types}
    fillers = next(g for g in load_applications(DATA_DIR).groups if g.id == "fillers")
    assert len(fillers.types) == 9
    assert "wet" not in kinds["setting_compound"].moisture
    assert any("85 to 130" in text for text in kinds["setting_compound"].limits)
    assert any("mesh tape" in text for text in kinds["all_purpose_compound"].not_for)


def test_a_sheet_without_page_numbers_is_cited_whole() -> None:
    unnumbered = {**REFERENCE, "pages": None}
    data = _file(sources={"purpose": [{"reference": "a-sheet"}]})
    data["references"] = [unnumbered]
    ApplicationFile.model_validate(data)
    data = _file(sources={"purpose": [{"reference": "a-sheet", "pages": [1]}]})
    data["references"] = [unnumbered]
    with pytest.raises(ValidationError, match="unnumbered"):
        ApplicationFile.model_validate(data)


def test_concrete_mixes_keep_type_s_and_type_n_apart() -> None:
    groups = {g.id: g for g in load_applications(DATA_DIR).groups}
    kinds = {t.id: t for t in groups["concrete"].types}
    assert len(kinds) == 10
    assert "ground" in kinds["mortar_type_s"].moisture
    assert "ground" not in kinds["mortar_type_n"].moisture
    assert kinds["self_levelling_underlayment"].placement == "interior"
    assert "immersed" in kinds["hydraulic_cement"].moisture


def test_adhesives_say_which_grout_fits_which_joint() -> None:
    groups = {g.id: g for g in load_applications(DATA_DIR).groups}
    kinds = {t.id: t for t in groups["adhesives"].types}
    assert len(kinds) == 12
    assert "shower" in kinds["epoxy_grout"].zones
    assert any("3 mm" in text for text in kinds["unsanded_grout"].not_for)
    assert any("foam" in text for text in kinds["subfloor_adhesive"].not_for)


def test_tile_types_keep_wall_tile_off_floors() -> None:
    groups = {g.id: g for g in load_applications(DATA_DIR).groups}
    kinds = {t.id: t for t in groups["tile"].types}
    assert len(kinds) == 7
    assert "floor" not in kinds["glazed_wall_tile"].zones
    assert any("Floors" in text for text in kinds["glazed_wall_tile"].not_for)
    assert "shower" not in kinds["rigid_vinyl_plank"].zones
    assert any("0.42" in text for text in kinds["porcelain_tile"].limits)
    assert kinds["glass_tile"].placement == "interior"


def test_paints_say_how_they_are_applied() -> None:
    groups = {g.id: g for g in load_applications(DATA_DIR).groups}
    kinds = {t.id: t for t in groups["paints"].types}
    assert len(kinds) == 10
    assert "hvlp" in kinds["waterborne_alkyd_enamel"].tools
    assert any("psi" in text for text in kinds["shellac_primer"].apply)
    assert kinds["oil_wood_stain"].placement == "interior"
    assert any("fire" in text for text in kinds["oil_wood_stain"].limits)


def test_membranes_keep_vapour_and_air_barriers_apart() -> None:
    groups = {g.id: g for g in load_applications(DATA_DIR).groups}
    kinds = {t.id: t for t in groups["membranes"].types}
    assert len(kinds) == 9
    assert any("vapour barrier" in text for text in kinds["house_wrap"].not_for)
    assert any("warm side" in text for text in kinds["poly_vapour_barrier"].limits)
    assert kinds["ice_water_underlayment"].placement == "exterior"


def test_boards_floors_and_roofing_keep_their_limits() -> None:
    groups = {g.id: g for g in load_applications(DATA_DIR).groups}
    kinds = {t.id: t for t in groups["boards_floors_roofing"].types}
    assert len(kinds) == 6
    assert any("showers" in text for text in kinds["moisture_resistant_drywall"].not_for)
    assert any("2:12" in text for text in kinds["laminated_asphalt_shingle"].not_for)
    assert "basement" not in kinds["solid_hardwood_floor"].rooms


def test_wood_pipes_and_cables_name_their_ratings() -> None:
    groups = {g.id: g for g in load_applications(DATA_DIR).groups}
    kinds = {t.id: t for t in groups["wood_pipes_cables"].types}
    assert len(kinds) == 7
    assert any("UC4.1" in text for text in kinds["treated_wood_above_ground"].not_for)
    assert any("GFCI" in text for text in kinds["bath_exhaust_ducting"].limits)
    assert any("90 °C" in text for text in kinds["nmd90_cable"].limits)
