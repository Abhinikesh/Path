from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Request

from app.api.v1.profile import get_db_manager
from app.core.errors import AppError
from app.core.rate_limit import SlidingWindowRateLimiter
from app.core.security import AuthenticatedUser, require_current_user
from app.db.repositories.draft_repository import get_roadmap_detail_for_user
from app.db.repositories.share_repository import (
    create_share_for_user,
    list_shares_for_user,
    resolve_active_share_roadmap_id,
    revoke_share_for_user,
)
from app.db.session import DatabaseManager
from app.schemas.share import (
    PublicRoadmapView,
    ShareCreateRequest,
    ShareLinkCreatedResponse,
    ShareLinkResponse,
)
from app.services.share_service import (
    build_public_roadmap_view,
    compute_expiry,
    generate_share_token,
    hash_share_token,
)

router = APIRouter(tags=["sharing"])

public_share_limiter = SlidingWindowRateLimiter(max_requests=30, window_seconds=60)


@router.get(
    "/roadmaps/{roadmap_id}/shares",
    response_model=list[ShareLinkResponse],
    summary="List share link settings for an owned roadmap (hashes never returned)",
)
async def list_roadmap_shares(
    roadmap_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> list[ShareLinkResponse]:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        return await list_shares_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
        )


@router.post(
    "/roadmaps/{roadmap_id}/shares",
    response_model=ShareLinkCreatedResponse,
    summary="Create a read-only share link (raw token returned once; only hash stored)",
)
async def create_roadmap_share(
    roadmap_id: UUID,
    payload: ShareCreateRequest,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> ShareLinkCreatedResponse:
    raw_token, token_hash = generate_share_token()
    expires_at = compute_expiry(payload.expires_in_days)
    async with db.user_session(current_user.user_id, current_user.role) as session:
        created = await create_share_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
            token_hash=token_hash,
            expires_at=expires_at,
        )
    if created is None:
        raise AppError(
            status_code=404,
            code="roadmap_not_found",
            title="Not Found",
            detail="Roadmap not found.",
        )
    return ShareLinkCreatedResponse(
        **created.model_dump(),
        share_token=raw_token,
    )


@router.post(
    "/roadmaps/{roadmap_id}/shares/{share_id}/revoke",
    response_model=ShareLinkResponse,
    summary="Immediately revoke an existing share link",
)
async def revoke_roadmap_share(
    roadmap_id: UUID,
    share_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> ShareLinkResponse:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        revoked = await revoke_share_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
            share_id=share_id,
        )
    if revoked is None:
        raise AppError(
            status_code=404,
            code="share_not_found",
            title="Not Found",
            detail="Share link not found.",
        )
    return revoked


@router.get(
    "/public/shares/{share_token}",
    response_model=PublicRoadmapView,
    summary="Retrieve a sanitized, read-only public roadmap by share token",
)
async def get_public_shared_roadmap(
    share_token: str,
    request: Request,
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> PublicRoadmapView:
    client_host = request.client.host if request.client else "unknown"
    allowed, retry_after = public_share_limiter.check(f"share:{client_host}")
    if not allowed:
        raise AppError(
            status_code=429,
            code="rate_limited",
            title="Too Many Requests",
            detail=f"Public share rate limit exceeded. Retry in {retry_after}s.",
        )

    if len(share_token) < 16 or len(share_token) > 128:
        raise AppError(
            status_code=404,
            code="share_unavailable",
            title="Not Found",
            detail="This shared roadmap link is invalid, expired, or revoked.",
        )

    token_hash = hash_share_token(share_token)
    async with db.session() as session:
        resolved = await resolve_active_share_roadmap_id(session, token_hash=token_hash)
        if resolved is None:
            raise AppError(
                status_code=404,
                code="share_unavailable",
                title="Not Found",
                detail="This shared roadmap link is invalid, expired, or revoked.",
            )
        roadmap_id, owner_id = resolved
        detail = await get_roadmap_detail_for_user(
            session,
            user_id=owner_id,
            roadmap_id=roadmap_id,
        )

    if detail is None:
        raise AppError(
            status_code=404,
            code="share_unavailable",
            title="Not Found",
            detail="This shared roadmap link is invalid, expired, or revoked.",
        )
    return build_public_roadmap_view(detail)
