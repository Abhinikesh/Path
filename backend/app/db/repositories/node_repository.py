from __future__ import annotations

from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import RowMapping, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.common import Difficulty, NodeStatus, NodeType
from app.schemas.node import RoadmapNode, RoadmapNodeCreate, RoadmapNodeUpdate


def _row_to_node(row: RowMapping) -> RoadmapNode:
    return RoadmapNode(
        id=row["id"],
        roadmap_id=row["roadmap_id"],
        phase_id=row.get("phase_id"),
        parent_node_id=row.get("parent_node_id"),
        node_type=NodeType(row["node_type"]),
        title=row["title"],
        description=row.get("description"),
        completion_criteria=row.get("completion_criteria"),
        difficulty=Difficulty(row["difficulty"]) if row.get("difficulty") else None,
        estimated_minutes=row.get("estimated_minutes"),
        recurrence_rule=row.get("recurrence_rule"),
        day_offset=row.get("day_offset"),
        time_of_day=row.get("time_of_day"),
        status=NodeStatus(row["status"]),
        notes=row.get("notes"),
        sort_order=int(row["sort_order"]),
        position_x=row.get("position_x"),
        position_y=row.get("position_y"),
        source_refs=row["source_refs"] if isinstance(row.get("source_refs"), list) else [],
        is_user_edited=bool(row.get("is_user_edited", False)),
        edited_fields=list(row.get("edited_fields") or []),
        locked_by_user=bool(row.get("locked_by_user", False)),
        version=int(row.get("version", 1)),
        status_updated_at=row.get("status_updated_at"),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


_NODE_COLUMNS = (
    "id, roadmap_id, phase_id, parent_node_id, node_type, title, description, "
    "completion_criteria, difficulty, estimated_minutes, recurrence_rule, day_offset, "
    "time_of_day, status, notes, sort_order, position_x, position_y, source_refs, "
    "is_user_edited, edited_fields, locked_by_user, version, status_updated_at, "
    "created_at, updated_at"
)


async def _user_owns_roadmap(session: AsyncSession, *, user_id: UUID, roadmap_id: UUID) -> bool:
    res = await session.execute(
        text("select 1 from public.roadmaps where id = :roadmap_id and user_id = :user_id"),
        {"roadmap_id": roadmap_id, "user_id": user_id},
    )
    return res.first() is not None


async def create_node_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
    payload: RoadmapNodeCreate,
) -> RoadmapNode | None:
    """Create a task, subtask, milestone, or recurring item in an owned roadmap."""
    if not await _user_owns_roadmap(session, user_id=user_id, roadmap_id=roadmap_id):
        return None

    result = await session.execute(
        text(
            f"""
            insert into public.roadmap_nodes (
              id, roadmap_id, phase_id, parent_node_id, node_type, title,
              description, completion_criteria, difficulty, estimated_minutes,
              recurrence_rule, day_offset, time_of_day, notes, sort_order,
              is_user_edited
            )
            values (
              :id, :roadmap_id, :phase_id, :parent_node_id,
              cast(:node_type as public.node_type), :title,
              :description, :completion_criteria,
              cast(:difficulty as public.node_difficulty), :estimated_minutes,
              :recurrence_rule, :day_offset, :time_of_day, :notes, :sort_order,
              true
            )
            returning {_NODE_COLUMNS}
            """
        ),
        {
            "id": uuid4(),
            "roadmap_id": roadmap_id,
            "phase_id": payload.phase_id,
            "parent_node_id": payload.parent_node_id,
            "node_type": payload.node_type.value,
            "title": payload.title.strip(),
            "description": payload.description,
            "completion_criteria": payload.completion_criteria,
            "difficulty": payload.difficulty.value if payload.difficulty else None,
            "estimated_minutes": payload.estimated_minutes,
            "recurrence_rule": payload.recurrence_rule,
            "day_offset": payload.day_offset,
            "time_of_day": payload.time_of_day,
            "notes": payload.notes,
            "sort_order": payload.sort_order,
        },
    )
    return _row_to_node(result.mappings().one())


async def get_node_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
    node_id: UUID,
) -> RoadmapNode | None:
    result = await session.execute(
        text(
            f"""
            select {_NODE_COLUMNS}
            from public.roadmap_nodes n
            where n.id = :node_id
              and n.roadmap_id = :roadmap_id
              and exists (
                select 1 from public.roadmaps r
                where r.id = n.roadmap_id and r.user_id = :user_id
              )
            """
        ),
        {"node_id": node_id, "roadmap_id": roadmap_id, "user_id": user_id},
    )
    row = result.mappings().first()
    return _row_to_node(row) if row is not None else None


