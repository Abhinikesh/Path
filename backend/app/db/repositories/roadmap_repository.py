from __future__ import annotations

from typing import Any
from uuid import UUID

from sqlalchemy import RowMapping, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.common import PlanningMode, RoadmapCategory, RoadmapStatus
from app.schemas.roadmap import (
    RoadmapCreateRequest,
    RoadmapProgress,
    RoadmapSummary,
    RoadmapUpdateRequest,
)


def _row_to_summary(row: RowMapping) -> RoadmapSummary:
    return RoadmapSummary(
        id=row["id"],
        title=row["title"],
        description=row.get("description"),
        category=RoadmapCategory(row["category"]),
        planning_mode=PlanningMode(row["planning_mode"]),
        status=RoadmapStatus(row["status"]),
        progress=RoadmapProgress(
            total_nodes=int(row["total_nodes"]),
            completed_nodes=int(row["completed_nodes"]),
            skipped_nodes=int(row["skipped_nodes"]),
            in_progress_nodes=int(row["in_progress_nodes"]),
            progress_pct=float(row["progress_pct"]),
        ),
        estimated_minutes=row.get("estimated_minutes"),
        schema_version=int(row["schema_version"]),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


_SUMMARY_COLUMNS = (
    "id, title, description, category, planning_mode, status, "
    "total_nodes, completed_nodes, skipped_nodes, in_progress_nodes, "
    "progress_pct, estimated_minutes, schema_version, created_at, updated_at"
)


async def list_roadmaps_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    limit: int = 50,
) -> list[RoadmapSummary]:
    result = await session.execute(
        text(
            f"""
            select {_SUMMARY_COLUMNS}
            from public.roadmaps
            where user_id = :user_id
            order by updated_at desc
            limit :limit
            """
        ),
        {"user_id": user_id, "limit": limit},
    )
    return [_row_to_summary(row) for row in result.mappings().all()]


async def get_roadmap_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
) -> RoadmapSummary | None:
    result = await session.execute(
        text(
            f"""
            select {_SUMMARY_COLUMNS}
            from public.roadmaps
            where id = :roadmap_id and user_id = :user_id
            """
        ),
        {"roadmap_id": roadmap_id, "user_id": user_id},
    )
    row = result.mappings().first()
    return _row_to_summary(row) if row is not None else None


async def create_roadmap_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    payload: RoadmapCreateRequest,
) -> RoadmapSummary:
    result = await session.execute(
        text(
            f"""
            insert into public.roadmaps (user_id, title, description, category, planning_mode)
            values (
              :user_id,
              :title,
              :description,
              cast(:category as public.roadmap_category),
              cast(:planning_mode as public.planning_mode)
            )
            returning {_SUMMARY_COLUMNS}
            """
        ),
        {
            "user_id": user_id,
            "title": payload.title.strip(),
            "description": payload.description,
            "category": payload.category.value,
            "planning_mode": payload.planning_mode.value,
        },
    )
    return _row_to_summary(result.mappings().one())


async def update_roadmap_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
    payload: RoadmapUpdateRequest,
) -> RoadmapSummary | None:
    """Update owned roadmap metadata (rename, description, category, planning_mode, archive)."""
    updates: list[str] = []
    params: dict[str, Any] = {"roadmap_id": roadmap_id, "user_id": user_id}

    if payload.title is not None:
        updates.append("title = :title")
        params["title"] = payload.title.strip()
    if payload.description is not None:
        updates.append("description = :description")
        params["description"] = payload.description
    if payload.category is not None:
        updates.append("category = cast(:category as public.roadmap_category)")
        params["category"] = payload.category.value
    if payload.planning_mode is not None:
        updates.append("planning_mode = cast(:planning_mode as public.planning_mode)")
        params["planning_mode"] = payload.planning_mode.value
    if payload.status is not None:
        updates.append("status = cast(:status as public.roadmap_status)")
        params["status"] = payload.status.value

    if not updates:
        return await get_roadmap_for_user(session, user_id=user_id, roadmap_id=roadmap_id)

    set_clause = ", ".join(updates)
    result = await session.execute(
        text(
            f"""
            update public.roadmaps
            set {set_clause}
            where id = :roadmap_id and user_id = :user_id
            returning {_SUMMARY_COLUMNS}
            """
        ),
        params,
    )
    row = result.mappings().first()
    return _row_to_summary(row) if row is not None else None


async def delete_roadmap_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
) -> bool:
    result = await session.execute(
        text(
            """
            delete from public.roadmaps
            where id = :roadmap_id and user_id = :user_id
            returning id
            """
        ),
        {"roadmap_id": roadmap_id, "user_id": user_id},
    )
    return result.first() is not None
