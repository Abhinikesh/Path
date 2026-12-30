from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def test_health_endpoint_returns_capabilities() -> None:
    app = create_app(Settings(environment="test", app_name="TestBrand"))
    client = TestClient(app)

    response = client.get("/api/v1/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "TestBrand"
    assert body["api_version"] == "v1"
    assert body["capabilities"] == {
        "auth_configured": False,
        "database_configured": False,
        "sql_database_configured": False,
        "ai_configured": False,
        "ai_primary_configured": False,
        "ai_fallback_configured": False,
    }
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["X-Request-ID"]


def test_capabilities_endpoint_exposes_universal_enums() -> None:
    app = create_app(Settings(environment="test"))
    client = TestClient(app)

    response = client.get("/api/v1/meta/capabilities")

    assert response.status_code == 200
    body = response.json()
    assert set(body["categories"]) == {
        "daily_routine",
        "learning",
        "academic",
        "software_project",
        "business_plan",
        "fitness_wellness",
        "travel",
        "general",
    }
    assert set(body["planning_modes"]) == {
        "chronological",
        "dependency_dag",
        "milestone_phased",
        "recurring_cadence",
        "hybrid",
    }
