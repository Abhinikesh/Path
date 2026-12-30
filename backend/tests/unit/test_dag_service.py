from __future__ import annotations

from uuid import uuid4

from app.schemas.common import EdgeType
from app.services.dag_service import EdgeRef, validate_dependency_graph


def test_valid_linear_dag_produces_topological_order() -> None:
    a, b, c = uuid4(), uuid4(), uuid4()
    result = validate_dependency_graph(
        {a, b, c},
        [
            EdgeRef(a, b, EdgeType.PREREQUISITE),
            EdgeRef(b, c, EdgeType.BLOCKS),
        ],
    )
    assert result.is_valid is True
    assert result.topological_order == [a, b, c]
    assert result.errors == []


def test_detects_dependency_cycle() -> None:
    a, b, c = uuid4(), uuid4(), uuid4()
    result = validate_dependency_graph(
        {a, b, c},
        [
            EdgeRef(a, b, EdgeType.PREREQUISITE),
            EdgeRef(b, c, EdgeType.PREREQUISITE),
            EdgeRef(c, a, EdgeType.PREREQUISITE),
        ],
    )
    assert result.is_valid is False
    assert any("cycle" in err.lower() for err in result.errors)


def test_allows_bidirectional_related_edges() -> None:
    a, b = uuid4(), uuid4()
    result = validate_dependency_graph(
        {a, b},
        [
            EdgeRef(a, b, EdgeType.RELATED),
            EdgeRef(b, a, EdgeType.RELATED),
        ],
    )
    assert result.is_valid is True


def test_rejects_self_loop_and_missing_node() -> None:
    a = uuid4()
    missing = uuid4()
    result = validate_dependency_graph(
        {a},
        [
            EdgeRef(a, a, EdgeType.PREREQUISITE),
            EdgeRef(a, missing, EdgeType.SEQUENCE),
        ],
    )
    assert result.is_valid is False
    assert len(result.errors) == 2
