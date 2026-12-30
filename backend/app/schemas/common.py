from __future__ import annotations

from enum import StrEnum
from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict, Field

T = TypeVar("T")


class ApiModel(BaseModel):
    """Base schema with clean OpenAPI output and strict field validation."""

    model_config = ConfigDict(extra="forbid", from_attributes=True, populate_by_name=True)


class RoadmapCategory(StrEnum):
    DAILY_ROUTINE = "daily_routine"
    LEARNING = "learning"
    ACADEMIC = "academic"
    SOFTWARE_PROJECT = "software_project"
    BUSINESS_PLAN = "business_plan"
    FITNESS_WELLNESS = "fitness_wellness"
    TRAVEL = "travel"
    GENERAL = "general"


class PlanningMode(StrEnum):
    CHRONOLOGICAL = "chronological"
    DEPENDENCY_DAG = "dependency_dag"
    MILESTONE_PHASED = "milestone_phased"
    RECURRING_CADENCE = "recurring_cadence"
    HYBRID = "hybrid"


class RoadmapStatus(StrEnum):
    DRAFT = "draft"
    ACTIVE = "active"
    ARCHIVED = "archived"


class PhaseType(StrEnum):
    PHASE = "phase"
    DAY = "day"
    WEEK = "week"
    SPRINT = "sprint"
    SECTION = "section"


class NodeType(StrEnum):
    TASK = "task"
    MILESTONE = "milestone"
    RECURRING = "recurring"
    NOTE = "note"


class NodeStatus(StrEnum):
    TODO = "todo"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    SKIPPED = "skipped"


class Difficulty(StrEnum):
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


class EdgeType(StrEnum):
    PREREQUISITE = "prerequisite"
    SEQUENCE = "sequence"
    BLOCKS = "blocks"
    RELATED = "related"


class ResourceType(StrEnum):
    LINK = "link"
    DOCUMENT = "document"
    BOOK = "book"
    VIDEO = "video"
    NOTE = "note"


class SourceType(StrEnum):
    TEXT = "text"
    PDF = "pdf"
    DOCX = "docx"


class GenerationRunStatus(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class CursorPage(ApiModel, Generic[T]):
    """Stable cursor-based pagination envelope suitable for web and mobile offline sync."""

    items: list[T]
    next_cursor: str | None = None
    has_more: bool = False


class HealthResponse(ApiModel):
    status: str = Field(examples=["ok"])
    service: str
    version: str
    environment: str
    api_version: str = "v1"
    capabilities: dict[str, bool]


class CapabilitiesResponse(ApiModel):
    """Advertises supported roadmap categories and planning modes to web/Android clients."""

    categories: list[RoadmapCategory]
    planning_modes: list[PlanningMode]
    node_statuses: list[NodeStatus]
    edge_types: list[EdgeType]
    schema_version: int = 1
