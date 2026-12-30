from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import Field

from app.schemas.common import (
    ApiModel,
    PhaseType,
    PlanningMode,
    RoadmapCategory,
    RoadmapStatus,
)
from app.schemas.node import RoadmapEdge, RoadmapNode


class RoadmapPhase(ApiModel):
    id: UUID
    roadmap_id: UUID
    title: str = Field(min_length=1, max_length=180)
    description: str | None = Field(default=None, max_length=1500)
    phase_type: PhaseType = PhaseType.PHASE
    sort_order: int = 0
    metadata: dict[str, Any] = Field(default_factory=dict)


class RoadmapProgress(ApiModel):
    total_nodes: int = Field(ge=0)
    completed_nodes: int = Field(ge=0)
    skipped_nodes: int = Field(default=0, ge=0)
    in_progress_nodes: int = Field(default=0, ge=0)
    progress_pct: float = Field(ge=0.0, le=100.0)


class RoadmapMetadata(ApiModel):
    """Non-lossy context preserved alongside every generated roadmap."""

    assumptions: list[str] = Field(default_factory=list)
    unmapped_segment_ids: list[str] = Field(default_factory=list)
    source_coverage_pct: float | None = Field(default=None, ge=0.0, le=100.0)
    extra: dict[str, Any] = Field(default_factory=dict)


class RoadmapSummary(ApiModel):
    id: UUID
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    category: RoadmapCategory
    planning_mode: PlanningMode
    status: RoadmapStatus = RoadmapStatus.DRAFT
    progress: RoadmapProgress
    estimated_minutes: int | None = Field(default=None, ge=0)
    schema_version: int = 1
    created_at: datetime
    updated_at: datetime


class RoadmapDetail(RoadmapSummary):
    metadata: RoadmapMetadata = Field(default_factory=RoadmapMetadata)
    phases: list[RoadmapPhase] = Field(default_factory=list)
    nodes: list[RoadmapNode] = Field(default_factory=list)
    edges: list[RoadmapEdge] = Field(default_factory=list)


class RoadmapCreateRequest(ApiModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    category: RoadmapCategory = RoadmapCategory.GENERAL
    planning_mode: PlanningMode = PlanningMode.HYBRID


class RoadmapUpdateRequest(ApiModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    category: RoadmapCategory | None = None
    planning_mode: PlanningMode | None = None
    status: RoadmapStatus | None = None
