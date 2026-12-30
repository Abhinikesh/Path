from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status

from app.api.v1.profile import get_db_manager
from app.core.errors import AppError
from app.core.security import AuthenticatedUser, require_current_user
from app.db.repositories.draft_repository import get_roadmap_detail_for_user
from app.db.repositories.profile_repository import get_or_create_profile
from app.db.repositories.roadmap_repository import (
    create_roadmap_for_user,
    delete_roadmap_for_user,
    get_roadmap_for_user,
    list_roadmaps_for_user,
    update_roadmap_for_user,
)
from app.db.session import DatabaseManager
from app.schemas.roadmap import (
    RoadmapCreateRequest,
    RoadmapDetail,
    RoadmapSummary,
    RoadmapUpdateRequest,
)

router = APIRouter(prefix="/roadmaps", tags=["roadmaps"])


@router.get(
    "",
    response_model=list[RoadmapSummary],
    summary="List roadmaps owned by the authenticated user",
)
async def list_my_roadmaps(
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[RoadmapSummary]:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        return await list_roadmaps_for_user(
            session,
            user_id=current_user.user_id,
            limit=limit,
        )


@router.post(
    "",
    response_model=RoadmapSummary,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new roadmap owned by the authenticated user",
)
async def create_my_roadmap(
    payload: RoadmapCreateRequest,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> RoadmapSummary:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        await get_or_create_profile(
            session,
            user_id=current_user.user_id,
            email=current_user.email,
            display_name=current_user.display_name,
            avatar_url=current_user.avatar_url,
        )
        return await create_roadmap_for_user(
            session,
            user_id=current_user.user_id,
            payload=payload,
        )


@router.get(
    "/{roadmap_id}",
    response_model=RoadmapSummary,
    summary="Fetch a roadmap owned by the authenticated user",
)
async def get_my_roadmap(
    roadmap_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> RoadmapSummary:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        roadmap = await get_roadmap_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
        )
    if roadmap is None:
        raise AppError(
            status_code=404,
            code="roadmap_not_found",
            title="Not Found",
            detail="Roadmap not found.",
        )
    return roadmap


@router.get(
    "/{roadmap_id}/detail",
    response_model=RoadmapDetail,
    summary="Fetch full roadmap detail (phases, nodes, edges, metadata)",
)
async def get_my_roadmap_detail(
    roadmap_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> RoadmapDetail:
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
    return detail


@router.patch(
    "/{roadmap_id}",
    response_model=RoadmapSummary,
    summary="Rename, recategorize, or archive an owned roadmap",
)
async def update_my_roadmap(
    roadmap_id: UUID,
    payload: RoadmapUpdateRequest,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> RoadmapSummary:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        updated = await update_roadmap_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
            payload=payload,
        )
    if updated is None:
        raise AppError(
            status_code=404,
            code="roadmap_not_found",
            title="Not Found",
            detail="Roadmap not found.",
        )
    return updated


@router.delete(
    "/{roadmap_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a roadmap owned by the authenticated user",
)
async def delete_my_roadmap(
    roadmap_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> Response:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        deleted = await delete_roadmap_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
        )
    if not deleted:
        raise AppError(
            status_code=404,
            code="roadmap_not_found",
            title="Not Found",
            detail="Roadmap not found.",
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
