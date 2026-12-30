from __future__ import annotations

import json
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.pipeline import PipelineResult
from app.schemas.common import (
    Difficulty,
    EdgeType,
    GenerationRunStatus,
    NodeStatus,
    NodeType,
    PhaseType,
    PlanningMode,
    RoadmapCategory,
    RoadmapStatus,
)
from app.schemas.generation import DraftApprovalResponse, GenerationRunResponse
from app.schemas.node import RoadmapEdge, RoadmapNode
from app.schemas.roadmap import (
    RoadmapDetail,
    RoadmapMetadata,
    RoadmapPhase,
    RoadmapProgress,
)


async def persist_generated_draft(
    session: AsyncSession,
    *,
    user_id: UUID,
    pipeline_result: PipelineResult,
    idempotency_key: str | None = None,
) -> tuple[UUID, UUID]:
    """Persist an AI-generated roadmap strictly as ``status='draft'`` in one transaction.

    Also writes traceable ``roadmap_sources`` and ``ai_generation_runs`` provider metadata.
    Never auto-approves the roadmap.
    """
    roadmap_id = uuid4()
    run_id = UUID(pipeline_result.run_id)
    draft = pipeline_result.draft
    doc = pipeline_result.document

    metadata_json = json.dumps(
        {
            "assumptions": draft.assumptions,
            "unmapped_segment_ids": pipeline_result.completeness.unmapped_segment_ids,
            "source_coverage_pct": pipeline_result.completeness.coverage_pct,
            "extra": {
                "source_notes": pipeline_result.completeness.preserved_source_notes,
                "warnings": pipeline_result.warnings,
                "classification_reasons": pipeline_result.classification.reasons,
                "prompt_version": pipeline_result.prompt_version,
            },
        }
    )

    await session.execute(
        text(
            """
            insert into public.roadmaps (
              id, user_id, title, description, category, planning_mode, status, metadata
            )
            values (
              :id, :user_id, :title, :description,
              cast(:category as public.roadmap_category),
              cast(:planning_mode as public.planning_mode),
              cast('draft' as public.roadmap_status),
              cast(:metadata as jsonb)
            )
            """
        ),
        {
            "id": roadmap_id,
            "user_id": user_id,
            "title": draft.title,
            "description": draft.description,
            "category": draft.category.value,
            "planning_mode": draft.planning_mode.value,
            "metadata": metadata_json,
        },
    )

    # Persist traceable source document metadata & segments
    await session.execute(
        text(
            """
            insert into public.roadmap_sources (
              id, roadmap_id, user_id, source_type, original_filename, storage_path,
              mime_type, sha256_hash, used_ocr, page_count, raw_text, segments, warnings
            )
            values (
              :id, :roadmap_id, :user_id,
              cast(:source_type as public.source_type),
              :original_filename, :storage_path, :mime_type, :sha256_hash,
              :used_ocr, :page_count, :raw_text,
              cast(:segments as jsonb), cast(:warnings as jsonb)
            )
            """
        ),
        {
            "id": uuid4(),
            "roadmap_id": roadmap_id,
            "user_id": user_id,
            "source_type": doc.source_type.value,
            "original_filename": doc.original_filename,
            "storage_path": f"{user_id}/{roadmap_id}/{doc.safe_storage_filename}",
            "mime_type": doc.mime_type,
            "sha256_hash": doc.sha256_hash,
            "used_ocr": doc.used_ocr,
            "page_count": doc.page_count,
            "raw_text": doc.raw_text,
            "segments": json.dumps([s.model_dump(mode="json") for s in doc.segments]),
            "warnings": json.dumps(doc.warnings),
        },
    )

    # Persist phases
    phase_id_map: dict[str, UUID] = {}
    for phase in draft.phases:
        pid = uuid4()
        phase_id_map[phase.temp_id] = pid
        await session.execute(
            text(
                """
                insert into public.roadmap_phases (
                  id, roadmap_id, title, description, phase_type, sort_order
                )
                values (
                  :id, :roadmap_id, :title, :description,
                  cast(:phase_type as public.phase_type), :sort_order
                )
                """
            ),
            {
                "id": pid,
                "roadmap_id": roadmap_id,
                "title": phase.title,
                "description": phase.description,
                "phase_type": phase.phase_type.value,
                "sort_order": phase.sort_order,
            },
        )

    # Persist nodes (parents before children to satisfy FK)
    node_id_map: dict[str, UUID] = {n.temp_id: uuid4() for n in draft.nodes}
    pending = list(draft.nodes)
    inserted: set[str] = set()
    while pending:
        progressed = False
        next_pending = []
        for node in pending:
            if node.parent_temp_id is not None and node.parent_temp_id not in inserted:
                next_pending.append(node)
                continue
            await session.execute(
                text(
                    """
                    insert into public.roadmap_nodes (
                      id, roadmap_id, phase_id, parent_node_id, node_type, title,
                      description, completion_criteria, difficulty, estimated_minutes,
                      recurrence_rule, day_offset, time_of_day, status, sort_order, source_refs
                    )
                    values (
                      :id, :roadmap_id, :phase_id, :parent_node_id,
                      cast(:node_type as public.node_type), :title,
                      :description, :completion_criteria,
                      cast(:difficulty as public.node_difficulty), :estimated_minutes,
                      :recurrence_rule, :day_offset, :time_of_day,
                      cast('todo' as public.node_status), :sort_order,
                      cast(:source_refs as jsonb)
                    )
                    """
                ),
                {
                    "id": node_id_map[node.temp_id],
                    "roadmap_id": roadmap_id,
                    "phase_id": phase_id_map.get(node.phase_temp_id)
                    if node.phase_temp_id
                    else None,
                    "parent_node_id": node_id_map.get(node.parent_temp_id)
                    if node.parent_temp_id
                    else None,
                    "node_type": node.node_type.value,
                    "title": node.title,
                    "description": node.description,
                    "completion_criteria": node.completion_criteria,
                    "difficulty": node.difficulty.value if node.difficulty else None,
                    "estimated_minutes": node.estimated_minutes,
                    "recurrence_rule": node.recurrence_rule,
                    "day_offset": node.day_offset,
                    "time_of_day": node.time_of_day,
                    "sort_order": node.sort_order,
                    "source_refs": json.dumps(node.source_refs),
                },
            )
            inserted.add(node.temp_id)
            progressed = True
        if not progressed:
            break
        pending = next_pending

    # Persist edges
    for edge in draft.edges:
        await session.execute(
            text(
                """
                insert into public.roadmap_edges (
                  id, roadmap_id, source_node_id, target_node_id, edge_type
                )
                values (
                  :id, :roadmap_id, :source_node_id, :target_node_id,
                  cast(:edge_type as public.edge_type)
                )
                on conflict do nothing
                """
            ),
            {
                "id": uuid4(),
                "roadmap_id": roadmap_id,
                "source_node_id": node_id_map[edge.source_temp_id],
                "target_node_id": node_id_map[edge.target_temp_id],
                "edge_type": edge.edge_type.value,
            },
        )

    # Persist generation run ledger (tracks provider, fallback_used, attempt_count)
    await session.execute(
        text(
            """
            insert into public.ai_generation_runs (
              id, user_id, roadmap_id, run_type, status, current_stage,
              provider, model, fallback_used, attempt_count,
              input_tokens, output_tokens, latency_ms, idempotency_key
            )
            values (
              :id, :user_id, :roadmap_id,
              cast('generate' as public.generation_run_type),
              cast('completed' as public.generation_run_status),
              'persist_draft',
              :provider, :model, :fallback_used, :attempt_count,
              :input_tokens, :output_tokens, :latency_ms, :idempotency_key
            )
            """
        ),
        {
            "id": run_id,
            "user_id": user_id,
            "roadmap_id": roadmap_id,
            "provider": pipeline_result.provider_used,
            "model": pipeline_result.model_used,
            "fallback_used": pipeline_result.fallback_used,
            "attempt_count": max(1, len(pipeline_result.attempts)),
            "input_tokens": pipeline_result.input_tokens or 0,
            "output_tokens": pipeline_result.output_tokens or 0,
            "latency_ms": pipeline_result.latency_ms,
            "idempotency_key": idempotency_key,
        },
    )

    return run_id, roadmap_id


