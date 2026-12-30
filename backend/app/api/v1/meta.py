from __future__ import annotations

from fastapi import APIRouter

from app.schemas.common import (
    CapabilitiesResponse,
    EdgeType,
    NodeStatus,
    PlanningMode,
    RoadmapCategory,
)

router = APIRouter(tags=["meta"])


@router.get(
    "/meta/capabilities",
    response_model=CapabilitiesResponse,
    summary="Supported roadmap categories, planning modes, and schema version",
)
async def get_capabilities() -> CapabilitiesResponse:
    """Allow web and native Android clients to inspect supported domain enums."""
    return CapabilitiesResponse(
        categories=list(RoadmapCategory),
        planning_modes=list(PlanningMode),
        node_statuses=list(NodeStatus),
        edge_types=list(EdgeType),
        schema_version=1,
    )
