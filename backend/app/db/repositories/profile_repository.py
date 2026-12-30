from __future__ import annotations

import json
from typing import Any
from uuid import UUID

from sqlalchemy import RowMapping, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.profile import ProfileResponse, ProfileUpdateRequest


def _row_to_profile(row: RowMapping) -> ProfileResponse:
    raw_prefs = row.get("preferences")
    prefs = raw_prefs if isinstance(raw_prefs, dict) else {}
    return ProfileResponse(
        id=row["id"],
        email=row.get("email"),
        display_name=row.get("display_name"),
        avatar_url=row.get("avatar_url"),
        timezone=row.get("timezone") or "UTC",
        preferences=prefs,
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


async def get_or_create_profile(
    session: AsyncSession,
    *,
    user_id: UUID,
    email: str | None = None,
    display_name: str | None = None,
    avatar_url: str | None = None,
) -> ProfileResponse:
    """Idempotently initialize or retrieve the authenticated user's profile.

    Safe to call repeatedly across sign-ups, Google OAuth logins, and refreshes
    without duplicating rows or clobbering user-edited profile fields.
    """
    result = await session.execute(
        text(
            """
            insert into public.profiles (id, email, display_name, avatar_url)
            values (:id, :email, :display_name, :avatar_url)
            on conflict (id) do update
            set
              email = coalesce(public.profiles.email, excluded.email),
              display_name = coalesce(public.profiles.display_name, excluded.display_name),
              avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url)
            returning id, email, display_name, avatar_url, timezone, preferences,
                      created_at, updated_at
            """
        ),
        {
            "id": user_id,
            "email": email,
            "display_name": display_name,
            "avatar_url": avatar_url,
        },
    )
    row = result.mappings().one()
    return _row_to_profile(row)


async def update_profile(
    session: AsyncSession,
    *,
    user_id: UUID,
    payload: ProfileUpdateRequest,
) -> ProfileResponse | None:
    """Update only explicitly provided fields on the authenticated user's own profile."""
    updates: list[str] = []
    params: dict[str, Any] = {"id": user_id}

    if payload.display_name is not None:
        updates.append("display_name = :display_name")
        params["display_name"] = payload.display_name.strip()
    if payload.timezone is not None:
        updates.append("timezone = :timezone")
        params["timezone"] = payload.timezone.strip()
    if payload.preferences is not None:
        updates.append("preferences = cast(:preferences as jsonb)")
        params["preferences"] = json.dumps(payload.preferences)

    if not updates:
        result = await session.execute(
            text(
                """
                select id, email, display_name, avatar_url, timezone, preferences,
                       created_at, updated_at
                from public.profiles
                where id = :id
                """
            ),
            params,
        )
    else:
        set_clause = ", ".join(updates)
        result = await session.execute(
            text(
                f"""
                update public.profiles
                set {set_clause}
                where id = :id
                returning id, email, display_name, avatar_url, timezone, preferences,
                          created_at, updated_at
                """
            ),
            params,
        )
    row = result.mappings().first()
    return _row_to_profile(row) if row is not None else None
