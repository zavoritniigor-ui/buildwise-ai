"""The things in the example house a person can click and buy (data/items.yaml)."""

from pathlib import Path

import pytest
from pydantic import ValidationError

from buildwise_api.catalog.schema import ItemFile, load_items

DATA_DIR = Path(__file__).resolve().parents[3] / "data"


def test_items_load_with_unique_ids() -> None:
    items = load_items(DATA_DIR).items
    assert len(items) == len({item.id for item in items})
    assert {
        "toilet",
        "interior_door",
        "window",
        "kitchen_sink",
        "duplex_receptacle",
        "baseboard",
    } <= {item.id for item in items}


def test_duplicate_item_ids_are_rejected() -> None:
    item = {
        "id": "toilet",
        "name": "Toilet",
        "category": "plumbing",
        "summary": "s",
        "search": "toilet",
    }
    with pytest.raises(ValidationError, match="duplicate"):
        ItemFile.model_validate({"items": [item, item]})


def test_an_item_needs_a_known_category() -> None:
    item = {"id": "x", "name": "X", "category": "toy", "summary": "s", "search": "xx"}
    with pytest.raises(ValidationError):
        ItemFile.model_validate({"items": [item]})


def test_the_building_envelope_has_items_to_buy() -> None:
    by_category: dict[str, set[str]] = {}
    for item in load_items(DATA_DIR).items:
        by_category.setdefault(item.category, set()).add(item.id)
    assert {"rigid_foam_board", "loose_fill_insulation"} <= by_category["insulation"]
    assert {"housewrap", "poly_vapour_barrier"} <= by_category["membrane"]
    assert "asphalt_shingle" in by_category["roofing"]
    assert "sump_pump" in by_category["drainage"]


def test_new_store_materials_say_where_they_go_and_what_for() -> None:
    by_id = {item.id: item for item in load_items(DATA_DIR).items}
    for item_id in ("joist_tape", "brick_tie", "sump_check_valve", "drywall_anchor", "doorbell"):
        assert by_id[item_id].use, item_id


def test_every_plumbing_ventilation_and_heating_item_says_where_it_goes() -> None:
    missing = [
        item.id
        for item in load_items(DATA_DIR).items
        if item.category in {"plumbing", "ventilation", "heating"} and not item.use
    ]
    assert missing == []


def test_every_fitting_and_finish_item_says_where_it_goes() -> None:
    categories = {
        "electrical",
        "lighting",
        "hardware",
        "safety",
        "door",
        "window",
        "stairs",
        "trim",
        "cabinetry",
    }
    missing = [
        item.id
        for item in load_items(DATA_DIR).items
        if item.category in categories and not item.use
    ]
    assert missing == []
