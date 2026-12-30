from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import MagicMock
from uuid import UUID, uuid4

import jwt
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.api.v1.profile import get_db_manager
from app.core.config import Settings
from app.main import create_app
from app.schemas.common import NodeStatus, NodeType, PlanningMode, RoadmapCategory, RoadmapStatus
from app.schemas.node import RoadmapNode, RoadmapNodeCreate, RoadmapNodeUpdate
from app.schemas.roadmap import RoadmapDetail, RoadmapProgress, RoadmapSummary, RoadmapUpdateRequest

TEST_SECRET = "m5-test-secret-with-at-least-thirty-two-bytes!"


def _token(user_id: UUID) -> str:
    return jwt.encode(
        {
            "sub": str(user_id),
            "email": "u@example.com",
            "role": "authenticated",
            "aud": "authenticated",
            "exp": datetime.now(UTC) + timedelta(minutes=15),
        },
        TEST_SECRET,
        algorithm="HS256",
    )


class InMemoryDb:
    def __init__(self) -> None:
        self.roadmaps: dict[UUID, tuple[UUID, RoadmapSummary]] = {}
        self.nodes: dict[UUID, tuple[UUID, RoadmapNode]] = {}

    @asynccontextmanager
    async def user_session(
        self, _user_id: UUID, _role: str = "authenticated"
    ) -> AsyncIterator[Any]:
        yield MagicMock()

    async def dispose(self) -> None:
        return None


