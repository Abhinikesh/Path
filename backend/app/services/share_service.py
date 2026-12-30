from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta

from app.schemas.roadmap import RoadmapDetail
from app.schemas.share import PublicNodeView, PublicPhaseView, PublicRoadmapView


def generate_share_token() -> tuple[str, str]:
    """Generate a CSPRNG opaque token and its SHA-256 hex digest.

    Only ``token_hash`` is ever persisted in PostgreSQL; the raw token is shown once.
    """
    raw_token = secrets.token_urlsafe(32)
    return raw_token, hash_share_token(raw_token)


def hash_share_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()


def verify_token_hash(raw_token: str, stored_hash: str) -> bool:
    computed = hash_share_token(raw_token)
    return hmac.compare_digest(computed, stored_hash)


def compute_expiry(expires_in_days: int | None) -> datetime | None:
    if expires_in_days is None:
        return None
    return datetime.now(UTC) + timedelta(days=expires_in_days)


def build_public_roadmap_view(detail: RoadmapDetail) -> PublicRoadmapView:
    """Strictly project an internal ``RoadmapDetail`` into a safe public read-only view.

    Excludes: owner email, owner ID, internal roadmap UUID, private notes, source documents,
    source_refs, edit-protection history, and AI provider metadata.
    """
    # Map internal UUIDs to opaque positional IDs so internal DB IDs aren't leaked
    phase_map = {p.id: f"phase-{idx + 1}" for idx, p in enumerate(detail.phases)}
    node_map = {n.id: f"task-{idx + 1}" for idx, n in enumerate(detail.nodes)}

    phases = [
        PublicPhaseView(
            id=phase_map[p.id],
            title=p.title,
            description=p.description,
            sort_order=p.sort_order,
        )
        for p in sorted(detail.phases, key=lambda x: x.sort_order)
    ]

    nodes = [
        PublicNodeView(
            id=node_map[n.id],
            phase_id=phase_map.get(n.phase_id) if n.phase_id else None,
            parent_id=node_map.get(n.parent_node_id) if n.parent_node_id else None,
            node_type=n.node_type,
            title=n.title,
            description=n.description,
            status=n.status,
            difficulty=n.difficulty,
            estimated_minutes=n.estimated_minutes,
            day_offset=n.day_offset,
            time_of_day=n.time_of_day,
            recurrence_rule=n.recurrence_rule,
            sort_order=n.sort_order,
        )
        for n in sorted(detail.nodes, key=lambda x: x.sort_order)
        if n.node_type.value != "note"
    ]

    return PublicRoadmapView(
        title=detail.title,
        description=detail.description,
        category=detail.category,
        planning_mode=detail.planning_mode,
        progress=detail.progress,
        phases=phases,
        nodes=nodes,
        updated_at=detail.updated_at,
    )
