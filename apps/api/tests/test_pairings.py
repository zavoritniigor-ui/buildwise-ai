"""Which materials go together or stand in for each other (data/pairings.yaml)."""

from pathlib import Path

import pytest
from pydantic import ValidationError

from buildwise_api.catalog.schema import (
    PairingFile,
    load_applications,
    load_items,
    load_pairings,
)

DATA_DIR = Path(__file__).resolve().parents[3] / "data"

REFERENCE = {
    "id": "page",
    "title": "A page",
    "publisher": "Someone",
    "url": "https://example.com/page",
    "retrieved_on": "2026-12-12",
}


def test_pairings_name_known_items_and_cite_their_sources() -> None:
    pairings = load_pairings(DATA_DIR)
    known = {item.id for item in load_items(DATA_DIR).items}
    references = {r.id for r in pairings.references} | {
        r.id for r in load_applications(DATA_DIR).references
    }
    for pairing in pairings.pairings:
        assert set(pairing.items) <= known, pairing.id
        assert set(pairing.sources) <= references, pairing.id
    for sub in pairings.substitutes:
        assert {sub.item, sub.instead} <= known
        assert set(sub.sources) <= references


def test_treated_wood_warns_about_its_fasteners() -> None:
    pairings = load_pairings(DATA_DIR).pairings
    rule = next(p for p in pairings if p.id == "treated-wood-fasteners")
    assert "pressure_treated_lumber" in rule.items
    assert "hot-dip galvanized" in rule.text


def test_insulation_is_kept_off_recessed_lights() -> None:
    pairings = load_pairings(DATA_DIR).pairings
    rule = next(p for p in pairings if p.id == "insulation-clear-of-hot-parts")
    assert rule.kind == "keep-apart"
    assert {"loose_fill_insulation", "recessed_light"} <= set(rule.items)
    assert "fire hazard" in rule.text


def test_an_item_cannot_stand_in_for_itself() -> None:
    with pytest.raises(ValidationError, match="itself"):
        PairingFile.model_validate(
            {
                "references": [REFERENCE],
                "pairings": [
                    {
                        "id": "a-rule",
                        "kind": "check",
                        "items": ["toilet"],
                        "text": "Text.",
                        "sources": ["page"],
                        "status": "ai_extracted",
                    }
                ],
                "substitutes": [
                    {
                        "item": "toilet",
                        "instead": "toilet",
                        "when": "Never.",
                        "sources": ["page"],
                        "status": "ai_extracted",
                    }
                ],
            }
        )