def test_m5_node_crud_conflict_and_ownership(monkeypatch: pytest.MonkeyPatch) -> None:
    user_a = uuid4()
    user_b = uuid4()
    roadmap_id = uuid4()
    now = datetime.now(UTC)
    db = InMemoryDb()

    db.roadmaps[roadmap_id] = (
        user_a,
        RoadmapSummary(
            id=roadmap_id,
            title="Project Roadmap",
            category=RoadmapCategory.SOFTWARE_PROJECT,
            planning_mode=PlanningMode.DEPENDENCY_DAG,
            status=RoadmapStatus.ACTIVE,
            progress=RoadmapProgress(total_nodes=0, completed_nodes=0, progress_pct=0.0),
            created_at=now,
            updated_at=now,
        ),
    )

    async def fake_create_node(
        _s: Any, *, user_id: UUID, roadmap_id: UUID, payload: RoadmapNodeCreate
    ) -> RoadmapNode | None:
        entry = db.roadmaps.get(roadmap_id)
        if entry is None or entry[0] != user_id:
            return None
        node = RoadmapNode(
            id=uuid4(),
            roadmap_id=roadmap_id,
            parent_node_id=payload.parent_node_id,
            node_type=payload.node_type,
            title=payload.title,
            status=NodeStatus.TODO,
            version=1,
            created_at=now,
            updated_at=now,
        )
        db.nodes[node.id] = (user_id, node)
        return node

    async def fake_update_node(
        _s: Any,
        *,
        user_id: UUID,
        roadmap_id: UUID,
        node_id: UUID,
        payload: RoadmapNodeUpdate,
    ) -> tuple[str, RoadmapNode | None]:
        entry = db.nodes.get(node_id)
        if entry is None or entry[0] != user_id or entry[1].roadmap_id != roadmap_id:
            return ("not_found", None)
        current = entry[1]
        if payload.expected_version is not None and payload.expected_version != current.version:
            return ("conflict", current)
        updated = current.model_copy(
            update={
                "title": payload.title or current.title,
                "status": payload.status or current.status,
                "notes": payload.notes if payload.notes is not None else current.notes,
                "version": current.version + 1,
            }
        )
        db.nodes[node_id] = (user_id, updated)
        return ("ok", updated)

    async def fake_delete_node(_s: Any, *, user_id: UUID, roadmap_id: UUID, node_id: UUID) -> bool:
        entry = db.nodes.get(node_id)
        if entry is None or entry[0] != user_id or entry[1].roadmap_id != roadmap_id:
            return False
        del db.nodes[node_id]
        return True

    async def fake_detail(_s: Any, *, user_id: UUID, roadmap_id: UUID) -> RoadmapDetail | None:
        entry = db.roadmaps.get(roadmap_id)
        if entry is None or entry[0] != user_id:
            return None
        nodes = [n for owner, n in db.nodes.values() if owner == user_id]
        return RoadmapDetail(
            **entry[1].model_dump(),
            nodes=nodes,
        )

    async def fake_update_roadmap(
        _s: Any, *, user_id: UUID, roadmap_id: UUID, payload: RoadmapUpdateRequest
    ) -> RoadmapSummary | None:
        entry = db.roadmaps.get(roadmap_id)
        if entry is None or entry[0] != user_id:
            return None
        updated = entry[1].model_copy(
            update={
                "title": payload.title or entry[1].title,
                "status": payload.status or entry[1].status,
            }
        )
        db.roadmaps[roadmap_id] = (user_id, updated)
        return updated

    monkeypatch.setattr("app.api.v1.nodes.create_node_for_user", fake_create_node)
    monkeypatch.setattr("app.api.v1.nodes.update_node_for_user", fake_update_node)
    monkeypatch.setattr("app.api.v1.nodes.delete_node_for_user", fake_delete_node)
    monkeypatch.setattr("app.api.v1.nodes.get_roadmap_detail_for_user", fake_detail)
    monkeypatch.setattr("app.api.v1.roadmaps.get_roadmap_detail_for_user", fake_detail)
    monkeypatch.setattr("app.api.v1.roadmaps.update_roadmap_for_user", fake_update_roadmap)

    app = create_app(Settings(environment="test", supabase_jwt_secret=SecretStr(TEST_SECRET)))
    app.dependency_overrides[get_db_manager] = lambda: db
    client = TestClient(app)

    headers_a = {"Authorization": f"Bearer {_token(user_a)}"}
    headers_b = {"Authorization": f"Bearer {_token(user_b)}"}

    # Create task & subtask
    res = client.post(
        f"/api/v1/roadmaps/{roadmap_id}/nodes",
        headers=headers_a,
        json={"title": "Design schema", "node_type": NodeType.TASK.value},
    )
    assert res.status_code == 201
    node_id = res.json()["id"]
    assert res.json()["version"] == 1

    # Complete task (increments version to 2)
    upd = client.patch(
        f"/api/v1/roadmaps/{roadmap_id}/nodes/{node_id}",
        headers=headers_a,
        json={"status": "completed", "notes": "Done!", "expected_version": 1},
    )
    assert upd.status_code == 200
    assert upd.json()["version"] == 2
    assert upd.json()["notes"] == "Done!"

    # Stale expected_version returns 409 conflict instead of overwriting
    conflict = client.patch(
        f"/api/v1/roadmaps/{roadmap_id}/nodes/{node_id}",
        headers=headers_a,
        json={"title": "Stale edit", "expected_version": 1},
    )
    assert conflict.status_code == 409
    assert conflict.json()["code"] == "version_conflict"

    # Progress reflects completed task
    prog = client.get(f"/api/v1/roadmaps/{roadmap_id}/progress", headers=headers_a)
    assert prog.status_code == 200
    assert prog.json()["progress_pct"] == 100.0

    # User B cannot read detail, update, or delete User A's data
    assert client.get(f"/api/v1/roadmaps/{roadmap_id}/detail", headers=headers_b).status_code == 404
    assert (
        client.patch(
            f"/api/v1/roadmaps/{roadmap_id}/nodes/{node_id}",
            headers=headers_b,
            json={"title": "Hijack"},
        ).status_code
        == 404
    )
    assert (
        client.delete(
            f"/api/v1/roadmaps/{roadmap_id}/nodes/{node_id}", headers=headers_b
        ).status_code
        == 404
    )

    # Rename & archive roadmap
    rn = client.patch(
        f"/api/v1/roadmaps/{roadmap_id}",
        headers=headers_a,
        json={"title": "Renamed Plan", "status": "archived"},
    )
    assert rn.status_code == 200
    assert rn.json()["title"] == "Renamed Plan"
    assert rn.json()["status"] == "archived"

    # Delete owned node
    assert (
        client.delete(
            f"/api/v1/roadmaps/{roadmap_id}/nodes/{node_id}", headers=headers_a
        ).status_code
        == 204
    )
