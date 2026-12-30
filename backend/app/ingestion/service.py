from __future__ import annotations

import hashlib
from dataclasses import dataclass, field

from app.core.config import Settings
from app.ingestion.docx_extractor import extract_docx_bytes
from app.ingestion.pdf_extractor import extract_pdf_bytes
from app.ingestion.segmenter import chunk_segments_for_context
from app.ingestion.text_extractor import extract_raw_text, extract_text_bytes
from app.ingestion.validator import generate_safe_storage_filename, validate_upload_bytes
from app.schemas.common import SourceType
from app.schemas.source import SourceSegment


@dataclass(frozen=True, slots=True)
class NormalizedDocument:
    """Normalized intermediate representation produced before AI roadmap generation."""

    source_type: SourceType
    original_filename: str | None
    safe_storage_filename: str
    mime_type: str
    sha256_hash: str
    raw_text: str
    segments: list[SourceSegment]
    chunk_count: int
    page_count: int | None = None
    used_ocr: bool = False
    warnings: list[str] = field(default_factory=list)


class IngestionService:
    """Unified, security-hardened ingestion service for text, PDF, DOCX, and TXT/MD."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def ingest_upload(
        self,
        *,
        filename: str | None,
        content_type: str | None,
        data: bytes,
        enable_ocr: bool = True,
    ) -> NormalizedDocument:
        validated = validate_upload_bytes(
            filename=filename,
            content_type=content_type,
            data=data,
            max_size_mb=self._settings.max_upload_size_mb,
        )

        if validated.source_type == SourceType.PDF:
            extracted = extract_pdf_bytes(
                data,
                max_pages=self._settings.max_pdf_pages,
                ocr_timeout_seconds=self._settings.ocr_timeout_seconds,
                enable_ocr=enable_ocr,
            )
        elif validated.source_type == SourceType.DOCX:
            extracted = extract_docx_bytes(data)
        else:
            extracted = extract_text_bytes(data)

        chunks = chunk_segments_for_context(extracted.segments)
        return NormalizedDocument(
            source_type=validated.source_type,
            original_filename=validated.original_filename,
            safe_storage_filename=validated.safe_storage_filename,
            mime_type=validated.mime_type,
            sha256_hash=validated.sha256_hash,
            raw_text=extracted.raw_text,
            segments=extracted.segments,
            chunk_count=len(chunks),
            page_count=extracted.page_count,
            used_ocr=extracted.used_ocr,
            warnings=extracted.warnings,
        )

    def ingest_text(self, raw_text: str) -> NormalizedDocument:
        extracted = extract_raw_text(raw_text)
        chunks = chunk_segments_for_context(extracted.segments)
        digest = hashlib.sha256(extracted.raw_text.encode("utf-8")).hexdigest()
        return NormalizedDocument(
            source_type=SourceType.TEXT,
            original_filename=None,
            safe_storage_filename=generate_safe_storage_filename(".txt"),
            mime_type="text/plain",
            sha256_hash=digest,
            raw_text=extracted.raw_text,
            segments=extracted.segments,
            chunk_count=len(chunks),
            page_count=None,
            used_ocr=False,
            warnings=extracted.warnings,
        )
