from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncIterator
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from app.ai.pipeline import RoadmapGenerationPipeline
from app.ai.providers.base import (
    AIProviderError,
    AllProvidersFailedError,
    sanitize_error_message,
)
from app.ai.services.ai_orchestrator import AIOrchestrator
from app.api.v1.profile import get_db_manager
from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.core.security import AuthenticatedUser, require_current_user
from app.db.repositories.draft_repository import (
    approve_draft_for_user,
    get_generation_run_for_user,
    get_roadmap_detail_for_user,
    persist_generated_draft,
)
from app.db.repositories.profile_repository import get_or_create_profile
from app.db.session import DatabaseManager
from app.ingestion.service import IngestionService
from app.schemas.generation import (
    DraftApprovalResponse,
    DraftGenerationResponse,
    DraftValidationResponse,
    GenerateRoadmapRequest,
    GenerationRunResponse,
)
from app.schemas.roadmap import RoadmapDetail
from app.services.dag_service import EdgeRef, validate_dependency_graph

router = APIRouter(tags=["generation"])


def get_generation_pipeline(
    settings: Annotated[Settings, Depends(get_settings)],
) -> RoadmapGenerationPipeline:
    """Overridable dependency factory for modular testing without paid AI calls."""
    return RoadmapGenerationPipeline(
        ingestion_service=IngestionService(settings),
        orchestrator=AIOrchestrator(settings=settings),
    )


def _map_ai_error(exc: Exception) -> AppError:
    if isinstance(exc, AppError):
        return exc
    if isinstance(exc, AllProvidersFailedError):
        return AppError(
            status_code=503,
            code="all_ai_providers_failed",
            title="AI Generation Unavailable",
            detail=sanitize_error_message(exc.message),
        )
    if isinstance(exc, AIProviderError):
        status_code = 400 if exc.code in {"invalid_user_input", "unsupported_input_format"} else 503
        return AppError(
            status_code=status_code,
            code=exc.code,
            title="AI Generation Error",
            detail=sanitize_error_message(exc.message),
        )
    return AppError(
        status_code=500,
        code="generation_failed",
        title="Generation Failed",
        detail="Roadmap generation failed unexpectedly. Your input has been preserved.",
    )


def _resolve_input_text(payload: GenerateRoadmapRequest) -> str:
    if payload.raw_text and payload.raw_text.strip():
        return payload.raw_text
    if payload.source_segments:
        return "\n\n".join(seg.text for seg in payload.source_segments if seg.text.strip())
    raise AppError(
        status_code=400,
        code="missing_input",
        title="Missing Input",
        detail="Provide either raw_text or extracted source_segments to generate a roadmap.",
    )


@router.post(
    "/roadmaps/generate",
    response_model=DraftGenerationResponse,
    summary="Generate a validated roadmap draft using Gemini (primary) and Groq (fallback)",
)
async def generate_roadmap_draft(
    payload: GenerateRoadmapRequest,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
    pipeline: Annotated[RoadmapGenerationPipeline, Depends(get_generation_pipeline)],
) -> DraftGenerationResponse:
    raw_text = _resolve_input_text(payload)
    try:
        result = await pipeline.run(
            raw_text=raw_text,
            prebuilt_segments=payload.source_segments,
            source_filename=payload.source_filename,
            preferred_category=payload.preferred_category,
            preferred_planning_mode=payload.preferred_planning_mode,
        )
    except Exception as exc:
        raise _map_ai_error(exc) from exc

    persisted = False
    roadmap_id: UUID | None = None
    run_id = UUID(result.run_id)

    if db.is_configured:
        async with db.user_session(current_user.user_id, current_user.role) as session:
            await get_or_create_profile(
                session,
                user_id=current_user.user_id,
                email=current_user.email,
                display_name=current_user.display_name,
                avatar_url=current_user.avatar_url,
            )
            run_id, roadmap_id = await persist_generated_draft(
                session,
                user_id=current_user.user_id,
                pipeline_result=result,
                idempotency_key=payload.idempotency_key,
            )
            persisted = True

    return DraftGenerationResponse(
        run_id=run_id,
        roadmap_id=roadmap_id,
        status="draft",
        persisted=persisted,
        provider_used=result.provider_used,
        model_used=result.model_used,
        fallback_used=result.fallback_used,
        prompt_version=result.prompt_version,
        classification_reasons=result.classification.reasons,
        draft=result.draft,
        completeness=result.completeness,
        warnings=result.warnings,
    )


