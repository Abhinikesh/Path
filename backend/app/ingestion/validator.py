from __future__ import annotations

import hashlib
import io
import re
import zipfile
from dataclasses import dataclass
from pathlib import PurePosixPath
from uuid import uuid4

from app.core.errors import AppError
from app.schemas.common import SourceType

ALLOWED_EXTENSIONS: dict[str, SourceType] = {
    ".pdf": SourceType.PDF,
    ".docx": SourceType.DOCX,
    ".txt": SourceType.TEXT,
    ".md": SourceType.TEXT,
}

ALLOWED_MIME_BY_TYPE: dict[SourceType, frozenset[str]] = {
    SourceType.PDF: frozenset({"application/pdf"}),
    SourceType.DOCX: frozenset(
        {
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/zip",
            "application/octet-stream",
        }
    ),
    SourceType.TEXT: frozenset({"text/plain", "text/markdown", "application/octet-stream"}),
}

PDF_MAGIC = b"%PDF-"
ZIP_MAGIC = b"PK\x03\x04"

MAX_DOCX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024
MAX_DOCX_COMPRESSION_RATIO = 50.0
_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


@dataclass(frozen=True, slots=True)
class ValidatedUpload:
    """Validated file metadata with a safe generated storage filename."""

    original_filename: str
    safe_storage_filename: str
    extension: str
    mime_type: str
    source_type: SourceType
    size_bytes: int
    sha256_hash: str


def sanitize_display_filename(raw_filename: str | None) -> str:
    """Strip directory traversal sequences and normalize untrusted filenames."""
    if not raw_filename or not raw_filename.strip():
        return "document.txt"
    normalized = raw_filename.replace("\\", "/")
    basename = PurePosixPath(normalized).name
    if basename in {"", ".", ".."}:
        raise AppError(
            status_code=400,
            code="invalid_filename",
            title="Invalid Filename",
            detail="Uploaded filename is invalid.",
        )
    cleaned = _SAFE_NAME_RE.sub("_", basename).strip("._")
    return cleaned[:160] or "document"


def generate_safe_storage_filename(extension: str) -> str:
    """Always use a UUID-based filename for temporary files and storage keys."""
    return f"{uuid4().hex}{extension}"


def validate_upload_bytes(
    *,
    filename: str | None,
    content_type: str | None,
    data: bytes,
    max_size_mb: int = 20,
) -> ValidatedUpload:
    """Validate extension, magic bytes, zip-bomb guards, size limits, and emptiness."""
    if raw_suspicious_path(filename):
        raise AppError(
            status_code=400,
            code="invalid_filename",
            title="Invalid Filename",
            detail="Uploaded filename must not contain path traversal sequences.",
        )

    display_name = sanitize_display_filename(filename)
    ext = PurePosixPath(display_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        allowed = ", ".join(sorted(ALLOWED_EXTENSIONS))
        raise AppError(
            status_code=415,
            code="unsupported_file_format",
            title="Unsupported File Format",
            detail=f"Unsupported file extension '{ext or '(none)'}'. Supported: {allowed}.",
        )

    if not data:
        raise AppError(
            status_code=400,
            code="empty_document",
            title="Empty Document",
            detail="The uploaded file is empty.",
        )

    max_bytes = max_size_mb * 1024 * 1024
    if len(data) > max_bytes:
        raise AppError(
            status_code=413,
            code="file_too_large",
            title="File Too Large",
            detail=f"Uploaded file exceeds the maximum allowed size of {max_size_mb} MB.",
        )

    source_type = ALLOWED_EXTENSIONS[ext]
    normalized_mime = (content_type or "application/octet-stream").split(";")[0].strip().lower()
    if normalized_mime not in ALLOWED_MIME_BY_TYPE[source_type]:
        raise AppError(
            status_code=415,
            code="unsupported_mime_type",
            title="Unsupported MIME Type",
            detail=f"MIME type '{normalized_mime}' does not match '{ext}'.",
        )

    canonical_mime = _verify_magic_bytes(source_type, data)
    return ValidatedUpload(
        original_filename=display_name,
        safe_storage_filename=generate_safe_storage_filename(ext),
        extension=ext,
        mime_type=canonical_mime,
        source_type=source_type,
        size_bytes=len(data),
        sha256_hash=hashlib.sha256(data).hexdigest(),
    )


def raw_suspicious_path(raw_filename: str | None) -> bool:
    if not raw_filename:
        return False
    if "\x00" in raw_filename:
        return True
    normalized = raw_filename.replace("\\", "/")
    parts = normalized.split("/")
    return ".." in parts or normalized.startswith("/") or len(parts) > 1


def _verify_magic_bytes(source_type: SourceType, data: bytes) -> str:
    if source_type == SourceType.PDF:
        if not data.lstrip()[:5].startswith(PDF_MAGIC):
            raise AppError(
                status_code=400,
                code="invalid_pdf_signature",
                title="Invalid PDF",
                detail="File contents do not match a valid PDF document.",
            )
        return "application/pdf"

    if source_type == SourceType.DOCX:
        if not data.startswith(ZIP_MAGIC):
            raise AppError(
                status_code=400,
                code="invalid_docx_signature",
                title="Invalid DOCX",
                detail="File contents do not match a valid DOCX archive.",
            )
        _validate_docx_archive_safety(data)
        return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    # TEXT / MD: ensure not a binary file containing null bytes
    if b"\x00" in data[:4096]:
        raise AppError(
            status_code=400,
            code="invalid_text_file",
            title="Invalid Text File",
            detail="Text file appears to contain binary data.",
        )
    return "text/plain"


def _validate_docx_archive_safety(data: bytes) -> None:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            infos = archive.infolist()
            if "word/document.xml" not in archive.namelist():
                raise AppError(
                    status_code=400,
                    code="invalid_docx_structure",
                    title="Invalid DOCX",
                    detail="Uploaded archive is missing required DOCX document contents.",
                )
            total_uncompressed = 0
            for info in infos:
                if info.file_size > MAX_DOCX_UNCOMPRESSED_BYTES:
                    raise AppError(
                        status_code=400,
                        code="docx_too_large_uncompressed",
                        title="Unsafe Document",
                        detail="DOCX uncompressed contents exceed safety limits.",
                    )
                total_uncompressed += info.file_size
                if total_uncompressed > MAX_DOCX_UNCOMPRESSED_BYTES:
                    raise AppError(
                        status_code=400,
                        code="docx_too_large_uncompressed",
                        title="Unsafe Document",
                        detail="DOCX uncompressed contents exceed safety limits.",
                    )
                ratio = info.file_size / max(info.compress_size, 1)
                if info.compress_size > 0 and ratio > MAX_DOCX_COMPRESSION_RATIO:
                    raise AppError(
                        status_code=400,
                        code="unsafe_docx_archive",
                        title="Unsafe Document",
                        detail="DOCX archive compression ratio exceeds safety limits.",
                    )
    except zipfile.BadZipFile as exc:
        raise AppError(
            status_code=400,
            code="corrupted_docx",
            title="Corrupted DOCX",
            detail="The uploaded DOCX document is corrupted or unreadable.",
        ) from exc