async def get_roadmap_detail_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
) -> RoadmapDetail | None:
    res = await session.execute(
        text(
            """
            select id, title, description, category, planning_mode, status,
                   total_nodes, completed_nodes, skipped_nodes, in_progress_nodes,
                   progress_pct, estimated_minutes, schema_version, metadata,
                   created_at, updated_at
            from public.roadmaps
            where id = :roadmap_id and user_id = :user_id
            """
        ),
        {"roadmap_id": roadmap_id, "user_id": user_id},
    )
    row = res.mappings().first()
    if row is None:
        return None

    phases_res = await session.execute(
        text(
            """
            select id, roadmap_id, title, description, phase_type, sort_order, metadata
            from public.roadmap_phases
            where roadmap_id = :roadmap_id
            order by sort_order asc
            """
        ),
        {"roadmap_id": roadmap_id},
    )
    phases = [
        RoadmapPhase(
            id=p["id"],
            roadmap_id=p["roadmap_id"],
            title=p["title"],
            description=p.get("description"),
            phase_type=PhaseType(p["phase_type"]),
            sort_order=int(p["sort_order"]),
            metadata=p["metadata"] if isinstance(p.get("metadata"), dict) else {},
        )
        for p in phases_res.mappings().all()
    ]

    nodes_res = await session.execute(
        text(
            """
            select id, roadmap_id, phase_id, parent_node_id, node_type, title,
                   description, completion_criteria, difficulty, estimated_minutes,
                   recurrence_rule, day_offset, time_of_day, status, notes, sort_order,
                   position_x, position_y, source_refs, is_user_edited, edited_fields,
                   locked_by_user, version, status_updated_at, created_at, updated_at
            from public.roadmap_nodes
            where roadmap_id = :roadmap_id
            order by sort_order asc
            """
        ),
        {"roadmap_id": roadmap_id},
    )
    nodes = [
        RoadmapNode(
            id=n["id"],
            roadmap_id=n["roadmap_id"],
            phase_id=n.get("phase_id"),
            parent_node_id=n.get("parent_node_id"),
            node_type=NodeType(n["node_type"]),
            title=n["title"],
            description=n.get("description"),
            completion_criteria=n.get("completion_criteria"),
            difficulty=Difficulty(n["difficulty"]) if n.get("difficulty") else None,
            estimated_minutes=n.get("estimated_minutes"),
            recurrence_rule=n.get("recurrence_rule"),
            day_offset=n.get("day_offset"),
            time_of_day=n.get("time_of_day"),
            status=NodeStatus(n["status"]),
            notes=n.get("notes"),
            sort_order=int(n["sort_order"]),
            position_x=n.get("position_x"),
            position_y=n.get("position_y"),
            source_refs=n["source_refs"] if isinstance(n.get("source_refs"), list) else [],
            is_user_edited=bool(n.get("is_user_edited", False)),
            edited_fields=list(n.get("edited_fields") or []),
            locked_by_user=bool(n.get("locked_by_user", False)),
            version=int(n.get("version", 1)),
            status_updated_at=n.get("status_updated_at"),
            created_at=n["created_at"],
            updated_at=n["updated_at"],
        )
        for n in nodes_res.mappings().all()
    ]

    edges_res = await session.execute(
        text(
            """
            select id, roadmap_id, source_node_id, target_node_id, edge_type, created_at
            from public.roadmap_edges
            where roadmap_id = :roadmap_id
            """
        ),
        {"roadmap_id": roadmap_id},
    )
    edges = [
        RoadmapEdge(
            id=e["id"],
            roadmap_id=e["roadmap_id"],
            source_node_id=e["source_node_id"],
            target_node_id=e["target_node_id"],
            edge_type=EdgeType(e["edge_type"]),
            created_at=e["created_at"],
        )
        for e in edges_res.mappings().all()
    ]

    raw_meta: dict[str, Any] = row["metadata"] if isinstance(row.get("metadata"), dict) else {}
    raw_extra = raw_meta.get("extra")
    extra_dict: dict[str, Any] = raw_extra if isinstance(raw_extra, dict) else {}
    return RoadmapDetail(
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
        metadata=RoadmapMetadata(
            assumptions=list(raw_meta.get("assumptions") or []),
            unmapped_segment_ids=list(raw_meta.get("unmapped_segment_ids") or []),
            source_coverage_pct=raw_meta.get("source_coverage_pct"),
            extra=extra_dict,
        ),
        phases=phases,
        nodes=nodes,
        edges=edges,
    )


