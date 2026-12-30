from __future__ import annotations

from app.core.errors import AppError
from app.ingestion.pdf_extractor import RawExtractionResult
from app.ingestion.segmenter import normalize_text, segment_text


def extract_text_bytes(data: bytes) -> RawExtractionResult:
    """Decode UTF-8/UTF-8-BOM plain text or Markdown and normalize into segments."""
    try:
        decoded = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            decoded = data.decode("latin-1")
            warning = ["Text file was not valid UTF-8; decoded using Latin-1 fallback."]
        except Exception as exc:
            raise AppError(
                status_code=400,
                code="unreadable_text",
                title="Unreadable Text",
                detail="Unable to decode text file contents.",
            ) from exc
    else:
        warning = []

    return extract_raw_text(decoded, warnings=warning)


def extract_raw_text(raw_text: str, *, warnings: list[str] | None = None) -> RawExtractionResult:
    cleaned = normalize_text(raw_text)
    if not cleaned:
        raise AppError(
            status_code=400,
            code="empty_document",
            title="Empty Input",
            detail="Input text cannot be empty.",
        )
    segments = segment_text(cleaned)
    return RawExtractionResult(
        raw_text=cleaned,
        segments=segments,
        page_count=None,
        used_ocr=False,
        warnings=list(warnings or []),
    )
