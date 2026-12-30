from __future__ import annotations

import re
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Response

from app.api.v1.profile import get_db_manager
from app.core.errors import AppError
from app.core.security import AuthenticatedUser, require_current_user
from app.db.repositories.draft_repository import get_roadmap_detail_for_user
from app.db.session import DatabaseManager
from app.services.export_service import (
    export_roadmap_csv,
    export_roadmap_json,
    export_roadmap_markdown,
    export_roadmap_pdf,
)

router = APIRouter(prefix="/roadmaps/{roadmap_id}/export", tags=["exports"])

ExportFormat = Literal["pdf", "json", "csv", "markdown"]


def _safe_slug(title: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", title.lower()).strip("-")
    return slug[:60] or "roadmap"


@router.get(
    "/{fmt}",
    summary="Export an owned roadmap as PDF, JSON, CSV, or Markdown",
)
async def export_roadmap(
    roadmap_id: UUID,
    fmt: ExportFormat,
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    db: Annotated[DatabaseManager, Depends(get_db_manager)],
) -> Response:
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

    slug = _safe_slug(detail.title)
    if fmt == "pdf":
        return Response(
            content=export_roadmap_pdf(detail),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{slug}.pdf"'},
        )
    if fmt == "json":
        return Response(
            content=export_roadmap_json(detail),
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="{slug}.json"'},
        )
    if fmt == "csv":
        return Response(
            content=export_roadmap_csv(detail),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{slug}.csv"'},
        )
    return Response(
        content=export_roadmap_markdown(detail),
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{slug}.md"'},
    )
