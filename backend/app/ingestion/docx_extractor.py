from __future__ import annotations

import io

from app.core.errors import AppError
from app.ingestion.pdf_extractor import RawExtractionResult
from app.ingestion.segmenter import normalize_text, segment_text
from app.schemas.source import SourceSegment


def extract_docx_bytes(data: bytes) -> RawExtractionResult:
    """Extract headings, paragraphs, and table rows from DOCX with section provenance."""
    from docx import Document

    try:
        doc = Document(io.BytesIO(data))
    except Exception as exc:
        raise AppError(
            status_code=400,
            code="corrupted_docx",
            title="Corrupted DOCX",
            detail="The uploaded DOCX file is corrupted or unreadable.",
        ) from exc

    blocks: list[str] = []
    current_heading: str | None = None
    all_segments: list[SourceSegment] = []
    next_seg_index = 1

    for para in doc.paragraphs:
        text = normalize_text(para.text)
        if not text:
            continue
        style_name = (para.style.name if para.style is not None else "") or ""
        if style_name.lower().startswith("heading"):
            current_heading = text[:200]
            blocks.append(f"## {text}")
            continue
        blocks.append(text)
        segs = segment_text(
            text,
            initial_heading=current_heading,
            start_index=next_seg_index,
        )
        all_segments.extend(segs)
        next_seg_index += len(segs)

    for table in doc.tables:
        table_lines: list[str] = []
        for row in table.rows:
            cells = [normalize_text(cell.text).replace("\n", " ") for cell in row.cells]
            if any(cells):
                table_lines.append(" | ".join(cells))
        if table_lines:
            table_block = "\n".join(table_lines)
            blocks.append(table_block)
            segs = segment_text(
                table_block,
                initial_heading=current_heading or "Table",
                start_index=next_seg_index,
            )
            all_segments.extend(segs)
            next_seg_index += len(segs)

    combined = normalize_text("\n\n".join(blocks))
    if not combined:
        raise AppError(
            status_code=422,
            code="empty_document",
            title="Empty Document",
            detail="The uploaded DOCX document contains no readable text.",
        )

    return RawExtractionResult(
        raw_text=combined,
        segments=all_segments,
        page_count=None,
        used_ocr=False,
        warnings=[],
    )
