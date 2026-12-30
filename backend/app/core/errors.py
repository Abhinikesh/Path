from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException as StarletteHTTPException


class ProblemDetails(BaseModel):
    """RFC 7807-compatible error response shared by web and future Android clients."""

    type: str = "about:blank"
    title: str
    status: int
    detail: str
    code: str
    instance: str | None = None
    request_id: str | None = None
    errors: list[dict[str, str]] = Field(default_factory=list)


class AppError(Exception):
    """Base domain exception mapped cleanly to HTTP Problem Details responses."""

    def __init__(
        self,
        *,
        status_code: int,
        code: str,
        title: str,
        detail: str,
    ) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.code = code
        self.title = title
        self.detail = detail


def _request_id(request: Request) -> str | None:
    value = getattr(request.state, "request_id", None)
    return str(value) if value is not None else None


def register_exception_handlers(app: FastAPI) -> None:
    """Register unified exception handlers so clients always receive structured JSON."""

    @app.exception_handler(AppError)
    async def handle_app_error(request: Request, exc: AppError) -> JSONResponse:
        body = ProblemDetails(
            title=exc.title,
            status=exc.status_code,
            detail=exc.detail,
            code=exc.code,
            instance=str(request.url.path),
            request_id=_request_id(request),
        )
        return JSONResponse(status_code=exc.status_code, content=body.model_dump())

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        body = ProblemDetails(
            title="HTTP Error",
            status=exc.status_code,
            detail=str(exc.detail),
            code=f"http_{exc.status_code}",
            instance=str(request.url.path),
            request_id=_request_id(request),
        )
        return JSONResponse(status_code=exc.status_code, content=body.model_dump())

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        issues = [
            {
                "field": ".".join(str(part) for part in err.get("loc", ())),
                "message": str(err.get("msg", "Invalid value")),
            }
            for err in exc.errors()
        ]
        body = ProblemDetails(
            title="Validation Failed",
            status=422,
            detail="One or more request fields failed validation.",
            code="validation_error",
            instance=str(request.url.path),
            request_id=_request_id(request),
            errors=issues,
        )
        return JSONResponse(status_code=422, content=body.model_dump())
