from __future__ import annotations

from collections import deque
from dataclasses import dataclass
from uuid import UUID

from app.schemas.common import EdgeType

# Directed edge types that must remain acyclic (strict DAG invariant).
DAG_ENFORCED_EDGES: frozenset[EdgeType] = frozenset({EdgeType.PREREQUISITE, EdgeType.BLOCKS})


@dataclass(frozen=True, slots=True)
class EdgeRef:
    source_id: UUID
    target_id: UUID
    edge_type: EdgeType


@dataclass(frozen=True, slots=True)
class DagValidationResult:
    is_valid: bool
    topological_order: list[UUID]
    errors: list[str]


def validate_dependency_graph(
    node_ids: set[UUID],
    edges: list[EdgeRef],
) -> DagValidationResult:
    """Validate foreign-key integrity, self-loops, and acyclicity using Kahn's algorithm."""
    errors: list[str] = []
    adjacency: dict[UUID, list[UUID]] = {node_id: [] for node_id in node_ids}
    in_degree: dict[UUID, int] = dict.fromkeys(node_ids, 0)

    for edge in edges:
        if edge.source_id not in node_ids:
            errors.append(f"Edge source {edge.source_id} does not exist in roadmap nodes.")
            continue
        if edge.target_id not in node_ids:
            errors.append(f"Edge target {edge.target_id} does not exist in roadmap nodes.")
            continue
        if edge.source_id == edge.target_id:
            errors.append(f"Self-loop detected on node {edge.source_id}.")
            continue
        if edge.edge_type in DAG_ENFORCED_EDGES:
            adjacency[edge.source_id].append(edge.target_id)
            in_degree[edge.target_id] += 1

    if errors:
        return DagValidationResult(is_valid=False, topological_order=[], errors=errors)

    queue: deque[UUID] = deque(sorted((nid for nid, deg in in_degree.items() if deg == 0), key=str))
    order: list[UUID] = []

    while queue:
        current = queue.popleft()
        order.append(current)
        for neighbor in adjacency[current]:
            in_degree[neighbor] -= 1
            if in_degree[neighbor] == 0:
                queue.append(neighbor)

    if len(order) != len(node_ids):
        cyclic_nodes = sorted(str(nid) for nid, deg in in_degree.items() if deg > 0)
        errors.append(f"Dependency cycle detected involving nodes: {', '.join(cyclic_nodes)}.")
        return DagValidationResult(is_valid=False, topological_order=[], errors=errors)

    return DagValidationResult(is_valid=True, topological_order=order, errors=[])
