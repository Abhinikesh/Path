from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import AsyncMock, MagicMock
from uuid import UUID, uuid4

import jwt
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.api.v1.profile import get_db_manager
from app.core.config import Settings
from app.core.errors import AppError
from app.core.security import decode_supabase_jwt
from app.db.session import DatabaseManager, normalize_async_database_url
from app.main import create_app
from app.schemas.common import PlanningMode, RoadmapCategory, RoadmapStatus
from app.schemas.profile import ProfileResponse
from app.schemas.roadmap import RoadmapProgress, RoadmapSummary

TEST_SECRET = "m3-test-secret-with-at-least-thirty-two-bytes!"
TEST_ISSUER = "https://example-project.supabase.co/auth/v1"


def _make_token(
    *,
    user_id: UUID | None = None,
    email: str = "user@example.com",
    issuer: str = TEST_ISSUER,
    expired: bool = False,
    secret: str = TEST_SECRET,
) -> str:
    now = datetime.now(UTC)
    exp = now - timedelta(minutes=5) if expired else now + timedelta(minutes=15)
    return jwt.encode(
        {
            "sub": str(user_id or uuid4()),
            "email": email,
            "role": "authenticated",
            "aud": "authenticated",
            "iss": issuer,
            "exp": exp,
            "user_metadata": {
                "full_name": "Alex Rivera",
                "avatar_url": "https://example.com/avatar.png",
            },
        },
        secret,
        algorithm="HS256",
    )


def _auth_settings() -> Settings:
    return Settings(
        environment="test",
        supabase_url="https://example-project.supabase.co",
        supabase_jwt_secret=SecretStr(TEST_SECRET),
    )


def test_normalize_async_database_url() -> None:
    assert normalize_async_database_url("postgres://u:p@h:5432/db").startswith(
        "postgresql+asyncpg://"
    )
    assert normalize_async_database_url("postgresql://u:p@h:5432/db").startswith(
        "postgresql+asyncpg://"
    )
    assert normalize_async_database_url("postgresql+asyncpg://u:p@h:5432/db").startswith(
        "postgresql+asyncpg://"
    )


def test_jwt_validates_issuer_and_extracts_oauth_metadata() -> None:
    settings = _auth_settings()
    uid = uuid4()
    token = _make_token(user_id=uid, email="alex@example.com")

    user = decode_supabase_jwt(token, settings)

    assert user.user_id == uid
    assert user.email == "alex@example.com"
    assert user.display_name == "Alex Rivera"
    assert user.avatar_url == "https://example.com/avatar.png"


def test_jwt_rejects_wrong_issuer() -> None:
    settings = _auth_settings()
    bad_token = _make_token(issuer="https://attacker.example.com/auth/v1")

    with pytest.raises(AppError) as exc_info:
        decode_supabase_jwt(bad_token, settings)
    assert exc_info.value.status_code == 401
    assert exc_info.value.code == "invalid_token"


def test_protected_endpoints_reject_missing_and_invalid_tokens() -> None:
    app = create_app(_auth_settings())
    client = TestClient(app)

    assert client.get("/api/v1/profile/me").status_code == 401
    assert client.get("/api/v1/roadmaps").status_code == 401

    bad = client.get(
        "/api/v1/profile/me",
        headers={"Authorization": "Bearer not.a.valid.jwt"},
    )
    assert bad.status_code == 401
    assert bad.json()["code"] == "invalid_token"


