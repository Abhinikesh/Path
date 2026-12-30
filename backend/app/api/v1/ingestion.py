from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, File, UploadFile

from app.core.config import Settings, get_settings
from app.core.security import AuthenticatedUser, require_current_user
from app.ingestion.service import IngestionService
from app.schemas.generation import ExtractedDocumentResponse

router = APIRouter(prefix="/sources", tags=["ingestion"])


@router.post(
    "/upload",
    response_model=ExtractedDocumentResponse,
    summary="Upload and securely extract a PDF, DOCX, TXT, or Markdown document",
)
async def upload_and_extract_document(
    file: Annotated[UploadFile, File(...)],
    current_user: Annotated[AuthenticatedUser, Depends(require_current_user)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> ExtractedDocumentResponse:
    """Validate, scan, and normalize an uploaded document without executing contents.

    The authenticated user context is strictly required; original filenames are sanitized
    and never used as filesystem paths.
    """
    _ = current_user
    data = await file.read()
    await file.close()

    service = IngestionService(settings)
    doc = service.ingest_upload(
        filename=file.filename,
        content_type=file.content_type,
        data=data,
        enable_ocr=True,
    )
    return ExtractedDocumentResponse(
        source_type=doc.source_type,
        original_filename=doc.original_filename,
        mime_type=doc.mime_type,
        sha256_hash=doc.sha256_hash,
        page_count=doc.page_count,
        used_ocr=doc.used_ocr,
        chunk_count=doc.chunk_count,
        segment_count=len(doc.segments),
        raw_text=doc.raw_text,
        segments=doc.segments,
        warnings=doc.warnings,
    )