@router.post(
    "/roadmaps/generate/stream",
    summary="Stream roadmap generation stage progress via Server-Sent Events (SSE)",
)
async def stream_roadmap_generation(
    payload: GenerateRoadmapRequest,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
    pipeline: Annotated[RoadmapGenerationPipeline, Depends(get_generation_pipeline)],
) -> StreamingResponse:
    raw_text = _resolve_input_text(payload)
    queue: asyncio.Queue[dict[str, object] | None] = asyncio.Queue()

    async def on_stage(stage: str, message: str) -> None:
        await queue.put({"event": "stage", "stage": stage, "message": message})

    async def worker() -> None:
        try:
            result = await pipeline.run(
                raw_text=raw_text,
                prebuilt_segments=payload.source_segments,
                source_filename=payload.source_filename,
                preferred_category=payload.preferred_category,
                preferred_planning_mode=payload.preferred_planning_mode,
                on_stage=on_stage,
            )
            persisted = False
            roadmap_id: UUID | None = None
            run_id = UUID(result.run_id)
            if db.is_configured:
                async with db.user_session(current_user.user_id, current_user.role) as session:
                    await get_or_create_profile(
                        session,
                        user_id=current_user.user_id,
                        email=current_user.email,
                        display_name=current_user.display_name,
                        avatar_url=current_user.avatar_url,
                    )
                    run_id, roadmap_id = await persist_generated_draft(
                        session,
                        user_id=current_user.user_id,
                        pipeline_result=result,
                        idempotency_key=payload.idempotency_key,
                    )
                    persisted = True
            response = DraftGenerationResponse(
                run_id=run_id,
                roadmap_id=roadmap_id,
                status="draft",
                persisted=persisted,
                provider_used=result.provider_used,
                model_used=result.model_used,
                fallback_used=result.fallback_used,
                prompt_version=result.prompt_version,
                classification_reasons=result.classification.reasons,
                draft=result.draft,
                completeness=result.completeness,
                warnings=result.warnings,
            )
            await queue.put({"event": "completed", "data": response.model_dump(mode="json")})
        except Exception as exc:
            err = _map_ai_error(exc)
            await queue.put({"event": "error", "code": err.code, "message": err.detail})
        finally:
            await queue.put(None)

    async def event_stream() -> AsyncIterator[str]:
        task = asyncio.create_task(worker())
        try:
            while True:
                item = await queue.get()
                if item is None:
                    break
                event_name = str(item.get("event", "message"))
                yield f"event: {event_name}\ndata: {json.dumps(item)}\n\n"
        finally:
            if not task.done():
                task.cancel()

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@router.get(
    "/roadmaps/{roadmap_id}/draft",
    response_model=RoadmapDetail,
    summary="Retrieve an authenticated user's roadmap draft",
)
async def get_roadmap_draft(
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
            detail="Roadmap draft not found.",
        )
    return detail


@router.post(
    "/roadmaps/{roadmap_id}/validate",
    response_model=DraftValidationResponse,
    summary="Deterministically validate a roadmap's dependencies and completeness",
)
async def validate_roadmap_draft(
    roadmap_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> DraftValidationResponse:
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

    node_ids = {node.id for node in detail.nodes}
    edge_refs = [
        EdgeRef(
            source_id=edge.source_node_id,
            target_id=edge.target_node_id,
            edge_type=edge.edge_type,
        )
        for edge in detail.edges
    ]
    dag_result = validate_dependency_graph(node_ids, edge_refs)
    warnings: list[str] = []
    if detail.metadata.unmapped_segment_ids:
        warnings.append(
            f"{len(detail.metadata.unmapped_segment_ids)} source segment(s) remain unmapped."
        )

    return DraftValidationResponse(
        roadmap_id=roadmap_id,
        is_valid=dag_result.is_valid and len(node_ids) > 0,
        dag_valid=dag_result.is_valid,
        errors=dag_result.errors,
        warnings=warnings,
        coverage_pct=detail.metadata.source_coverage_pct,
    )


@router.post(
    "/roadmaps/{roadmap_id}/approve",
    response_model=DraftApprovalResponse,
    summary="Explicitly approve a reviewed roadmap draft as active",
)
async def approve_roadmap_draft(
    roadmap_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> DraftApprovalResponse:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        approval = await approve_draft_for_user(
            session,
            user_id=current_user.user_id,
            roadmap_id=roadmap_id,
        )
    if approval is None:
        raise AppError(
            status_code=404,
            code="roadmap_not_found",
            title="Not Found",
            detail="Roadmap draft not found.",
        )
    return approval


@router.get(
    "/runs/{run_id}",
    response_model=GenerationRunResponse,
    summary="Check status, provider provenance, and sanitized error of a generation run",
)
async def get_generation_run(
    run_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> GenerationRunResponse:
    async with db.user_session(current_user.user_id, current_user.role) as session:
        run = await get_generation_run_for_user(
            session,
            user_id=current_user.user_id,
            run_id=run_id,
        )
    if run is None:
        raise AppError(
            status_code=404,
            code="run_not_found",
            title="Not Found",
            detail="Generation run not found.",
        )
    return run
