from __future__ import annotations

import pytest

from app.ai.schemas.roadmap_output import DraftNode, DraftPhase, RoadmapDraftOutput
from app.schemas.common import PlanningMode, RoadmapCategory
from app.schemas.source import SourceSegment
from app.services.completeness_service import audit_roadmap_completeness
from app.services.planning_engine import classify_roadmap_strategy


@pytest.mark.parametrize(
    ("text", "expected_category", "expected_mode"),
    [
        (
            "Daily routine: wake up at 06:30, brush teeth, exercise daily, lunch, dinner, sleep.",
            RoadmapCategory.DAILY_ROUTINE,
            PlanningMode.RECURRING_CADENCE,
        ),
        (
            "Unit 1: Algorithms syllabus, chapter 2 prerequisites, question bank, "
            "revision before midterm exam.",
            RoadmapCategory.ACADEMIC,
            PlanningMode.HYBRID,
        ),
        (
            "Build FastAPI backend API, PostgreSQL database schema, React frontend, "
            "unit test suite, Docker deployment.",
            RoadmapCategory.SOFTWARE_PROJECT,
            PlanningMode.DEPENDENCY_DAG,
        ),
        (
            "Travel itinerary: book flight and hotel accommodation, airport transfer, "
            "Day 1 sightseeing trip.",
            RoadmapCategory.TRAVEL,
            PlanningMode.CHRONOLOGICAL,
        ),
        (
            "Business plan: market research, competitor analysis, pricing, business model, "
            "marketing, financial plan.",
            RoadmapCategory.BUSINESS_PLAN,
            PlanningMode.MILESTONE_PHASED,
        ),
        (
            "Fitness plan: weekly strength training workout, recovery stretching, "
            "nutrition protein goals.",
            RoadmapCategory.FITNESS_WELLNESS,
            PlanningMode.RECURRING_CADENCE,
        ),
        (
            "Organize my garage storage boxes and label seasonal items cleanly.",
            RoadmapCategory.GENERAL,
            PlanningMode.MILESTONE_PHASED,
        ),
    ],
)
def test_classifies_all_universal_categories_and_modes(
    text: str,
    expected_category: RoadmapCategory,
    expected_mode: PlanningMode,
) -> None:
    decision = classify_roadmap_strategy(text)
    assert decision.category == expected_category
    assert decision.planning_mode == expected_mode


def test_respects_explicit_user_preferences() -> None:
    decision = classify_roadmap_strategy(
        "Build FastAPI backend API and database schema.",
        preferred_category=RoadmapCategory.LEARNING,
        preferred_planning_mode=PlanningMode.CHRONOLOGICAL,
    )
    assert decision.category == RoadmapCategory.LEARNING
    assert decision.planning_mode == PlanningMode.CHRONOLOGICAL
    assert decision.confidence == "explicit"


def test_flags_ambiguous_sparse_input() -> None:
    decision = classify_roadmap_strategy("Do stuff soon")
    assert decision.category == RoadmapCategory.GENERAL
    assert decision.confidence == "low"
    assert len(decision.ambiguity_warnings) >= 1


def test_completeness_audit_preserves_unmapped_segments_honestly() -> None:
    segments = [
        SourceSegment(segment_id="seg-1", text="Book flights to Tokyo and reserve Shibuya hotel."),
        SourceSegment(
            segment_id="seg-2",
            page=2,
            text="Renew passport six months before international departure date.",
        ),
    ]
    draft = RoadmapDraftOutput(
        title="Tokyo Trip",
        category=RoadmapCategory.TRAVEL,
        planning_mode=PlanningMode.CHRONOLOGICAL,
        phases=[DraftPhase(temp_id="p1", title="Booking")],
        nodes=[
            DraftNode(
                temp_id="n1",
                phase_temp_id="p1",
                title="Book flights and hotel",
                description="Reserve Shibuya hotel near station.",
                estimated_minutes=60,
                source_refs=["seg-1"],
            )
        ],
    )

    report = audit_roadmap_completeness(segments=segments, draft=draft)

    assert report.total_segments == 2
    assert report.covered_segments == 1
    assert report.coverage_pct == 50.0
    assert report.unmapped_segment_ids == ["seg-2"]
    assert len(report.preserved_source_notes) == 1
    assert "page 2" in report.preserved_source_notes[0]
    assert any("not be fully covered" in w for w in report.warnings)
    assert any("AI-suggested" in w for w in report.warnings)
