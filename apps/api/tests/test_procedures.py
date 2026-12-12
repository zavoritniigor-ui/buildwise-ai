"""The order of work for repairs and new builds in each area (data/procedures.yaml)."""

import re
from pathlib import Path

import pytest
from pydantic import ValidationError

from buildwise_api.catalog.schema import ProcedureFile, load_areas, load_items, load_procedures

DATA_DIR = Path(__file__).resolve().parents[3] / "data"


def test_every_area_has_a_repair_and_a_new_build() -> None:
    procedures = load_procedures(DATA_DIR).procedures
    for area in load_areas(DATA_DIR).areas:
        kinds = {p.kind for p in procedures if p.area == area.id}
        assert kinds == {"repair", "build"}, area.id


def test_procedures_name_known_areas_and_items() -> None:
    areas = {area.id for area in load_areas(DATA_DIR).areas}
    known = {item.id for item in load_items(DATA_DIR).items}
    for procedure in load_procedures(DATA_DIR).procedures:
        assert procedure.area in areas, procedure.id
        assert set(procedure.items) <= known, procedure.id


def test_steps_state_no_code_values() -> None:
    # sizes, depths and clauses belong in the area's sourced facts, not in a step
    measure = re.compile(r"\d+(\.\d+)?\s*(mm|cm|m|in|ft|%|°)\b|\b\d+(\.\d+){1,}\b")
    for procedure in load_procedures(DATA_DIR).procedures:
        for step in procedure.steps:
            assert not measure.search(step), (procedure.id, step)


def test_a_procedure_needs_distinct_steps() -> None:
    step = "Do the work."
    with pytest.raises(ValidationError):
        ProcedureFile.model_validate(
            {
                "procedures": [
                    {
                        "id": "x",
                        "area": "bathroom",
                        "kind": "repair",
                        "title": "X",
                        "steps": [step, step, "Check it."],
                    }
                ]
            }
        )
