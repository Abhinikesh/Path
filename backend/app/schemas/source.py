from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import Field

from app.schemas.common import ApiModel, SourceType


class SourceSegment(ApiModel):
    """Traceable unit of source input so no important detail is silently dropped."""

    segment_id: str = Field(min_length=1, max_length=64)
    page: int | None = Field(default=None, ge=1)
    heading: str | None = Field(default=None, max_length=200)
    text: str = Field(min_length=1)


class RoadmapSourceSummary(ApiModel):
    id: UUID
    roadmap_id: UUID
    source_type: SourceType
    original_filename: str | None = None
    mime_type: str | None = None
    used_ocr: bool = False
    page_count: int | None = Field(default=None, ge=1)
    segment_count: int = Field(default=0, ge=0)
    warnings: list[str] = Field(default_factory=list)
    created_at: datetime
