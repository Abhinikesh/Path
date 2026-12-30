from __future__ import annotations

import json
from pathlib import Path

from app.main import create_app
from app.schemas.roadmap import RoadmapDetail


def export_contracts() -> None:
    """Export OpenAPI 3.1 spec and portable Roadmap JSON Schema into /contracts."""
    repo_root = Path(__file__).resolve().parents[2]
    contracts_dir = repo_root / "contracts"
    contracts_dir.mkdir(parents=True, exist_ok=True)

    app = create_app()
    openapi_spec = app.openapi()
    openapi_path = contracts_dir / "openapi.json"
    openapi_path.write_text(
        json.dumps(openapi_spec, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )

    roadmap_schema = {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "$id": "https://contracts.roadmap-platform.local/roadmap_schema.v1.json",
        "title": "PortableRoadmapV1",
        "description": (
            "Portable versioned roadmap contract shared across FastAPI, React web, "
            "and future Kotlin/Jetpack Compose Android clients."
        ),
        **RoadmapDetail.model_json_schema(),
    }
    schema_path = contracts_dir / "roadmap_schema.v1.json"
    schema_path.write_text(
        json.dumps(roadmap_schema, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    export_contracts()
