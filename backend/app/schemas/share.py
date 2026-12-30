from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import Field

from app.schemas.common import (
    ApiModel,
    Difficulty,
    NodeStatus,
    NodeType,
    PlanningMode,
    RoadmapCategory,
)
from app.schemas.roadmap import RoadmapProgress


class ShareCreateRequest(ApiModel):
    expires_in_days: int | None = Field(
        default=30,
        ge=1,
        le=365,
        description="Optional expiry window in days (null means no expiration).",
    )


class ShareLinkResponse(ApiModel):
    """Metadata returned for an existing share link (never exposes the raw token hash)."""

    id: UUID
    roadmap_id: UUID
    permission: Literal["read"] = "read"
    expires_at: datetime | None = None
    revoked_at: datetime | None = None
    created_at: datetime


class ShareLinkCreatedResponse(ShareLinkResponse):
    """Returned once on creation so the user can copy the opaque share token."""

    share_token: str


class PublicPhaseView(ApiModel):
    id: str
    title: str
    description: str | None = None
    sort_order: int = 0


class PublicNodeView(ApiModel):
    """Sanitized read-only node exposed to public viewers.

    Explicitly omits private notes, source documents/refs, edit history, and internal user IDs.
    """

    id: str
    phase_id: str | None = None
    parent_id: str | None = None
    node_type: NodeType
    title: str
    description: str | None = None
    status: NodeStatus
    difficulty: Difficulty | None = None
    estimated_minutes: int | None = None
    day_offset: int | None = None
    time_of_day: str | None = None
    recurrence_rule: str | None = None
    sort_order: int = 0


class PublicRoadmapView(ApiModel):
    """Explicitly permitted read-only public roadmap payload."""

    title: str
    description: str | None = None
    category: RoadmapCategory
    planning_mode: PlanningMode
    progress: RoadmapProgress
    phases: list[PublicPhaseView] = Field(default_factory=list)
    nodes: list[PublicNodeView] = Field(default_factory=list)
    updated_at: datetime