async def update_node_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
    node_id: UUID,
    payload: RoadmapNodeUpdate,
) -> tuple[str, RoadmapNode | None]:
    """Update a node with optimistic concurrency protection via ``expected_version``.

    Returns ``("ok", node)``, ``("not_found", None)``, or ``("conflict", current_node)``.
    """
    fields_set = payload.model_fields_set - {"expected_version"}
    updates: list[str] = []
    params: dict[str, Any] = {
        "node_id": node_id,
        "roadmap_id": roadmap_id,
        "user_id": user_id,
    }

    if "phase_id" in fields_set:
        updates.append("phase_id = :phase_id")
        params["phase_id"] = payload.phase_id
    if "parent_node_id" in fields_set:
        updates.append("parent_node_id = :parent_node_id")
        params["parent_node_id"] = payload.parent_node_id
    if "node_type" in fields_set and payload.node_type is not None:
        updates.append("node_type = cast(:node_type as public.node_type)")
        params["node_type"] = payload.node_type.value
    if "title" in fields_set and payload.title is not None:
        updates.append("title = :title")
        params["title"] = payload.title.strip()
    if "description" in fields_set:
        updates.append("description = :description")
        params["description"] = payload.description
    if "completion_criteria" in fields_set:
        updates.append("completion_criteria = :completion_criteria")
        params["completion_criteria"] = payload.completion_criteria
    if "difficulty" in fields_set:
        updates.append("difficulty = cast(:difficulty as public.node_difficulty)")
        params["difficulty"] = payload.difficulty.value if payload.difficulty else None
    if "estimated_minutes" in fields_set:
        updates.append("estimated_minutes = :estimated_minutes")
        params["estimated_minutes"] = payload.estimated_minutes
    if "recurrence_rule" in fields_set:
        updates.append("recurrence_rule = :recurrence_rule")
        params["recurrence_rule"] = payload.recurrence_rule
    if "day_offset" in fields_set:
        updates.append("day_offset = :day_offset")
        params["day_offset"] = payload.day_offset
    if "time_of_day" in fields_set:
        updates.append("time_of_day = :time_of_day")
        params["time_of_day"] = payload.time_of_day
    if "status" in fields_set and payload.status is not None:
        updates.append("status = cast(:status as public.node_status)")
        params["status"] = payload.status.value
    if "notes" in fields_set:
        updates.append("notes = :notes")
        params["notes"] = payload.notes
    if "sort_order" in fields_set and payload.sort_order is not None:
        updates.append("sort_order = :sort_order")
        params["sort_order"] = payload.sort_order
    if "position_x" in fields_set:
        updates.append("position_x = :position_x")
        params["position_x"] = payload.position_x
    if "position_y" in fields_set:
        updates.append("position_y = :position_y")
        params["position_y"] = payload.position_y
    if "locked_by_user" in fields_set and payload.locked_by_user is not None:
        updates.append("locked_by_user = :locked_by_user")
        params["locked_by_user"] = payload.locked_by_user

    if not updates:
        existing = await get_node_for_user(
            session, user_id=user_id, roadmap_id=roadmap_id, node_id=node_id
        )
        return ("not_found", None) if existing is None else ("ok", existing)

    version_clause = ""
    if payload.expected_version is not None:
        version_clause = " and version = :expected_version"
        params["expected_version"] = payload.expected_version

    set_clause = ", ".join(updates)
    result = await session.execute(
        text(
            f"""
            update public.roadmap_nodes n
            set {set_clause}
            where n.id = :node_id
              and n.roadmap_id = :roadmap_id
              and exists (
                select 1 from public.roadmaps r
                where r.id = n.roadmap_id and r.user_id = :user_id
              ){version_clause}
            returning {_NODE_COLUMNS}
            """
        ),
        params,
    )
    row = result.mappings().first()
    if row is not None:
        return ("ok", _row_to_node(row))

    # Distinguish 404 (missing/foreign) from 409 (optimistic concurrency conflict)
    existing = await get_node_for_user(
        session, user_id=user_id, roadmap_id=roadmap_id, node_id=node_id
    )
    if existing is None:
        return ("not_found", None)
    return ("conflict", existing)


async def delete_node_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
    node_id: UUID,
) -> bool:
    result = await session.execute(
        text(
            """
            delete from public.roadmap_nodes n
            where n.id = :node_id
              and n.roadmap_id = :roadmap_id
              and exists (
                select 1 from public.roadmaps r
                where r.id = n.roadmap_id and r.user_id = :user_id
              )
            returning n.id
            """
        ),
        {"node_id": node_id, "roadmap_id": roadmap_id, "user_id": user_id},
    )
    return result.first() is not None
