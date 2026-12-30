from __future__ import annotations

from fastapi import APIRouter

from app.api.v1 import (
    exports,
    generation,
    health,
    ingestion,
    meta,
    nodes,
    profile,
    reassessment,
    revisions,
    roadmaps,
    shares,
)

api_v1_router = APIRouter()
api_v1_router.include_router(health.router)
api_v1_router.include_router(meta.router)
api_v1_router.include_router(profile.router)
api_v1_router.include_router(roadmaps.router)
api_v1_router.include_router(nodes.router)
api_v1_router.include_router(ingestion.router)
api_v1_router.include_router(generation.router)
api_v1_router.include_router(shares.router)
api_v1_router.include_router(exports.router)
api_v1_router.include_router(reassessment.router)
api_v1_router.include_router(revisions.router)
