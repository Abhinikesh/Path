from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.v1.generation import _map_ai_error
from app.api.v1.profile import get_db_manager
from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.core.security import AuthenticatedUser, require_current_user
from app.db.repositories.draft_repository import get_roadmap_detail_for_user
from app.db.repositories.reassessment_repository import (
    apply_accepted_changes_transactionally,
    create_proposal_for_user,
    get_proposal_for_user,
    update_proposal_decisions,
)
from app.db.session import DatabaseManager
from app.schemas.reassessment import (
    ApplyReassessmentRequest,
    ApplyReassessmentResponse,
    ChangeDecisionUpdateRequest,
    ReassessmentProposalDetail,
    ReassessmentRequest,
)
from app.services.reassessment_service import ReassessmentService

router = APIRouter(prefix="/roadmaps/{roadmap_id}/reassess", tags=["reassessment"])


def get_reassessment_service(
    settings: Annotated[Settings, Depends(get_settings)],
) -> ReassessmentService:
    return ReassessmentService(settings=settings)


@router.post(
    "",
    response_model=ReassessmentProposalDetail,
    summary="Generate a reviewable AI reassessment proposal (never auto-applied)",
)
async def start_reassessment(
    roadmap_id: UUID,
    payload: ReassessmentRequest,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
    service: Annotated[ReassessmentService, Depends(get_reassessment_service)],
) -> ReassessmentProposalDetail:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        detail = await get_roadmap_detail_for_user(
            session, user_id=current_user.user_id, roadmap_id=roadmap_id
        )
    if detail is None:
        raise AppError(
            status_code=404,
            code="roadmap_not_found",
            title="Not Found",
            detail="Roadmap not found.",
        )

    try:
        (
            summary,
            changes,
            warnings,
            provider,
            model,
            fallback_used,
        ) = await service.generate_proposal(
            detail=detail,
            instructions=payload.instructions,
            additional_context=payload.additional_context,
        )
    except Exception as exc:
        raise _map_ai_error(exc) from exc

    base_version = max((n.version for n in detail.nodes), default=1)
    async with db.user_session(current_user.user_id, current_user.role) as session:
        return await create_proposal_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
            base_version=base_version,
            summary=summary,
            instructions=payload.instructions,
            provider=provider,
            model=model,
            fallback_used=fallback_used,
            changes=changes,
            warnings=warnings,
        )


@router.get(
    "/{proposal_id}",
    response_model=ReassessmentProposalDetail,
    summary="Retrieve a reassessment proposal and per-change decisions",
)
async def get_reassessment_proposal(
    roadmap_id: UUID,
    proposal_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> ReassessmentProposalDetail:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        proposal = await get_proposal_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
            proposal_id=proposal_id,
        )
    if proposal is None:
        raise AppError(
            status_code=404,
            code="proposal_not_found",
            title="Not Found",
            detail="Reassessment proposal not found.",
        )
    return proposal


@router.patch(
    "/{proposal_id}/decisions",
    response_model=ReassessmentProposalDetail,
    summary="Accept or reject individual proposed changes",
)
async def update_reassessment_decisions(
    roadmap_id: UUID,
    proposal_id: UUID,
    payload: ChangeDecisionUpdateRequest,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> ReassessmentProposalDetail:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        updated = await update_proposal_decisions(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
            proposal_id=proposal_id,
            decisions=payload.decisions,
        )
    if updated is None:
        raise AppError(
            status_code=404,
            code="proposal_not_found",
            title="Not Found",
            detail="Pending reassessment proposal not found.",
        )
    return updated


@router.post(
    "/{proposal_id}/apply",
    response_model=ApplyReassessmentResponse,
    summary="Transactionally apply explicitly accepted reassessment changes",
)
async def apply_reassessment(
    roadmap_id: UUID,
    proposal_id: UUID,
    payload: ApplyReassessmentRequest,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> ApplyReassessmentResponse:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        outcome, result = await apply_accepted_changes_transactionally(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
            proposal_id=proposal_id,
            confirm_destructive=payload.confirm_destructive,
        )
    if outcome == "not_found":
        raise AppError(
            status_code=404,
            code="proposal_not_found",
            title="Not Found",
            detail="Reassessment proposal not found.",
        )
    if outcome == "already_applied":
        raise AppError(
            status_code=409,
            code="proposal_already_applied",
            title="Conflict",
            detail="This reassessment proposal has already been applied.",
        )
    if outcome == "needs_destructive_confirm" or result is None:
        raise AppError(
            status_code=400,
            code="destructive_confirmation_required",
            title="Confirmation Required",
            detail=(
                "Accepted changes include removing tasks or milestones. "
                "Explicit confirmation is required."
            ),
        )
    return result
