from __future__ import annotations

import json
import re
from uuid import NAMESPACE_URL, UUID, uuid5

from pydantic import ValidationError

from app.ai.providers.base import InvalidStructuredOutputError
from app.ai.schemas.roadmap_output import RoadmapDraftOutput
from app.services.dag_service import EdgeRef, validate_dependency_graph

_CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*\n?(.*?)\n?```$", re.DOTALL | re.IGNORECASE)


def _strip_code_fence(raw_text: str) -> str:
    stripped = raw_text.strip()
    match = _CODE_FENCE_RE.match(stripped)
    return match.group(1).strip() if match else stripped


def _temp_id_to_uuid(temp_id: str) -> UUID:
    return uuid5(NAMESPACE_URL, f"roadmap-node:{temp_id}")


def validate_roadmap_response(raw_text: str, *, provider: str) -> RoadmapDraftOutput:
    """Parse and deterministically validate raw AI text against the canonical schema.

    Raises ``InvalidStructuredOutputError`` (recoverable) on malformed JSON, schema
    mismatches, duplicate/dangling temp IDs, or dependency cycles.
    """
    if not raw_text or not raw_text.strip():
        raise InvalidStructuredOutputError(
            "Provider returned an empty response.",
            provider=provider,
        )

    cleaned = _strip_code_fence(raw_text)
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise InvalidStructuredOutputError(
            f"Provider output is not valid JSON ({exc.msg}).",
            provider=provider,
        ) from exc

    if not isinstance(parsed, dict):
        raise InvalidStructuredOutputError(
            "Provider output must be a JSON object.",
            provider=provider,
        )

    try:
        draft = RoadmapDraftOutput.model_validate(parsed)
    except ValidationError as exc:
        errors = exc.errors()
        if errors:
            first = errors[0]
            loc = ".".join(str(part) for part in first["loc"])
            msg = str(first["msg"])
            detail = (
                f"Invalid roadmap schema at '{loc}': {msg}" if loc else f"Invalid schema: {msg}"
            )
        else:
            detail = "Invalid roadmap schema."
        raise InvalidStructuredOutputError(detail, provider=provider) from exc

    _validate_internal_integrity(draft, provider=provider)
    return draft


def _validate_internal_integrity(draft: RoadmapDraftOutput, *, provider: str) -> None:
    phase_ids: set[str] = set()
    for phase in draft.phases:
        if phase.temp_id in phase_ids:
            raise InvalidStructuredOutputError(
                f"Duplicate phase temp_id '{phase.temp_id}'.",
                provider=provider,
            )
        phase_ids.add(phase.temp_id)

    node_ids: set[str] = set()
    for node in draft.nodes:
        if node.temp_id in node_ids:
            raise InvalidStructuredOutputError(
                f"Duplicate node temp_id '{node.temp_id}'.",
                provider=provider,
            )
        node_ids.add(node.temp_id)

    for node in draft.nodes:
        if node.phase_temp_id is not None and node.phase_temp_id not in phase_ids:
            raise InvalidStructuredOutputError(
                f"Node '{node.temp_id}' references unknown phase '{node.phase_temp_id}'.",
                provider=provider,
            )
        if node.parent_temp_id is not None:
            if node.parent_temp_id == node.temp_id:
                raise InvalidStructuredOutputError(
                    f"Node '{node.temp_id}' cannot be its own parent.",
                    provider=provider,
                )
            if node.parent_temp_id not in node_ids:
                raise InvalidStructuredOutputError(
                    f"Node '{node.temp_id}' references unknown parent '{node.parent_temp_id}'.",
                    provider=provider,
                )

    node_uuid_map = {tid: _temp_id_to_uuid(tid) for tid in node_ids}
    edge_refs: list[EdgeRef] = []
    for edge in draft.edges:
        if edge.source_temp_id not in node_uuid_map:
            raise InvalidStructuredOutputError(
                f"Edge references unknown source node '{edge.source_temp_id}'.",
                provider=provider,
            )
        if edge.target_temp_id not in node_uuid_map:
            raise InvalidStructuredOutputError(
                f"Edge references unknown target node '{edge.target_temp_id}'.",
                provider=provider,
            )
        edge_refs.append(
            EdgeRef(
                source_id=node_uuid_map[edge.source_temp_id],
                target_id=node_uuid_map[edge.target_temp_id],
                edge_type=edge.edge_type,
            )
        )

    dag_result = validate_dependency_graph(set(node_uuid_map.values()), edge_refs)
    if not dag_result.is_valid:
        raise InvalidStructuredOutputError(
            dag_result.errors[0],
            provider=provider,
        )
