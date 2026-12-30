from __future__ import annotations

from typing import Literal, Protocol

from pydantic import BaseModel, Field

from app.schemas.common import PlanningMode, RoadmapCategory
from app.schemas.source import SourceSegment

GenerationStage = Literal[
    "ingest_normalize",
    "classify_strategy",
    "extract_entities",
    "coverage_audit",
    "structure_graph",
    "validate_dag",
    "persist_draft",
]


class PipelineState(BaseModel):
    """Minimal, independently testable state envelope passed between agent stages.

    Keeping each stage typed and decoupled lets us test extraction, coverage auditing,
    and DAG validation in isolation before wiring LangGraph orchestration in M4.
    """

    run_id: str
    segments: list[SourceSegment] = Field(default_factory=list)
    category: RoadmapCategory | None = None
    planning_mode: PlanningMode | None = None
    unmapped_segment_ids: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    validation_errors: list[str] = Field(default_factory=list)
    repair_attempts: int = Field(default=0, ge=0, le=2)


class AgentStage(Protocol):
    """Interface implemented by each modular AI pipeline stage in M4."""

    name: GenerationStage

    async def run(self, state: PipelineState) -> PipelineState: ...
