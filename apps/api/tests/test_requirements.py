"""The code rules the app checks, kept as data with the page each is on."""

from pathlib import Path

import pytest
from pydantic import ValidationError

from buildwise_api.catalog.export import snapshot
from buildwise_api.catalog.schema import (
    Requirement,
    RequirementTable,
    load_areas,
    load_catalog_files,
    load_requirements,
)

DATA = Path(__file__).resolve().parents[3] / "data"


def test_every_requirement_is_on_a_page_of_its_code() -> None:
    pages = {d.id: d.pages for c in load_catalog_files(DATA).values() for d in c.documents}
    for req in load_requirements(DATA).requirements:
        assert req.document in pages, req.id
        assert 0 < req.page <= pages[req.document], req.id


def test_every_requirement_names_known_areas_starting_with_the_bathroom() -> None:
    areas = {a.id for a in load_areas(DATA).areas}
    for req in load_requirements(DATA).requirements:
        assert set(req.areas) <= areas, req.id
        assert req.areas[0] == "bathroom", req.id


def test_the_checks_limits_are_in_the_data() -> None:
    by_id = {r.id: r for r in load_requirements(DATA).requirements}
    assert by_id["9.32.3.7.(4)"].value == 25
    assert by_id["Table 9.32.3.10.-B"].value == 3.5
    assert by_id["Table 2.4.9.3"].values == {"lavatory": 1.25, "shower": 2, "water_closet": 3}
    table = by_id["Table 9.32.3.11.-A"].table
    assert table is not None
    assert table.columns == [7, 15, 25, 35, 50, 75, 100]
    assert table.rows["62.5"]["100"][2] == 8


def test_the_snapshot_carries_the_requirements() -> None:
    snap = snapshot(DATA)
    assert isinstance(snap, dict)
    requirements = snap["requirements"]
    assert isinstance(requirements, list)
    assert len(requirements) == len(load_requirements(DATA).requirements)


def test_a_limit_needs_a_unit() -> None:
    with pytest.raises(ValidationError):
        Requirement.model_validate(
            {
                "id": "x",
                "document": "qc-building-2020",
                "page": 1,
                "areas": ["bathroom"],
                "check": "ventilation",
                "text": "x",
                "value": 1,
                "status": "ai_extracted",
            }
        )


def test_a_table_row_has_one_limit_per_column() -> None:
    with pytest.raises(ValidationError):
        RequirementTable.model_validate({"columns": [1, 2], "rows": {"25": {"75": [1]}}})
