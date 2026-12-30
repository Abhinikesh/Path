from __future__ import annotations

import re

from app.ai.schemas.roadmap_output import RoadmapDraftOutput
from app.schemas.generation import CompletenessReport
from app.schemas.source import SourceSegment

_STOPWORDS: frozenset[str] = frozenset(
    {
        "the",
        "and",
        "for",
        "with",
        "that",
        "this",
        "from",
        "into",
        "your",
        "will",
        "have",
        "about",
        "over",
        "then",
        "them",
        "they",
        "each",
        "some",
        "more",
        "also",
        "such",
        "make",
        "plan",
        "step",
        "task",
        "work",
        "need",
        "using",
    }
)
_TOKEN_RE = re.compile(r"[a-zA-Z0-9]{4,}")


def _keywords(text: str) -> set[str]:
    return {tok.lower() for tok in _TOKEN_RE.findall(text) if tok.lower() not in _STOPWORDS}


def audit_roadmap_completeness(
    *,
    segments: list[SourceSegment],
    draft: RoadmapDraftOutput,
) -> CompletenessReport:
    """Deterministically verify source-to-roadmap coverage without fabricating 100%.

    Checks both explicit ``source_refs`` traceability and keyword overlap against every
    source segment, preserving any unmapped segments as reviewable source notes.
    """
    if not segments:
        return CompletenessReport(
            total_segments=0,
            covered_segments=0,
            coverage_pct=0.0,
            unmapped_segment_ids=[],
            preserved_source_notes=[],
            warnings=["No traceable source segments were provided to audit coverage."],
        )

    referenced_ids: set[str] = set()
    node_corpus_parts: list[str] = [draft.title, draft.description or ""]
    for phase in draft.phases:
        node_corpus_parts.append(phase.title)
        if phase.description:
            node_corpus_parts.append(phase.description)
    for node in draft.nodes:
        referenced_ids.update(node.source_refs)
        node_corpus_parts.append(node.title)
        if node.description:
            node_corpus_parts.append(node.description)
        if node.completion_criteria:
            node_corpus_parts.append(node.completion_criteria)

    draft_keywords = _keywords(" ".join(node_corpus_parts))
    explicitly_unmapped = set(draft.unmapped_segment_ids)

    covered_ids: set[str] = set()
    unmapped_ids: list[str] = []
    source_notes: list[str] = []
    warnings: list[str] = []

    for seg in segments:
        seg_keywords = _keywords(seg.text)
        overlap_ratio = (
            len(seg_keywords & draft_keywords) / len(seg_keywords) if seg_keywords else 0.0
        )
        explicitly_linked = (
            seg.segment_id in referenced_ids and seg.segment_id not in explicitly_unmapped
        )

        if explicitly_linked or (
            overlap_ratio >= 0.35 and seg.segment_id not in explicitly_unmapped
        ):
            covered_ids.add(seg.segment_id)
        else:
            unmapped_ids.append(seg.segment_id)
            snippet = " ".join(seg.text.split())[:180]
            location = (
                f"page {seg.page}" if seg.page is not None else (seg.heading or seg.segment_id)
            )
            source_notes.append(f"[{seg.segment_id} · {location}] {snippet}")

    unknown_refs = sorted(referenced_ids - {seg.segment_id for seg in segments})
    if unknown_refs:
        warnings.append(
            f"Some nodes reference unknown source segment IDs: {', '.join(unknown_refs[:5])}."
        )

    if unmapped_ids:
        warnings.append(
            f"{len(unmapped_ids)} of {len(segments)} source segment(s) may not be fully covered "
            "and were preserved in source notes for review."
        )

    coverage_pct = round((len(covered_ids) / len(segments)) * 100.0, 2)
    # Never claim 100% if any assumption/uncertainty or unknown ref exists
    if coverage_pct == 100.0 and (unknown_refs or unmapped_ids):
        coverage_pct = 99.0

    # Flag AI-estimated durations / difficulties transparently
    has_estimates = any(node.estimated_minutes is not None for node in draft.nodes)
    if has_estimates and not any("estimate" in a.lower() for a in draft.assumptions):
        warnings.append(
            "Task duration estimates include AI-suggested values; review before approving."
        )

    return CompletenessReport(
        total_segments=len(segments),
        covered_segments=len(covered_ids),
        coverage_pct=coverage_pct,
        unmapped_segment_ids=unmapped_ids,
        preserved_source_notes=source_notes,
        warnings=warnings,
    )
