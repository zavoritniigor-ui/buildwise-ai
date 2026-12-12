"""The parts of a house a person can renovate, and the facts shown for each."""

from pathlib import Path

import pytest
from pydantic import ValidationError

from buildwise_api.catalog.export import snapshot
from buildwise_api.catalog.schema import (
    AreaFile,
    AreaMaterials,
    load_areas,
    load_buildups,
    load_catalog_files,
    load_items,
)
from buildwise_api.db.models import VerificationStatus

DATA = Path(__file__).resolve().parents[3] / "data"


def test_every_fact_cites_a_known_page() -> None:
    areas = load_areas(DATA)
    documents = {d.id for c in load_catalog_files(DATA).values() for d in c.documents}
    known = {r.id for r in areas.references} | documents
    for area in areas.areas:
        for fact in area.facts:
            assert set(fact.sources) <= known, (area.id, fact.text)


def test_every_reference_is_cited() -> None:
    areas = load_areas(DATA)
    cited = {s for area in areas.areas for fact in area.facts for s in fact.sources}
    assert sorted(r.id for r in areas.references if r.id not in cited) == []


def test_the_house_is_covered() -> None:
    ids = [area.id for area in load_areas(DATA).areas]
    assert len(ids) == 12
    assert ids[0] == "bathroom"


def test_the_rooms_of_the_3d_house_have_planners() -> None:
    assert {a.id: a.module for a in load_areas(DATA).areas if a.module} == {
        "bathroom": "bathroom",
        "kitchen": "kitchen",
        "living-bedroom": "living",
        "basement": "family",
        "attic-roof": "attic",
        "exterior-walls": "facade",
        "porches-yard": "porch",
    }


def test_materials_name_known_buildups_and_items() -> None:
    buildups = {b.id for b in load_buildups(DATA).buildups}
    items = {i.id for i in load_items(DATA).items}
    areas = load_areas(DATA).areas
    assert all(area.materials for area in areas), "every part of the house lists materials"
    for area in areas:
        assert area.materials is not None
        assert set(area.materials.buildups) <= buildups, area.id
        assert set(area.materials.items) <= items, area.id


def test_materials_never_repeat() -> None:
    with pytest.raises(ValidationError, match="twice"):
        AreaMaterials.model_validate({"items": ["toilet", "toilet"]})


def test_electrical_work_is_never_offered_as_diy() -> None:
    electrical = next(a for a in load_areas(DATA).areas if a.id == "electrical")
    assert electrical.owner == "no"


def test_asbestos_warnings_are_for_older_houses() -> None:
    for area in load_areas(DATA).areas:
        for fact in area.facts:
            if "asbestos" in fact.text.lower() and fact.kind == "hazard":
                assert fact.built_before == 1990, fact.text


def test_no_fact_claims_a_person_checked_it_yet() -> None:
    """Facts were gathered by an AI from the cited pages; a person has not reviewed them."""
    statuses = {f.status for a in load_areas(DATA).areas for f in a.facts}
    assert statuses == {VerificationStatus.AI_EXTRACTED}


def test_the_snapshot_carries_areas_and_their_pages() -> None:
    snap = snapshot(DATA)
    assert isinstance(snap, dict)
    areas = snap["areas"]
    references = snap["references"]
    assert isinstance(areas, list) and isinstance(references, dict)
    assert len(areas) == 12
    assert "rbq-own-house" in references


def _file(**area: object) -> dict[str, object]:
    fact = {"kind": "who", "text": "t", "sources": ["r"], "status": "ai_extracted"}
    return {
        "references": [
            {
                "id": "r",
                "title": "T",
                "publisher": "P",
                "url": "https://example.com/",
                "retrieved_on": "2026-12-11",
            }
        ],
        "areas": [
            {
                "id": "a",
                "name": "A",
                "summary": "S",
                "owner": "yes",
                "facts": [
                    fact,
                    {**fact, "kind": "permit", "text": "p"},
                    {**fact, "kind": "code", "text": "c"},
                ],
            }
            | area
        ],
    }


def test_the_schema_accepts_a_minimal_area() -> None:
    AreaFile.model_validate(_file())


