from __future__ import annotations

import re

from app.schemas.source import SourceSegment

_HEADING_RE = re.compile(
    r"^(?:#{1,6}\s+(.+)|((?:Unit|Chapter|Module|Phase|Day|Week|Section|Part)\s+\w+[:.\-\s]*.*))$",
    re.IGNORECASE,
)

DEFAULT_SEGMENT_MAX_CHARS = 1600
DEFAULT_CHUNK_MAX_CHARS = 12_000


def normalize_text(raw: str) -> str:
    """Normalize line endings and excessive whitespace without losing structure."""
    text = raw.replace("\r\n", "\n").replace("\r", "\n").replace("\ufeff", "")
    lines = [line.rstrip() for line in text.split("\n")]
    normalized = "\n".join(lines)
    normalized = re.sub(r"\n{3,}", "\n\n", normalized)
    return normalized.strip()


def segment_text(
    raw_text: str,
    *,
    page: int | None = None,
    initial_heading: str | None = None,
    start_index: int = 1,
    max_chars: int = DEFAULT_SEGMENT_MAX_CHARS,
) -> list[SourceSegment]:
    """Deterministically segment text into traceable ``SourceSegment`` records."""
    cleaned = normalize_text(raw_text)
    if not cleaned:
        return []

    paragraphs = [p.strip() for p in re.split(r"\n{2,}", cleaned) if p.strip()]
    segments: list[SourceSegment] = []
    current_heading = initial_heading
    buffer: list[str] = []
    buffer_len = 0
    seq = start_index

    def flush() -> None:
        nonlocal buffer, buffer_len, seq
        if not buffer:
            return
        body = "\n\n".join(buffer).strip()
        if body:
            segments.append(
                SourceSegment(
                    segment_id=f"seg-{seq}",
                    page=page,
                    heading=current_heading[:200] if current_heading else None,
                    text=body,
                )
            )
            seq += 1
        buffer = []
        buffer_len = 0

    for para in paragraphs:
        first_line = para.split("\n", 1)[0].strip()
        heading_match = _HEADING_RE.match(first_line)
        if heading_match and len(first_line) <= 120:
            flush()
            current_heading = (
                heading_match.group(1) or heading_match.group(2) or first_line
            ).strip()

        if len(para) > max_chars:
            flush()
            for offset in range(0, len(para), max_chars):
                chunk = para[offset : offset + max_chars].strip()
                if chunk:
                    segments.append(
                        SourceSegment(
                            segment_id=f"seg-{seq}",
                            page=page,
                            heading=current_heading[:200] if current_heading else None,
                            text=chunk,
                        )
                    )
                    seq += 1
            continue

        if buffer_len + len(para) + 2 > max_chars:
            flush()
        buffer.append(para)
        buffer_len += len(para) + 2

    flush()
    return segments


def chunk_segments_for_context(
    segments: list[SourceSegment],
    *,
    max_chunk_chars: int = DEFAULT_CHUNK_MAX_CHARS,
) -> list[list[SourceSegment]]:
    """Group segments into bounded context windows so long docs never overflow LLM limits."""
    chunks: list[list[SourceSegment]] = []
    current: list[SourceSegment] = []
    current_len = 0

    for seg in segments:
        formatted_len = len(seg.text) + len(seg.segment_id) + 32
        if current and current_len + formatted_len > max_chunk_chars:
            chunks.append(current)
            current = []
            current_len = 0
        current.append(seg)
        current_len += formatted_len

    if current:
        chunks.append(current)
    return chunks


def format_segments_for_prompt(segments: list[SourceSegment]) -> str:
    """Format segments with explicit IDs and page/heading provenance for AI traceability."""
    parts: list[str] = []
    for seg in segments:
        meta = [seg.segment_id]
        if seg.page is not None:
            meta.append(f"page {seg.page}")
        if seg.heading:
            meta.append(f"heading: {seg.heading}")
        header = " | ".join(meta)
        parts.append(f"[{header}]\n{seg.text}")
    return "\n\n".join(parts)