async def approve_draft_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
) -> DraftApprovalResponse | None:
    """Explicitly approve a user-owned draft and snapshot it in ``roadmap_revisions``."""
    detail = await get_roadmap_detail_for_user(session, user_id=user_id, roadmap_id=roadmap_id)
    if detail is None:
        return None

    await session.execute(
        text(
            """
            update public.roadmaps
            set status = cast('active' as public.roadmap_status)
            where id = :roadmap_id and user_id = :user_id
            """
        ),
        {"roadmap_id": roadmap_id, "user_id": user_id},
    )

    rev_res = await session.execute(
        text(
            """
            select coalesce(max(revision_number), 0) + 1 as next_rev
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
              id, roadmap_id, revision_number, reason, snapshot, created_by
            )
            values (
              :id, :roadmap_id, :revision_number, 'approve',
              cast(:snapshot as jsonb), :created_by
            )
            """
        ),
        {
            "id": uuid4(),
            "roadmap_id": roadmap_id,
            "revision_number": next_rev,
            "snapshot": json.dumps(detail.model_dump(mode="json")),
            "created_by": user_id,
        },
    )

    return DraftApprovalResponse(
        roadmap_id=roadmap_id,
        status="active",
        revision_number=next_rev,
        approved_at=datetime.now(UTC),
    )


async def get_generation_run_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    run_id: UUID,
) -> GenerationRunResponse | None:
    res = await session.execute(
        text(
            """
            select id, roadmap_id, run_type, status, current_stage,
                   provider, model, fallback_used, error_code, error_message,
                   created_at, updated_at
            from public.ai_generation_runs
            where id = :run_id and user_id = :user_id
            """
        ),
        {"run_id": run_id, "user_id": user_id},
    )
    row = res.mappings().first()
    if row is None:
        return None
    return GenerationRunResponse(
        id=row["id"],
        roadmap_id=row.get("roadmap_id"),
        run_type=row["run_type"],
        status=GenerationRunStatus(row["status"]),
        current_stage=row.get("current_stage"),
        provider=row.get("provider"),
        model=row.get("model"),
        fallback_used=bool(row.get("fallback_used", False)),
        error_code=row.get("error_code"),
        error_message=row.get("error_message"),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )
