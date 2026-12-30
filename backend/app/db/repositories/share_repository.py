from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy import RowMapping, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.share import ShareLinkResponse


def _row_to_share(row: RowMapping) -> ShareLinkResponse:
    return ShareLinkResponse(
        id=row["id"],
        roadmap_id=row["roadmap_id"],
        permission="read",
        expires_at=row.get("expires_at"),
        revoked_at=row.get("revoked_at"),
        created_at=row["created_at"],
    )


async def list_shares_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
) -> list[ShareLinkResponse]:
    res = await session.execute(
        text(
            """
            select s.id, s.roadmap_id, s.permission, s.expires_at, s.revoked_at, s.created_at
            from public.roadmap_shares s
            join public.roadmaps r on r.id = s.roadmap_id
            where s.roadmap_id = :roadmap_id and r.user_id = :user_id
            order by s.created_at desc
            """
        ),
        {"roadmap_id": roadmap_id, "user_id": user_id},
    )
    return [_row_to_share(row) for row in res.mappings().all()]


async def create_share_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
    token_hash: str,
    expires_at: datetime | None,
) -> ShareLinkResponse | None:
    owns = await session.execute(
        text("select 1 from public.roadmaps where id = :roadmap_id and user_id = :user_id"),
        {"roadmap_id": roadmap_id, "user_id": user_id},
    )
    if owns.first() is None:
        return None

    res = await session.execute(
        text(
            """
            insert into public.roadmap_shares (
              id, roadmap_id, token_hash, permission, expires_at, created_by
            )
            values (:id, :roadmap_id, :token_hash, 'read', :expires_at, :created_by)
            returning id, roadmap_id, permission, expires_at, revoked_at, created_at
            """
        ),
        {
            "id": uuid4(),
            "roadmap_id": roadmap_id,
            "token_hash": token_hash,
            "expires_at": expires_at,
            "created_by": user_id,
        },
    )
    return _row_to_share(res.mappings().one())


async def revoke_share_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
    share_id: UUID,
) -> ShareLinkResponse | None:
    res = await session.execute(
        text(
            """
            update public.roadmap_shares s
            set revoked_at = :now
            where s.id = :share_id
              and s.roadmap_id = :roadmap_id
              and exists (
                select 1 from public.roadmaps r
                where r.id = s.roadmap_id and r.user_id = :user_id
              )
            returning s.id, s.roadmap_id, s.permission, s.expires_at, s.revoked_at, s.created_at
            """
        ),
        {
            "now": datetime.now(UTC),
            "share_id": share_id,
            "roadmap_id": roadmap_id,
            "user_id": user_id,
        },
    )
    row = res.mappings().first()
    return _row_to_share(row) if row is not None else None


async def resolve_active_share_roadmap_id(
    session: AsyncSession,
    *,
    token_hash: str,
) -> tuple[UUID, UUID] | None:
    """Resolve an active, unrevoked, unexpired share token to ``(roadmap_id, owner_id)``.

    Executed strictly server-side with hashed token comparison.
    """
    res = await session.execute(
        text(
            """
            select s.roadmap_id, r.user_id
            from public.roadmap_shares s
            join public.roadmaps r on r.id = s.roadmap_id
            where s.token_hash = :token_hash
              and s.revoked_at is null
              and (s.expires_at is null or s.expires_at > :now)
            """
        ),
        {"token_hash": token_hash, "now": datetime.now(UTC)},
    )
    row = res.mappings().first()
    if row is None:
        return None
    return row["roadmap_id"], row["user_id"]
