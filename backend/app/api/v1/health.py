from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.schemas.common import HealthResponse

router = APIRouter(tags=["health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Service health and capability status",
)
async def health_check(
    settings: Annotated[Settings, Depends(get_settings)],
) -> HealthResponse:
    """Return service liveness and non-secret feature configuration readiness."""
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        api_version="v1",
        capabilities={
            "auth_configured": settings.auth_configured,
            "database_configured": settings.database_configured,
            "sql_database_configured": settings.sql_database_configured,
            "ai_configured": settings.ai_configured,
            "ai_primary_configured": settings.is_provider_configured(settings.ai_primary_provider),
            "ai_fallback_configured": (
                settings.is_provider_configured(settings.ai_fallback_provider)
                if settings.ai_fallback_provider
                else False
            ),
        },
    )
