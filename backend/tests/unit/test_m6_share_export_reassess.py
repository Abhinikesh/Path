from __future__ import annotations

import json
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
from app.api.v1.reassessment import get_reassessment_service
from app.api.v1.shares import public_share_limiter
from app.core.config import Settings
from app.core.rate_limit import SlidingWindowRateLimiter
from app.main import create_app
from app.schemas.common import EdgeType, NodeStatus, NodeType, PlanningMode, RoadmapCategory
from app.schemas.node import RoadmapEdge, RoadmapNode
from app.schemas.reassessment import (
    ApplyReassessmentResponse,
    ProposedChangeItem,
    ReassessmentProposalDetail,
    RevisionRestoreResponse,
    RevisionSummaryResponse,
)
from app.schemas.roadmap import RoadmapDetail, RoadmapPhase, RoadmapProgress
from app.schemas.share import ShareLinkResponse
from app.services.export_service import (
    export_roadmap_csv,
    export_roadmap_json,
    export_roadmap_markdown,
    export_roadmap_pdf,
)
from app.services.reassessment_service import _RawProposedChange, protect_and_enrich_changes
from app.services.share_service import (
    build_public_roadmap_view,
    generate_share_token,
    hash_share_token,
    verify_token_hash,
)

TEST_SECRET = "m6-test-secret-with-at-least-thirty-two-bytes!"


def _token(user_id: UUID) -> str:
    return jwt.encode(
        {
            "sub": str(user_id),
            "email": "owner@example.com",
            "role": "authenticated",
            "aud": "authenticated",
            "exp": datetime.now(UTC) + timedelta(minutes=15),
        },
        TEST_SECRET,
        algorithm="HS256",
    )


def _sample_detail() -> RoadmapDetail:
    now = datetime.now(UTC)
    rid = uuid4()
    pid = uuid4()
    n1, n2 = uuid4(), uuid4()
    return RoadmapDetail(
        id=rid,
        title="Launch SaaS MVP",
        description="Structured release roadmap.",
        category=RoadmapCategory.SOFTWARE_PROJECT,
        planning_mode=PlanningMode.DEPENDENCY_DAG,
        progress=RoadmapProgress(total_nodes=2, completed_nodes=1, progress_pct=50.0),
        created_at=now,
        updated_at=now,
        phases=[RoadmapPhase(id=pid, roadmap_id=rid, title="Core Build", sort_order=0)],
        nodes=[
            RoadmapNode(
                id=n1,
                roadmap_id=rid,
                phase_id=pid,
                node_type=NodeType.MILESTONE,
                title="Design auth schema",
                description="JWT and RLS policies",
                status=NodeStatus.COMPLETED,
                notes="PRIVATE SECRET NOTE",
                is_user_edited=True,
                edited_fields=["title", "notes"],
                estimated_minutes=60,
                source_refs=["seg-1"],
                created_at=now,
                updated_at=now,
            ),
            RoadmapNode(
                id=n2,
                roadmap_id=rid,
                phase_id=pid,
                node_type=NodeType.TASK,
                title='=HYPERLINK("http://evil")',
                description="Build dashboard view",
                status=NodeStatus.TODO,
                estimated_minutes=120,
                created_at=now,
                updated_at=now,
            ),
        ],
        edges=[
            RoadmapEdge(
                id=uuid4(),
                roadmap_id=rid,
                source_node_id=n1,
                target_node_id=n2,
                edge_type=EdgeType.PREREQUISITE,
                created_at=now,
            )
        ],
    )


def test_share_token_hashing_and_public_view_sanitization() -> None:
    raw, digest = generate_share_token()
    assert raw != digest
    assert len(digest) == 64
    assert verify_token_hash(raw, digest) is True
    assert verify_token_hash("wrong-token", digest) is False

    detail = _sample_detail()
    public_view = build_public_roadmap_view(detail)
    serialized = json.dumps(public_view.model_dump(mode="json"))

    assert "PRIVATE SECRET NOTE" not in serialized
    assert "seg-1" not in serialized
    assert str(detail.id) not in serialized
    assert str(detail.nodes[0].id) not in serialized
    assert public_view.title == detail.title
    assert len(public_view.nodes) == 2


