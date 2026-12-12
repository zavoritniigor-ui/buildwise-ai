"""What it takes to install or replace each object (data/kits.yaml)."""

from pathlib import Path

import pytest
from pydantic import ValidationError

from buildwise_api.catalog.schema import Kit, KitFile, load_items, load_kits

DATA_DIR = Path(__file__).resolve().parents[3] / "data"


def test_kits_name_known_items() -> None:
    known = {item.id for item in load_items(DATA_DIR).items}
    for kit in load_kits(DATA_DIR).kits:
        assert kit.item in known, kit.item
        assert {part.item for part in kit.parts} <= known, kit.item


def test_a_window_is_flashed_and_trimmed_round_its_perimeter() -> None:
    window = next(k for k in load_kits(DATA_DIR).kits if k.item == "window")
    per = {part.item: part.per for part in window.parts}
    assert per["window_flashing_tape"] == "perimeter"
    assert per["window_casing"] == "perimeter"


def test_a_kit_lists_each_part_once_and_not_itself() -> None:
    part = {"item": "shims", "per": "each", "amount": 1}
    with pytest.raises(ValidationError):
        Kit.model_validate({"item": "window", "parts": [part, part]})
    with pytest.raises(ValidationError):
        Kit.model_validate(
            {"item": "window", "parts": [{"item": "window", "per": "each", "amount": 1}]}
        )


def test_an_item_has_one_kit_and_waste_stays_below_one() -> None:
    kit = {"item": "toilet", "parts": [{"item": "shims", "per": "each", "amount": 1}]}
    with pytest.raises(ValidationError):
        KitFile.model_validate({"kits": [kit, kit]})
    with pytest.raises(ValidationError):
        Kit.model_validate(
            {"item": "toilet", "parts": [{"item": "shims", "per": "each", "amount": 1, "waste": 1}]}
        )
