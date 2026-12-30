from __future__ import annotations

import json
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import RowMapping, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.repositories.draft_repository import get_roadmap_detail_for_user
from app.db.repositories.revision_repository import record_revision
from app.schemas.reassessment import (
    ApplyReassessmentResponse,
    ChangeDecision,
    ProposedChangeItem,
    ReassessmentProposalDetail,
)


def _row_to_proposal(row: RowMapping) -> ReassessmentProposalDetail:
    raw_changes = row["changes"] if isinstance(row.get("changes"), list) else []
    raw_warnings = row["warnings"] if isinstance(row.get("warnings"), list) else []
    return ReassessmentProposalDetail(
        id=row["id"],
        roadmap_id=row["roadmap_id"],
        base_version=int(row["base_version"]),
        status=row["status"],
        summary=row["summary"],
        instructions=row["instructions"],
        provider=row["provider"],
        model=row["model"],
        fallback_used=bool(row.get("fallback_used", False)),
        changes=[ProposedChangeItem.model_validate(item) for item in raw_changes],
        warnings=[str(w) for w in raw_warnings],
        applied_revision_number=row.get("applied_revision_number"),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


async def create_proposal_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
    base_version: int,
    summary: str,
    instructions: str,
    provider: str,
    model: str,
    fallback_used: bool,
    changes: list[ProposedChangeItem],
    warnings: list[str],
) -> ReassessmentProposalDetail:
    res = await session.execute(
        text(
            """
            insert into public.roadmap_reassessment_proposals (
              id, roadmap_id, user_id, base_version, status, summary, instructions,
              provider, model, fallback_used, changes, warnings
            )
            values (
              :id, :roadmap_id, :user_id, :base_version, 'pending', :summary, :instructions,
              :provider, :model, :fallback_used, cast(:changes as jsonb), cast(:warnings as jsonb)
            )
            returning id, roadmap_id, base_version, status, summary, instructions,
                      provider, model, fallback_used, changes, warnings,
                      applied_revision_number, created_at, updated_at
            """
        ),
        {
            "id": uuid4(),
            "roadmap_id": roadmap_id,
            "user_id": user_id,
            "base_version": base_version,
            "summary": summary,
            "instructions": instructions,
            "provider": provider,
            "model": model,
            "fallback_used": fallback_used,
            "changes": json.dumps([c.model_dump(mode="json") for c in changes]),
            "warnings": json.dumps(warnings),
        },
    )
    return _row_to_proposal(res.mappings().one())


async def get_proposal_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
    proposal_id: UUID,
) -> ReassessmentProposalDetail | None:
    res = await session.execute(
        text(
            """
            select id, roadmap_id, base_version, status, summary, instructions,
                   provider, model, fallback_used, changes, warnings,
                   applied_revision_number, created_at, updated_at
            from public.roadmap_reassessment_proposals
            where id = :proposal_id and roadmap_id = :roadmap_id and user_id = :user_id
            """
        ),
        {"proposal_id": proposal_id, "roadmap_id": roadmap_id, "user_id": user_id},
    )
    row = res.mappings().first()
    return _row_to_proposal(row) if row is not None else None


async def update_proposal_decisions(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
    proposal_id: UUID,
    decisions: dict[str, ChangeDecision],
) -> ReassessmentProposalDetail | None:
    proposal = await get_proposal_for_user(
        session, user_id=user_id, roadmap_id=roadmap_id, proposal_id=proposal_id
    )
    if proposal is None or proposal.status != "pending":
        return None

    updated_changes = [
        c.model_copy(update={"decision": decisions.get(c.change_id, c.decision)})
        for c in proposal.changes
    ]
    res = await session.execute(
        text(
            """
            update public.roadmap_reassessment_proposals
            set changes = cast(:changes as jsonb), updated_at = :now
            where id = :proposal_id and roadmap_id = :roadmap_id and user_id = :user_id
            returning id, roadmap_id, base_version, status, summary, instructions,
                      provider, model, fallback_used, changes, warnings,
                      applied_revision_number, created_at, updated_at
            """
        ),
        {
            "proposal_id": proposal_id,
            "roadmap_id": roadmap_id,
            "user_id": user_id,
            "changes": json.dumps([c.model_dump(mode="json") for c in updated_changes]),
            "now": datetime.now(UTC),
        },
    )
    row = res.mappings().first()
    return _row_to_proposal(row) if row is not None else None


