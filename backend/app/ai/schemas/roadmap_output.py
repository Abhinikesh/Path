from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import (
    Difficulty,
    EdgeType,
    NodeType,
    PhaseType,
    PlanningMode,
    RoadmapCategory,
)


class StrictOutputModel(BaseModel):
    """Base schema rejecting unexpected fields from LLM outputs."""

    model_config = ConfigDict(extra="forbid")


class DraftPhase(StrictOutputModel):
    temp_id: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=180)
    description: str | None = Field(default=None, max_length=1500)
    phase_type: PhaseType = PhaseType.PHASE
    sort_order: int = Field(default=0, ge=0)


class DraftNode(StrictOutputModel):
    temp_id: str = Field(min_length=1, max_length=64)
    phase_temp_id: str | None = Field(default=None, max_length=64)
    parent_temp_id: str | None = Field(default=None, max_length=64)
    node_type: NodeType = NodeType.TASK
    title: str = Field(min_length=1, max_length=240)
    description: str | None = Field(default=None, max_length=4000)
    completion_criteria: str | None = Field(default=None, max_length=1500)
    difficulty: Difficulty | None = None
    estimated_minutes: int | None = Field(default=None, ge=1, le=100_000)
    recurrence_rule: str | None = Field(default=None, max_length=256)
    day_offset: int | None = Field(default=None, ge=0)
    time_of_day: str | None = Field(
        default=None,
        pattern=r"^([01]\d|2[0-3]):[0-5]\d$",
    )
    sort_order: int = Field(default=0, ge=0)
    source_refs: list[str] = Field(default_factory=list)


class DraftEdge(StrictOutputModel):
    source_temp_id: str = Field(min_length=1, max_length=64)
    target_temp_id: str = Field(min_length=1, max_length=64)
    edge_type: EdgeType = EdgeType.PREREQUISITE


class RoadmapDraftOutput(StrictOutputModel):
    """Canonical roadmap JSON structure enforced identically across Gemini and Groq."""

    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    category: RoadmapCategory
    planning_mode: PlanningMode
    phases: list[DraftPhase] = Field(default_factory=list)
    nodes: list[DraftNode] = Field(min_length=1)
    edges: list[DraftEdge] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    unmapped_segment_ids: list[str] = Field(default_factory=list)