def test_exports_pdf_json_csv_and_markdown() -> None:
    detail = _sample_detail()

    pdf_bytes = export_roadmap_pdf(detail)
    assert pdf_bytes.startswith(b"%PDF-")
    assert len(pdf_bytes) > 500

    js = export_roadmap_json(detail)
    parsed = json.loads(js)
    assert parsed["title"] == "Launch SaaS MVP"
    assert len(parsed["nodes"]) == 2

    csv_text = export_roadmap_csv(detail)
    assert "Task ID,Title,Description,Milestone" in csv_text
    # Formula injection neutralized with leading single quote
    assert "'=HYPERLINK" in csv_text

    md = export_roadmap_markdown(detail)
    assert "# Launch SaaS MVP" in md
    assert "- [x] **Design auth schema**" in md
    assert "Prerequisites: Design auth schema" in md


def test_rate_limiter_enforces_limit() -> None:
    limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
    assert limiter.check("ip1")[0] is True
    assert limiter.check("ip1")[0] is True
    allowed, retry = limiter.check("ip1")
    assert allowed is False
    assert retry >= 1


def test_reassessment_preserves_completed_tasks_notes_and_user_edits() -> None:
    detail = _sample_detail()
    completed_node = detail.nodes[0]
    raw_changes = [
        _RawProposedChange(
            change_type="update_task",
            entity_id=str(completed_node.id),
            proposed_value={
                "title": "AI overwritten title",
                "notes": "AI wiped note",
                "status": "todo",
                "estimated_minutes": 90,
            },
            reason="Adjusting scope",
        ),
        _RawProposedChange(
            change_type="remove_task",
            entity_id=str(completed_node.id),
            reason="No longer needed",
        ),
        _RawProposedChange(
            change_type="add_task",
            entity_title="Add billing",
            proposed_value={"title": "Add billing"},
            reason="New requirement",
        ),
    ]

    enriched, warnings = protect_and_enrich_changes(detail, raw_changes)

    upd = enriched[0]
    assert "title" in upd.skipped_protected_fields
    assert "notes" in upd.skipped_protected_fields
    assert "status" in upd.skipped_protected_fields
    assert "title" not in upd.proposed_value
    assert "notes" not in upd.proposed_value
    assert "status" not in upd.proposed_value
    assert upd.proposed_value["estimated_minutes"] == 90
    assert upd.conflict_warning is not None

    rem = enriched[1]
    assert rem.destructive is True
    assert rem.conflict_warning is not None
    assert len(warnings) >= 1

    add = enriched[2]
    assert add.decision == "pending"
    assert add.destructive is False


class FakeM6Db:
    def __init__(self) -> None:
        self.shares: dict[str, tuple[UUID, UUID, datetime | None, datetime | None]] = {}
        self.details: dict[UUID, tuple[UUID, RoadmapDetail]] = {}

    @asynccontextmanager
    async def session(self) -> AsyncIterator[Any]:
        yield MagicMock()

    @asynccontextmanager
    async def user_session(
        self, _user_id: UUID, _role: str = "authenticated"
    ) -> AsyncIterator[Any]:
        yield MagicMock()

    async def dispose(self) -> None:
        return None