def test_an_area_must_say_who_may_do_the_work() -> None:
    no_who = [{"kind": "permit", "text": "p", "sources": ["r"], "status": "ai_extracted"}]
    with pytest.raises(ValidationError, match="no 'who' fact"):
        AreaFile.model_validate(_file(facts=no_who))


def test_a_verified_fact_names_who_checked_it() -> None:
    fact = {"kind": "who", "text": "t", "sources": ["r"], "status": "human_verified"}
    with pytest.raises(ValidationError, match="verified_by"):
        AreaFile.model_validate(_file(facts=[fact]))


def test_an_answer_picks_only_the_areas_own_build_ups() -> None:
    choice = {
        "question": "Q?",
        "answers": [{"label": "A", "buildups": ["x"]}, {"label": "B", "buildups": ["y"]}],
    }
    AreaMaterials.model_validate({"buildups": ["x", "y"], "items": ["i"], "choice": choice})
    with pytest.raises(ValidationError, match="lacks"):
        AreaMaterials.model_validate({"buildups": ["x"], "items": ["i"], "choice": choice})


def test_an_answer_may_pick_items_but_not_nothing() -> None:
    def choice(*answers: dict[str, object]) -> dict[str, object]:
        return {"question": "Q?", "answers": list(answers)}

    pipes = choice({"label": "A", "items": ["i"]}, {"label": "B", "items": ["j"]})
    AreaMaterials.model_validate({"items": ["i", "j"], "choice": pipes})
    with pytest.raises(ValidationError, match="items the area lacks"):
        AreaMaterials.model_validate({"items": ["i"], "choice": pipes})
    empty = choice({"label": "A", "buildups": [], "items": []}, {"label": "B", "items": ["i"]})
    with pytest.raises(ValidationError, match="neither"):
        AreaMaterials.model_validate({"items": ["i"], "choice": empty})


def test_an_answer_may_keep_no_build_ups() -> None:
    window = {"label": "Window", "buildups": ["w"], "items": ["i"]}
    door = {"label": "Door", "buildups": [], "items": ["j"]}
    question = {"question": "Q?", "answers": [window, door]}
    materials = AreaMaterials.model_validate(
        {"buildups": ["w"], "items": ["i", "j"], "choice": question}
    )
    assert materials.choice is not None
    assert [a.buildups for a in materials.choice.answers] == [["w"], []]
    nothing = {"question": "Q?", "answers": [{"label": "A", "buildups": [], "items": []}, window]}
    with pytest.raises(ValidationError, match="neither"):
        AreaMaterials.model_validate({"buildups": ["w"], "items": ["i"], "choice": nothing})


def test_an_answer_may_keep_no_items_or_everything() -> None:
    floor = {"label": "Floor", "buildups": ["f"], "items": []}
    whole = {"label": "Whole room"}
    question = {"question": "Q?", "answers": [floor, whole]}
    materials = AreaMaterials.model_validate(
        {"buildups": ["f"], "items": ["i"], "choice": question}
    )
    assert materials.choice is not None
    assert [(a.buildups, a.items) for a in materials.choice.answers] == [
        (["f"], []),
        (None, None),
    ]


def test_the_snapshot_carries_each_areas_question() -> None:
    snap = snapshot(DATA)
    assert isinstance(snap, dict)
    areas = snap["areas"]
    assert isinstance(areas, list)
    basement = next(a for a in areas if isinstance(a, dict) and a["id"] == "basement")
    materials = basement["materials"]
    assert isinstance(materials, dict)
    choice = materials["choice"]
    assert isinstance(choice, dict)
    answers = choice["answers"]
    assert isinstance(answers, list)
    damp = answers[1]
    assert isinstance(damp, dict)
    assert damp["label"] == "Yes, damp or water"
    note = damp["note"]
    assert isinstance(note, str) and "fix where the water comes from" in note


def test_a_grant_with_an_end_date_says_so() -> None:
    """A fact with `until` must name that day in its text, so the reader sees it too."""
    for area in load_areas(DATA).areas:
        for fact in area.facts:
            if fact.until is not None:
                assert fact.until.strftime("%B") in fact.text, fact.text
                assert str(fact.until.year) in fact.text, fact.text
