from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import Field

from app.schemas.common import ApiModel

ReassessmentChangeType = Literal[
    "add_task",
    "update_task",
    "remove_task",
    "reorder_task",
    "add_milestone",
    "update_milestone",
    "remove_milestone",
    "change_dependencies",
    "update_estimate",
    "change_planning_mode",
]

ChangeDecision = Literal["pending", "accepted", "rejected"]


class ReassessmentRequest(ApiModel):
    instructions: str = Field(min_length=3, max_length=8000)
    additional_context: str | None = Field(default=None, max_length=100_000)


class ProposedChangeItem(ApiModel):
    """Single atomic, reviewable change produced by AI reassessment."""

    change_id: str = Field(min_length=1, max_length=64)
    change_type: ReassessmentChangeType
    entity_id: str | None = None
    entity_title: str | None = None
    current_value: dict[str, Any] = Field(default_factory=dict)
    proposed_value: dict[str, Any] = Field(default_factory=dict)
    reason: str = Field(min_length=1, max_length=500)
    source_reference: str | None = None
    decision: ChangeDecision = "pending"
    destructive: bool = False
    conflict_warning: str | None = None
    skipped_protected_fields: list[str] = Field(default_factory=list)


class ReassessmentProposalDetail(ApiModel):
    id: UUID
    roadmap_id: UUID
    base_version: int = Field(ge=1)
    status: Literal["pending", "applied", "cancelled"] = "pending"
    summary: str
    instructions: str
    provider: str
    model: str
    fallback_used: bool = False
    changes: list[ProposedChangeItem] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    applied_revision_number: int | None = None
    created_at: datetime
    updated_at: datetime


class ChangeDecisionUpdateRequest(ApiModel):
    decisions: dict[str, ChangeDecision]


class ApplyReassessmentRequest(ApiModel):
    expected_version: int | None = Field(default=None, ge=1)
    confirm_destructive: bool = False


class ApplyReassessmentResponse(ApiModel):
    proposal_id: UUID
    roadmap_id: UUID
    applied_count: int = Field(ge=0)
    skipped_count: int = Field(ge=0)
    revision_number: int = Field(ge=1)
    applied_at: datetime


class RevisionSummaryResponse(ApiModel):
    id: UUID
    roadmap_id: UUID
    revision_number: int = Field(ge=1)
    reason: Literal["initial", "manual_edit", "ai_reassess", "approve", "restore"]
    diff_summary: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class RevisionRestoreResponse(ApiModel):
    roadmap_id: UUID
    restored_from_revision: int = Field(ge=1)
    new_revision_number: int = Field(ge=1)
    restored_at: datetime
