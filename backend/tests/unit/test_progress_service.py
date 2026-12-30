from __future__ import annotations

from app.schemas.common import NodeStatus
from app.services.progress_service import calculate_progress


def test_empty_roadmap_progress_is_zero() -> None:
    progress = calculate_progress([])
    assert progress.total_nodes == 0
    assert progress.completed_nodes == 0
    assert progress.progress_pct == 0.0


def test_skipped_nodes_excluded_from_actionable_denominator() -> None:
    progress = calculate_progress(
        [
            NodeStatus.COMPLETED,
            NodeStatus.COMPLETED,
            NodeStatus.TODO,
            NodeStatus.IN_PROGRESS,
            NodeStatus.SKIPPED,
        ]
    )
    assert progress.total_nodes == 5
    assert progress.completed_nodes == 2
    assert progress.skipped_nodes == 1
    assert progress.in_progress_nodes == 1
    assert progress.progress_pct == 50.0


def test_all_skipped_roadmap_handles_zero_division() -> None:
    progress = calculate_progress([NodeStatus.SKIPPED, NodeStatus.SKIPPED])
    assert progress.progress_pct == 0.0