def test_protected_endpoint_fails_closed_when_db_unconfigured() -> None:
    app = create_app(_auth_settings())
    client = TestClient(app)
    token = _make_token()

    res = client.get("/api/v1/profile/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 503
    assert res.json()["code"] == "database_not_configured"


class FakeDatabaseManager:
    """In-memory mock verifying transactional scoping and ownership isolation."""

    def __init__(self) -> None:
        self.last_user_id: UUID | None = None
        self.last_role: str | None = None
        self.roadmaps: dict[UUID, tuple[UUID, RoadmapSummary]] = {}
        self.profiles: dict[UUID, ProfileResponse] = {}

    @asynccontextmanager
    async def user_session(
        self,
        user_id: UUID,
        role: str = "authenticated",
    ) -> AsyncIterator[Any]:
        self.last_user_id = user_id
        self.last_role = role
        yield MagicMock()

    async def dispose(self) -> None:
        return None


def test_user_ownership_isolation_on_roadmaps_api(monkeypatch: pytest.MonkeyPatch) -> None:
    user_a = uuid4()
    user_b = uuid4()
    now = datetime.now(UTC)
    fake_db = FakeDatabaseManager()

    owned_roadmap_id = uuid4()
    fake_db.roadmaps[owned_roadmap_id] = (
        user_a,
        RoadmapSummary(
            id=owned_roadmap_id,
            title="User A Private Plan",
            category=RoadmapCategory.LEARNING,
            planning_mode=PlanningMode.HYBRID,
            status=RoadmapStatus.DRAFT,
            progress=RoadmapProgress(total_nodes=0, completed_nodes=0, progress_pct=0.0),
            created_at=now,
            updated_at=now,
        ),
    )

    async def fake_get_roadmap(
        _session: Any,
        *,
        user_id: UUID,
        roadmap_id: UUID,
    ) -> RoadmapSummary | None:
        entry = fake_db.roadmaps.get(roadmap_id)
        if entry is None or entry[0] != user_id:
            return None
        return entry[1]

    async def fake_list_roadmaps(
        _session: Any,
        *,
        user_id: UUID,
        limit: int = 50,
    ) -> list[RoadmapSummary]:
        return [summary for owner, summary in fake_db.roadmaps.values() if owner == user_id][:limit]

    async def fake_get_or_create(
        _session: Any,
        *,
        user_id: UUID,
        email: str | None = None,
        display_name: str | None = None,
        avatar_url: str | None = None,
    ) -> ProfileResponse:
        if user_id not in fake_db.profiles:
            fake_db.profiles[user_id] = ProfileResponse(
                id=user_id,
                email=email,
                display_name=display_name,
                avatar_url=avatar_url,
                created_at=now,
                updated_at=now,
            )
        return fake_db.profiles[user_id]

    monkeypatch.setattr("app.api.v1.roadmaps.get_roadmap_for_user", fake_get_roadmap)
    monkeypatch.setattr("app.api.v1.roadmaps.list_roadmaps_for_user", fake_list_roadmaps)
    monkeypatch.setattr("app.api.v1.profile.get_or_create_profile", fake_get_or_create)

    app = create_app(_auth_settings())
    app.dependency_overrides[get_db_manager] = lambda: fake_db
    client = TestClient(app)

    token_a = _make_token(user_id=user_a, email="a@example.com")
    token_b = _make_token(user_id=user_b, email="b@example.com")

    # User A sees own profile (idempotent) and own roadmap
    prof_res = client.get("/api/v1/profile/me", headers={"Authorization": f"Bearer {token_a}"})
    assert prof_res.status_code == 200
    assert prof_res.json()["id"] == str(user_a)
    assert fake_db.last_user_id == user_a

    list_a = client.get("/api/v1/roadmaps", headers={"Authorization": f"Bearer {token_a}"})
    assert list_a.status_code == 200
    assert len(list_a.json()) == 1

    # User B cannot read User A's roadmap (404, no existence leak)
    list_b = client.get("/api/v1/roadmaps", headers={"Authorization": f"Bearer {token_b}"})
    assert list_b.status_code == 200
    assert list_b.json() == []

    denied = client.get(
        f"/api/v1/roadmaps/{owned_roadmap_id}",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert denied.status_code == 404
    assert denied.json()["code"] == "roadmap_not_found"


async def test_database_manager_transaction_rollback_on_error() -> None:
    db = DatabaseManager(
        Settings(
            environment="test",
            database_url=SecretStr("postgresql://user:pass@localhost:5432/testdb"),
        )
    )
    fake_session = AsyncMock()
    fake_session.__aenter__.return_value = fake_session
    fake_session.__aexit__.return_value = None
    db._session_factory = MagicMock(return_value=fake_session)  # type: ignore[assignment]

    with pytest.raises(RuntimeError, match="boom"):
        async with db.session():
            raise RuntimeError("boom")

    fake_session.rollback.assert_awaited_once()
    fake_session.commit.assert_not_awaited()
