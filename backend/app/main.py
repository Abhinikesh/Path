from __future__ import annotations

from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.profile import get_db_manager
from app.api.v1.router import api_v1_router
from app.core.config import Settings, get_settings
from app.core.errors import ProblemDetails, register_exception_handlers
from app.core.logging import configure_logging
from app.db.session import DatabaseManager


def create_app(
    settings: Settings | None = None,
    db_manager: DatabaseManager | None = None,
) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    resolved = settings or get_settings()
    resolved_db = db_manager or DatabaseManager(resolved)
    configure_logging(resolved.log_level)

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        try:
            yield
        finally:
            await resolved_db.dispose()

    app = FastAPI(
        title=f"{resolved.app_name} API",
        version=resolved.app_version,
        description=(
            "Universal AI-powered roadmap generation and execution API. "
            "Designed for decoupled web and native Kotlin/Jetpack Compose Android clients."
        ),
        openapi_url=f"{resolved.api_v1_prefix}/openapi.json",
        docs_url=f"{resolved.api_v1_prefix}/docs" if resolved.environment != "production" else None,
        redoc_url=None,
        lifespan=lifespan,
        responses={
            401: {"model": ProblemDetails, "description": "Authentication required or invalid"},
            422: {"model": ProblemDetails, "description": "Validation error"},
        },
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=resolved.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-Request-ID"],
    )

    @app.middleware("http")
    async def attach_request_id_and_headers(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        request_id = request.headers.get("X-Request-ID") or str(uuid4())
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    register_exception_handlers(app)
    app.dependency_overrides[get_db_manager] = lambda: resolved_db
    if settings is not None:
        app.dependency_overrides[get_settings] = lambda: resolved
    app.include_router(api_v1_router, prefix=resolved.api_v1_prefix)
    return app


app = create_app()