async def apply_accepted_changes_transactionally(
    session: AsyncSession,
    *,
    user_id: UUID,
    roadmap_id: UUID,
    proposal_id: UUID,
    confirm_destructive: bool = False,
) -> tuple[str, ApplyReassessmentResponse | None]:
    """Apply only explicitly accepted changes inside the active transaction."""
    proposal = await get_proposal_for_user(
        session, user_id=user_id, roadmap_id=roadmap_id, proposal_id=proposal_id
    )
    if proposal is None:
        return ("not_found", None)
    if proposal.status != "pending":
        return ("already_applied", None)

    accepted = [c for c in proposal.changes if c.decision == "accepted"]
    if any(c.destructive for c in accepted) and not confirm_destructive:
        return ("needs_destructive_confirm", None)

    applied_count = 0
    skipped_count = len(proposal.changes) - len(accepted)
    summary_counts: dict[str, int] = {}

    for change in accepted:
        summary_counts[change.change_type] = summary_counts.get(change.change_type, 0) + 1
        pv: dict[str, Any] = change.proposed_value

        if change.change_type in {"add_task", "add_milestone"}:
            title = str(pv.get("title") or change.entity_title or "").strip()
            if not title:
                skipped_count += 1
                continue
            node_type = "milestone" if change.change_type == "add_milestone" else "task"
            await session.execute(
                text(
                    """
                    insert into public.roadmap_nodes (
                      id, roadmap_id, node_type, title, description,
                      estimated_minutes, status, sort_order
                    )
                    values (
                      :id, :roadmap_id, cast(:node_type as public.node_type),
                      :title, :description, :estimated_minutes,
                      cast('todo' as public.node_status), :sort_order
                    )
                    """
                ),
                {
                    "id": uuid4(),
                    "roadmap_id": roadmap_id,
                    "node_type": node_type,
                    "title": title[:240],
                    "description": pv.get("description"),
                    "estimated_minutes": pv.get("estimated_minutes"),
                    "sort_order": int(pv.get("sort_order", 999)),
                },
            )
            applied_count += 1
        elif change.change_type in {"update_task", "update_estimate", "reorder_task"}:
            if not change.entity_id or not pv:
                skipped_count += 1
                continue
            sets: list[str] = []
            params: dict[str, Any] = {
                "node_id": UUID(change.entity_id),
                "roadmap_id": roadmap_id,
            }
            if pv.get("title"):
                sets.append("title = :title")
                params["title"] = str(pv["title"])[:240]
            if "description" in pv:
                sets.append("description = :description")
                params["description"] = pv["description"]
            if "estimated_minutes" in pv:
                sets.append("estimated_minutes = :estimated_minutes")
                params["estimated_minutes"] = pv["estimated_minutes"]
            if "sort_order" in pv:
                sets.append("sort_order = :sort_order")
                params["sort_order"] = int(pv["sort_order"])
            if not sets:
                skipped_count += 1
                continue
            await session.execute(
                text(
                    f"update public.roadmap_nodes set {', '.join(sets)} "
                    "where id = :node_id and roadmap_id = :roadmap_id"
                ),
                params,
            )
            applied_count += 1
        elif change.change_type in {"remove_task", "remove_milestone"} and change.entity_id:
            await session.execute(
                text(
                    "delete from public.roadmap_nodes "
                    "where id = :node_id and roadmap_id = :roadmap_id"
                ),
                {"node_id": UUID(change.entity_id), "roadmap_id": roadmap_id},
            )
            applied_count += 1
        elif change.change_type == "change_planning_mode" and pv.get("planning_mode"):
            await session.execute(
                text(
                    "update public.roadmaps "
                    "set planning_mode = cast(:mode as public.planning_mode) "
                    "where id = :roadmap_id and user_id = :user_id"
                ),
                {
                    "mode": str(pv["planning_mode"]),
                    "roadmap_id": roadmap_id,
                    "user_id": user_id,
                },
            )
            applied_count += 1
        else:
            skipped_count += 1

    latest = await get_roadmap_detail_for_user(session, user_id=user_id, roadmap_id=roadmap_id)
    assert latest is not None
    rev_num = await record_revision(
        session,
        roadmap_id=roadmap_id,
        user_id=user_id,
        reason="ai_reassess",
        snapshot=latest,
        diff_summary={
            "proposal_id": str(proposal_id),
            "applied_count": applied_count,
            "skipped_count": skipped_count,
            "by_type": summary_counts,
        },
    )

    await session.execute(
        text(
            """
            update public.roadmap_reassessment_proposals
            set status = 'applied', applied_revision_number = :rev_num, updated_at = :now
            where id = :proposal_id and user_id = :user_id
            """
        ),
        {
            "proposal_id": proposal_id,
            "user_id": user_id,
            "rev_num": rev_num,
            "now": datetime.now(UTC),
        },
    )

    return (
        "ok",
        ApplyReassessmentResponse(
            proposal_id=proposal_id,
            roadmap_id=roadmap_id,
            applied_count=applied_count,
            skipped_count=skipped_count,
            revision_number=rev_num,
            applied_at=datetime.now(UTC),
        ),
    )
