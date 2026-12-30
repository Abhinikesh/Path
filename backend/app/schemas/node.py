from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import Field, HttpUrl

from app.schemas.common import (
    ApiModel,
    Difficulty,
    EdgeType,
    NodeStatus,
    NodeType,
    ResourceType,
)

# Fields that are protected from silent AI overwrite once edited or completed by the user.
PROTECTED_NODE_FIELDS: frozenset[str] = frozenset(
    {
        "title",
        "description",
        "completion_criteria",
        "notes",
        "status",
        "recurrence_rule",
        "day_offset",
        "time_of_day",
        "estimated_minutes",
        "difficulty",
        "position_x",
        "position_y",
    }
)


class NodeResource(ApiModel):
    id: UUID
    node_id: UUID
    resource_type: ResourceType = ResourceType.LINK
    title: str = Field(min_length=1, max_length=240)
    url: HttpUrl | None = None
    description: str | None = Field(default=None, max_length=1000)
    sort_order: int = 0


class RoadmapNode(ApiModel):
    id: UUID
    roadmap_id: UUID
    phase_id: UUID | None = None
    parent_node_id: UUID | None = None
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
        description="Optional 24-hour HH:MM local time for chronological routines/plans.",
    )
    status: NodeStatus = NodeStatus.TODO
    notes: str | None = Field(default=None, max_length=10_000)
    sort_order: int = 0
    position_x: float | None = None
    position_y: float | None = None
    source_refs: list[str] = Field(default_factory=list)
    resources: list[NodeResource] = Field(default_factory=list)

    # User-edit protection metadata (enforced across future AI reassessments)
    is_user_edited: bool = False
    edited_fields: list[str] = Field(default_factory=list)
    locked_by_user: bool = False
    version: int = Field(default=1, ge=1)
    status_updated_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class RoadmapNodeCreate(ApiModel):
    phase_id: UUID | None = None
    parent_node_id: UUID | None = None
    node_type: NodeType = NodeType.TASK
    title: str = Field(min_length=1, max_length=240)
    description: str | None = Field(default=None, max_length=4000)
    completion_criteria: str | None = Field(default=None, max_length=1500)
    difficulty: Difficulty | None = None
    estimated_minutes: int | None = Field(default=None, ge=1, le=100_000)
    recurrence_rule: str | None = Field(default=None, max_length=256)
    day_offset: int | None = Field(default=None, ge=0)
    time_of_day: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    notes: str | None = Field(default=None, max_length=10_000)
    sort_order: int = 0


class RoadmapNodeUpdate(ApiModel):
    phase_id: UUID | None = None
    parent_node_id: UUID | None = None
    node_type: NodeType | None = None
    title: str | None = Field(default=None, min_length=1, max_length=240)
    description: str | None = Field(default=None, max_length=4000)
    completion_criteria: str | None = Field(default=None, max_length=1500)
    difficulty: Difficulty | None = None
    estimated_minutes: int | None = Field(default=None, ge=1, le=100_000)
    recurrence_rule: str | None = Field(default=None, max_length=256)
    day_offset: int | None = Field(default=None, ge=0)
    time_of_day: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    status: NodeStatus | None = None
    notes: str | None = Field(default=None, max_length=10_000)
    sort_order: int | None = None
    position_x: float | None = None
    position_y: float | None = None
    locked_by_user: bool | None = None
    expected_version: int | None = Field(
        default=None,
        ge=1,
        description="Optional optimistic concurrency check for web/Android edits.",
    )


class RoadmapEdge(ApiModel):
    id: UUID
    roadmap_id: UUID
    source_node_id: UUID
    target_node_id: UUID
    edge_type: EdgeType = EdgeType.PREREQUISITE
    created_at: datetime