def test_m6_share_export_reassess_and_revision_endpoints(monkeypatch: pytest.MonkeyPatch) -> None:
    public_share_limiter.reset()
    owner = uuid4()
    other = uuid4()
    detail = _sample_detail()
    now = datetime.now(UTC)
    db = FakeM6Db()
    db.details[detail.id] = (owner, detail)

    async def fake_get_detail(_s: Any, *, user_id: UUID, roadmap_id: UUID) -> RoadmapDetail | None:
        entry = db.details.get(roadmap_id)
        if entry is None or entry[0] != user_id:
            return None
        return entry[1]

    async def fake_create_share(
        _s: Any,
        *,
        user_id: UUID,
        roadmap_id: UUID,
        token_hash: str,
        expires_at: datetime | None,
    ) -> ShareLinkResponse | None:
        if user_id != owner or roadmap_id != detail.id:
            return None
        sid = uuid4()
        db.shares[token_hash] = (sid, roadmap_id, expires_at, None)
        return ShareLinkResponse(
            id=sid,
            roadmap_id=roadmap_id,
            permission="read",
            expires_at=expires_at,
            created_at=now,
        )

    async def fake_resolve(_s: Any, *, token_hash: str) -> tuple[UUID, UUID] | None:
        entry = db.shares.get(token_hash)
        if entry is None:
            return None
        _, rid, exp, revoked = entry
        if revoked is not None:
            return None
        if exp is not None and exp <= datetime.now(UTC):
            return None
        return rid, owner

    async def fake_revoke(
        _s: Any, *, user_id: UUID, roadmap_id: UUID, share_id: UUID
    ) -> ShareLinkResponse | None:
        if user_id != owner:
            return None
        for h, (sid, rid, exp, _rev) in list(db.shares.items()):
            if sid == share_id and rid == roadmap_id:
                db.shares[h] = (sid, rid, exp, now)
                return ShareLinkResponse(
                    id=sid, roadmap_id=rid, expires_at=exp, revoked_at=now, created_at=now
                )
        return None

    class FakeReassessService:
        async def generate_proposal(self, **_kwargs: Any) -> tuple[Any, ...]:
            chg = ProposedChangeItem(
                change_id="chg-1",
                change_type="add_task",
                entity_title="Write docs",
                proposed_value={"title": "Write docs"},
                reason="Added per instructions",
            )
            return ("Add docs task", [chg], [], "gemini", "gemini-2.5-flash", False)

    pid = uuid4()
    proposal = ReassessmentProposalDetail(
        id=pid,
        roadmap_id=detail.id,
        base_version=1,
        status="pending",
        summary="Add docs task",
        instructions="Add documentation",
        provider="gemini",
        model="gemini-2.5-flash",
        changes=[
            ProposedChangeItem(
                change_id="chg-1",
                change_type="remove_task",
                entity_id=str(detail.nodes[1].id),
                reason="Obsolete",
                destructive=True,
                decision="accepted",
            )
        ],
        created_at=now,
        updated_at=now,
    )

    async def fake_create_prop(*_a: Any, **_kw: Any) -> ReassessmentProposalDetail:
        return proposal

    async def fake_apply(
        *_a: Any, confirm_destructive: bool = False, **_kw: Any
    ) -> tuple[str, ApplyReassessmentResponse | None]:
        if not confirm_destructive:
            return ("needs_destructive_confirm", None)
        return (
            "ok",
            ApplyReassessmentResponse(
                proposal_id=pid,
                roadmap_id=detail.id,
                applied_count=1,
                skipped_count=0,
                revision_number=2,
                applied_at=now,
            ),
        )

    async def fake_list_rev(*_a: Any, **_kw: Any) -> list[RevisionSummaryResponse]:
        return [
            RevisionSummaryResponse(
                id=uuid4(),
                roadmap_id=detail.id,
                revision_number=1,
                reason="approve",
                created_at=now,
            )
        ]

    async def fake_restore(*_a: Any, **_kw: Any) -> RevisionRestoreResponse:
        return RevisionRestoreResponse(
            roadmap_id=detail.id,
            restored_from_revision=1,
            new_revision_number=3,
            restored_at=now,
        )

    monkeypatch.setattr("app.api.v1.shares.create_share_for_user", fake_create_share)
    monkeypatch.setattr("app.api.v1.shares.resolve_active_share_roadmap_id", fake_resolve)
    monkeypatch.setattr("app.api.v1.shares.revoke_share_for_user", fake_revoke)
    monkeypatch.setattr("app.api.v1.shares.get_roadmap_detail_for_user", fake_get_detail)
    monkeypatch.setattr("app.api.v1.exports.get_roadmap_detail_for_user", fake_get_detail)
    monkeypatch.setattr("app.api.v1.reassessment.get_roadmap_detail_for_user", fake_get_detail)
    monkeypatch.setattr("app.api.v1.reassessment.create_proposal_for_user", fake_create_prop)
    monkeypatch.setattr(
        "app.api.v1.reassessment.apply_accepted_changes_transactionally", fake_apply
    )
    monkeypatch.setattr("app.api.v1.revisions.list_revisions_for_user", fake_list_rev)
    monkeypatch.setattr("app.api.v1.revisions.restore_revision_for_user", fake_restore)

    app = create_app(Settings(environment="test", supabase_jwt_secret=SecretStr(TEST_SECRET)))
    app.dependency_overrides[get_db_manager] = lambda: db
    app.dependency_overrides[get_reassessment_service] = lambda: FakeReassessService()
    client = TestClient(app)

    headers_owner = {"Authorization": f"Bearer {_token(owner)}"}
    headers_other = {"Authorization": f"Bearer {_token(other)}"}

    # Share create, public read (no account), revoke
    created = client.post(
        f"/api/v1/roadmaps/{detail.id}/shares",
        headers=headers_owner,
        json={"expires_in_days": 7},
    )
    assert created.status_code == 200
    raw_token = created.json()["share_token"]
    share_id = created.json()["id"]
    assert hash_share_token(raw_token) in db.shares

    pub = client.get(f"/api/v1/public/shares/{raw_token}")
    assert pub.status_code == 200
    assert "PRIVATE SECRET NOTE" not in pub.text

    # Revoke blocks public access immediately
    assert (
        client.post(
            f"/api/v1/roadmaps/{detail.id}/shares/{share_id}/revoke",
            headers=headers_owner,
        ).status_code
        == 200
    )
    assert client.get(f"/api/v1/public/shares/{raw_token}").status_code == 404

    # Export formats (owner allowed, other denied)
    assert (
        client.get(f"/api/v1/roadmaps/{detail.id}/export/pdf", headers=headers_owner).status_code
        == 200
    )
    assert (
        client.get(f"/api/v1/roadmaps/{detail.id}/export/json", headers=headers_owner).status_code
        == 200
    )
    assert (
        client.get(f"/api/v1/roadmaps/{detail.id}/export/csv", headers=headers_owner).status_code
        == 200
    )
    assert (
        client.get(
            f"/api/v1/roadmaps/{detail.id}/export/markdown", headers=headers_owner
        ).status_code
        == 200
    )
    assert (
        client.get(f"/api/v1/roadmaps/{detail.id}/export/json", headers=headers_other).status_code
        == 404
    )

    # Reassessment requires confirmation before destructive remove
    r_start = client.post(
        f"/api/v1/roadmaps/{detail.id}/reassess",
        headers=headers_owner,
        json={"instructions": "Trim obsolete tasks"},
    )
    assert r_start.status_code == 200
    assert (
        client.post(
            f"/api/v1/roadmaps/{detail.id}/reassess/{pid}/apply",
            headers=headers_owner,
            json={"confirm_destructive": False},
        ).status_code
        == 400
    )
    assert (
        client.post(
            f"/api/v1/roadmaps/{detail.id}/reassess/{pid}/apply",
            headers=headers_owner,
            json={"confirm_destructive": True},
        ).status_code
        == 200
    )

    # Revisions list & restore
    revs = client.get(f"/api/v1/roadmaps/{detail.id}/revisions", headers=headers_owner)
    assert revs.status_code == 200
    assert len(revs.json()) == 1
    rest = client.post(f"/api/v1/roadmaps/{detail.id}/revisions/1/restore", headers=headers_owner)
    assert rest.status_code == 200
    assert rest.json()["new_revision_number"] == 3
