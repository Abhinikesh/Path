from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from app.schemas.common import ApiModel


class ShareLinkResponse(ApiModel):
    """Metadata returned for an existing share link (never exposes the raw token hash)."""

    id: UUID
    roadmap_id: UUID
    permission: Literal["read"] = "read"
    expires_at: datetime | None = None
    revoked_at: datetime | None = None
    created_at: datetime


class ShareLinkCreatedResponse(ShareLinkResponse):
    """Returned once on creation so the user can copy the opaque share token."""

    share_token: str
