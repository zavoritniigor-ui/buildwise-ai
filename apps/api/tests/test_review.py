"""The review queue lists every fact a person still has to check."""

from pathlib import Path

from buildwise_api.catalog.review import collect, render

ROOT = Path(__file__).resolve().parents[3]
QUEUE = ROOT / "docs" / "review-queue.md"


def test_review_queue_is_up_to_date() -> None:
    assert QUEUE.read_text(encoding="utf-8") == render(ROOT / "data"), (
        "Regenerate it: cd apps/api && uv run python -m buildwise_api.catalog.review "
        "../../data ../../docs/review-queue.md"
    )


def test_every_fact_to_check_names_a_page_or_a_web_page() -> None:
    facts, _ = collect(ROOT / "data")
    assert facts
    for fact in facts:
        assert fact.page >= 0
        assert fact.where


def test_the_queue_includes_code_requirements_and_area_facts() -> None:
    text = render(ROOT / "data")
    assert "9.32.3.7.(4): A bathroom fan exhausts at least 25 L/s." in text
    assert "| areas.yaml |" in text
