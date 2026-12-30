from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.security import AuthenticatedUser, require_current_user
from app.db.repositories.profile_repository import get_or_create_profile, update_profile
from app.db.session import DatabaseManager
from app.schemas.profile import ProfileResponse, ProfileUpdateRequest

router = APIRouter(prefix="/profile", tags=["profile"])


def get_db_manager() -> DatabaseManager:
    """Dependency overridden by app factory with the lifecycle-managed ``DatabaseManager``."""
    raise RuntimeError("DatabaseManager dependency is not configured.")


@router.get(
    "/me",
    response_model=ProfileResponse,
    summary="Initialize or retrieve the authenticated user's profile",
)
async def get_my_profile(
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> ProfileResponse:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        return await get_or_create_profile(
            session,
            user_id=current_user.user_id,
            email=current_user.email,
            display_name=current_user.display_name,
            avatar_url=current_user.avatar_url,
        )


@router.patch(
    "/me",
    response_model=ProfileResponse,
    summary="Update the authenticated user's own profile",
)
async def update_my_profile(
    payload: ProfileUpdateRequest,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> ProfileResponse:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        await get_or_create_profile(
            session,
            user_id=current_user.user_id,
            email=current_user.email,
            display_name=current_user.display_name,
            avatar_url=current_user.avatar_url,
        )
        updated = await update_profile(
            session,
            user_id=current_user.user_id,
            payload=payload,
        )
        assert updated is not None
        return updated
