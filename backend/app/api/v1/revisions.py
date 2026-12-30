from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.v1.profile import get_db_manager
from app.core.errors import AppError
from app.core.security import AuthenticatedUser, require_current_user
from app.db.repositories.revision_repository import (
    list_revisions_for_user,
    restore_revision_for_user,
)
from app.db.session import DatabaseManager
from app.schemas.reassessment import RevisionRestoreResponse, RevisionSummaryResponse

router = APIRouter(prefix="/roadmaps/{roadmap_id}/revisions", tags=["revisions"])


@router.get(
    "",
    response_model=list[RevisionSummaryResponse],
    summary="List version history revisions for an owned roadmap",
)
async def list_roadmap_revisions(
    roadmap_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> list[RevisionSummaryResponse]:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        return await list_revisions_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
        )


@router.post(
    "/{revision_number}/restore",
    response_model=RevisionRestoreResponse,
    summary="Non-destructively restore a previous revision snapshot",
)
async def restore_roadmap_revision(
    roadmap_id: UUID,
    revision_number: int,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> RevisionRestoreResponse:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        restored = await restore_revision_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
            revision_number=revision_number,
        )
    if restored is None:
        raise AppError(
            status_code=404,
            code="revision_not_found",
            title="Not Found",
            detail="Revision not found.",
        )
    return restored
