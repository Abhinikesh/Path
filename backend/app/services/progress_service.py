from __future__ import annotations

from collections.abc import Iterable

from app.schemas.common import NodeStatus
from app.schemas.roadmap import RoadmapProgress


def calculate_progress(statuses: Iterable[NodeStatus]) -> RoadmapProgress:
    """Calculate roadmap completion percentage consistently with the DB trigger.

    Skipped nodes are excluded from the actionable denominator so users aren't
    penalized for intentionally dismissing irrelevant tasks.
    """
    status_list = list(statuses)
    completed = sum(1 for s in status_list if s == NodeStatus.COMPLETED)
    skipped = sum(1 for s in status_list if s == NodeStatus.SKIPPED)
    in_progress = sum(1 for s in status_list if s == NodeStatus.IN_PROGRESS)
    actionable = len(status_list) - skipped
    pct = 0.0 if actionable <= 0 else round((completed / actionable) * 100.0, 2)

    return RoadmapProgress(
        total_nodes=len(status_list),
        completed_nodes=completed,
        skipped_nodes=skipped,
        in_progress_nodes=in_progress,
        progress_pct=pct,
    )
