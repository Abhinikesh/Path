from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status

from app.api.v1.profile import get_db_manager
from app.core.errors import AppError
from app.core.security import AuthenticatedUser, require_current_user
from app.db.repositories.draft_repository import get_roadmap_detail_for_user
from app.db.repositories.node_repository import (
    create_node_for_user,
    delete_node_for_user,
    update_node_for_user,
)
from app.db.session import DatabaseManager
from app.schemas.node import RoadmapNode, RoadmapNodeCreate, RoadmapNodeUpdate
from app.schemas.roadmap import RoadmapProgress
from app.services.progress_service import calculate_progress

router = APIRouter(prefix="/roadmaps/{roadmap_id}", tags=["nodes"])


@router.post(
    "/nodes",
    response_model=RoadmapNode,
    status_code=status.HTTP_201_CREATED,
    summary="Create a task, subtask, milestone, or recurring item in an owned roadmap",
)
async def create_roadmap_node(
    roadmap_id: UUID,
    payload: RoadmapNodeCreate,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> RoadmapNode:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        node = await create_node_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
            payload=payload,
        )
    if node is None:
        raise AppError(
            status_code=404,
            code="roadmap_not_found",
            title="Not Found",
            detail="Roadmap not found.",
        )
    return node


@router.patch(
    "/nodes/{node_id}",
    response_model=RoadmapNode,
    summary="Update a task/node with optimistic concurrency check (expected_version)",
)
async def update_roadmap_node(
    roadmap_id: UUID,
    node_id: UUID,
    payload: RoadmapNodeUpdate,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> RoadmapNode:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        outcome, node = await update_node_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
            node_id=node_id,
            payload=payload,
        )
    if outcome == "not_found" or node is None:
        raise AppError(
            status_code=404,
            code="node_not_found",
            title="Not Found",
            detail="Task or node not found.",
        )
    if outcome == "conflict":
        raise AppError(
            status_code=409,
            code="version_conflict",
            title="Version Conflict",
            detail=(
                f"This task was modified elsewhere (latest version: {node.version}). "
                "Reload to avoid overwriting newer changes."
            ),
        )
    return node


@router.delete(
    "/nodes/{node_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a task/node and its child subtasks from an owned roadmap",
)
async def delete_roadmap_node(
    roadmap_id: UUID,
    node_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> Response:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        deleted = await delete_node_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
            node_id=node_id,
        )
    if not deleted:
        raise AppError(
            status_code=404,
            code="node_not_found",
            title="Not Found",
            detail="Task or node not found.",
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/progress",
    response_model=RoadmapProgress,
    summary="Compute current progress for an owned roadmap",
)
async def get_roadmap_progress(
    roadmap_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> RoadmapProgress:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        detail = await get_roadmap_detail_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
        )
    if detail is None:
        raise AppError(
            status_code=404,
            code="roadmap_not_found",
            title="Not Found",
            detail="Roadmap not found.",
        )
    return calculate_progress(node.status for node in detail.nodes)
