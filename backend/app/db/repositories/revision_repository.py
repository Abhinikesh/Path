from __future__ import annotations

import json
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.reassessment import RevisionRestoreResponse, RevisionSummaryResponse
from app.schemas.roadmap import RoadmapDetail


async def record_revision(
    session: AsyncSession,
    *,
    roadmap_id: UUID,
    user_id: UUID,
    reason: str,
    snapshot: RoadmapDetail,
    diff_summary: dict[str, Any] | None = None,
) -> int:
    rev_res = await session.execute(
        text(
            """
            select coalesce(max(revision_number), 0) + 1
            from public.roadmap_revisions
            where roadmap_id = :roadmap_id
            """
        ),
        {"roadmap_id": roadmap_id},
    )
    next_rev = int(rev_res.scalar_one())

    await session.execute(
        text(
            """
            insert into public.roadmap_revisions (
              id, roadmap_id, revision_number, reason, snapshot, diff_summary, created_by
            )
            values (
              :id, :roadmap_id, :revision_number, :reason,
              cast(:snapshot as jsonb), cast(:diff_summary as jsonb), :created_by
            )
            """
        ),
        {
            "id": uuid4(),
            "roadmap_id": roadmap_id,
            "revision_number": next_rev,
            "reason": reason,
            "snapshot": json.dumps(snapshot.model_dump(mode="json")),
            "diff_summary": json.dumps(diff_summary or {}),
            "created_by": user_id,
        },
    )
    return next_rev


async def list_revisions_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
) -> list[RevisionSummaryResponse]:
    res = await session.execute(
        text(
            """
            select rv.id, rv.roadmap_id, rv.revision_number, rv.reason,
                   rv.diff_summary, rv.created_at
            from public.roadmap_revisions rv
            join public.roadmaps r on r.id = rv.roadmap_id
            where rv.roadmap_id = :roadmap_id and r.user_id = :user_id
            order by rv.revision_number desc
            """
        ),
        {"roadmap_id": roadmap_id, "user_id": user_id},
    )
    return [
        RevisionSummaryResponse(
            id=row["id"],
            roadmap_id=row["roadmap_id"],
            revision_number=int(row["revision_number"]),
            reason=row["reason"],
            diff_summary=row["diff_summary"] if isinstance(row.get("diff_summary"), dict) else {},
            created_at=row["created_at"],
        )
        for row in res.mappings().all()
    ]


async def restore_revision_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
    revision_number: int,
) -> RevisionRestoreResponse | None:
    """Restore a previous revision snapshot non-destructively by recording a new revision."""
    res = await session.execute(
        text(
            """
            select rv.snapshot
            from public.roadmap_revisions rv
            join public.roadmaps r on r.id = rv.roadmap_id
            where rv.roadmap_id = :roadmap_id
              and rv.revision_number = :revision_number
              and r.user_id = :user_id
            """
        ),
        {"roadmap_id": roadmap_id, "revision_number": revision_number, "user_id": user_id},
    )
    row = res.mappings().first()
    if row is None or not isinstance(row.get("snapshot"), dict):
        return None

    snapshot = RoadmapDetail.model_validate(row["snapshot"])
    await session.execute(
        text(
            """
            update public.roadmaps
            set title = :title,
                description = :description,
                category = cast(:category as public.roadmap_category),
                planning_mode = cast(:planning_mode as public.planning_mode)
            where id = :roadmap_id and user_id = :user_id
            """
        ),
        {
            "roadmap_id": roadmap_id,
            "user_id": user_id,
            "title": snapshot.title,
            "description": snapshot.description,
            "category": snapshot.category.value,
            "planning_mode": snapshot.planning_mode.value,
        },
    )

    new_rev = await record_revision(
        session,
        roadmap_id=roadmap_id,
        user_id=user_id,
        reason="restore",
        snapshot=snapshot,
        diff_summary={"restored_from_revision": revision_number},
    )
    from datetime import UTC, datetime

    return RevisionRestoreResponse(
        roadmap_id=roadmap_id,
        restored_from_revision=revision_number,
        new_revision_number=new_rev,
        restored_at=datetime.now(UTC),
    )
