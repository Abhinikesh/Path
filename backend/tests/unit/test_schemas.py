from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.ai.state import PipelineState
from app.schemas.generation import NodeChangeProposal, ReassessmentProposal
from app.schemas.node import PROTECTED_NODE_FIELDS, RoadmapNodeUpdate
from app.schemas.roadmap import RoadmapCreateRequest


def test_node_update_rejects_invalid_time_of_day() -> None:
    with pytest.raises(ValidationError):
        RoadmapNodeUpdate(time_of_day="25:99")


def test_node_update_accepts_valid_24h_time() -> None:
    update = RoadmapNodeUpdate(time_of_day="07:30")
    assert update.time_of_day == "07:30"


def test_roadmap_create_rejects_extra_fields() -> None:
    with pytest.raises(ValidationError):
        RoadmapCreateRequest.model_validate({"title": "Plan", "user_id": str(uuid4())})


def test_reassessment_proposal_tracks_protected_fields() -> None:
    assert "notes" in PROTECTED_NODE_FIELDS
    assert "status" in PROTECTED_NODE_FIELDS
    proposal = ReassessmentProposal(
        roadmap_id=uuid4(),
        base_revision=2,
        summary="Adjusted estimated durations for remaining tasks.",
        node_updates=[
            NodeChangeProposal(
                node_id=uuid4(),
                proposed_changes={"estimated_minutes": 45},
                skipped_protected_fields=["notes", "status"],
                reason="Refined estimate while preserving user notes and completion.",
            )
        ],
    )
    assert proposal.node_updates[0].skipped_protected_fields == ["notes", "status"]


def test_pipeline_state_validates_repair_attempt_cap() -> None:
    state = PipelineState(run_id=str(uuid4()), repair_attempts=2)
    assert state.repair_attempts == 2
    assert datetime.now(UTC).tzinfo is not None
    with pytest.raises(ValidationError):
        PipelineState(run_id=str(uuid4()), repair_attempts=3)
