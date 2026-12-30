from __future__ import annotations

import io
import zipfile

import fitz
import pytest
from docx import Document

from app.core.config import Settings
from app.core.errors import AppError
from app.ingestion.service import IngestionService
from app.ingestion.validator import sanitize_display_filename, validate_upload_bytes


def _make_pdf_bytes(text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    if text:
        page.insert_text((72, 72), text)
    data = doc.tobytes()
    doc.close()
    return bytes(data)


def _make_docx_bytes(heading: str, paragraph: str, rows: list[list[str]]) -> bytes:
    doc = Document()
    doc.add_heading(heading, level=1)
    doc.add_paragraph(paragraph)
    if rows:
        table = doc.add_table(rows=len(rows), cols=len(rows[0]))
        for r_idx, row in enumerate(rows):
            for c_idx, val in enumerate(row):
                table.cell(r_idx, c_idx).text = val
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def test_ingest_valid_pdf() -> None:
    service = IngestionService(Settings(environment="test"))
    pdf_bytes = _make_pdf_bytes(
        "Unit 1: Operating Systems\nProcesses, threads, scheduling, and synchronization."
    )

    doc = service.ingest_upload(
        filename="os_syllabus.pdf",
        content_type="application/pdf",
        data=pdf_bytes,
    )

    assert doc.page_count == 1
    assert doc.used_ocr is False
    assert "Operating Systems" in doc.raw_text
    assert len(doc.segments) >= 1
    assert doc.segments[0].page == 1


def test_ingest_valid_docx_with_heading_and_table() -> None:
    service = IngestionService(Settings(environment="test"))
    docx_bytes = _make_docx_bytes(
        "Phase 1: Launch",
        "Prepare marketing assets and customer onboarding flow.",
        [["Task", "Owner"], ["Landing page", "Design"]],
    )

    doc = service.ingest_upload(
        filename="launch_plan.docx",
        content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        data=docx_bytes,
    )

    assert "Launch" in doc.raw_text
    assert "Landing page | Design" in doc.raw_text
    assert any(seg.heading == "Phase 1: Launch" for seg in doc.segments)


def test_ingest_valid_txt_and_markdown() -> None:
    service = IngestionService(Settings(environment="test"))
    doc = service.ingest_upload(
        filename="routine.md",
        content_type="text/markdown",
        data=b"# Morning\n\nWake up at 06:30 and exercise for 30 minutes.",
    )
    assert "Morning" in doc.raw_text
    assert len(doc.segments) >= 1


def test_rejects_corrupted_pdf() -> None:
    service = IngestionService(Settings(environment="test"))
    with pytest.raises(AppError) as exc_info:
        service.ingest_upload(
            filename="broken.pdf",
            content_type="application/pdf",
            data=b"%PDF-1.7 this is corrupted garbage bytes",
        )
    assert exc_info.value.code == "corrupted_pdf"


def test_rejects_unsupported_format_and_empty_file() -> None:
    with pytest.raises(AppError) as fmt_exc:
        validate_upload_bytes(
            filename="script.exe",
            content_type="application/octet-stream",
            data=b"MZ",
        )
    assert fmt_exc.value.status_code == 415

    with pytest.raises(AppError) as empty_exc:
        validate_upload_bytes(
            filename="notes.txt",
            content_type="text/plain",
            data=b"",
        )
    assert empty_exc.value.code == "empty_document"


def test_rejects_scanned_pdf_when_ocr_fails_honestly(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.ingestion.ocr_service import OcrPageResult

    monkeypatch.setattr(
        "app.ingestion.pdf_extractor.run_ocr_on_png_bytes",
        lambda *_args, **_kwargs: OcrPageResult(
            text="",
            warning="OCR failed while processing page 1.",
        ),
    )

    service = IngestionService(Settings(environment="test"))
    blank_pdf = _make_pdf_bytes("")
    with pytest.raises(AppError) as exc_info:
        service.ingest_upload(
            filename="scan.pdf",
            content_type="application/pdf",
            data=blank_pdf,
            enable_ocr=True,
        )
    assert exc_info.value.status_code == 422
    assert exc_info.value.code == "unreadable_pdf"
    assert "OCR failed" in exc_info.value.detail


def test_enforces_file_size_limit() -> None:
    with pytest.raises(AppError) as exc_info:
        validate_upload_bytes(
            filename="huge.txt",
            content_type="text/plain",
            data=b"a" * (1024 * 1024 + 1),
            max_size_mb=1,
        )
    assert exc_info.value.status_code == 413


@pytest.mark.parametrize(
    "bad_name",
    [
        "../../etc/passwd.txt",
        "/absolute/path/file.txt",
        "subdir\\nested\\file.pdf",
        "file\x00.txt",
    ],
)
def test_prevents_path_traversal_and_malicious_filenames(bad_name: str) -> None:
    with pytest.raises(AppError) as exc_info:
        validate_upload_bytes(
            filename=bad_name,
            content_type="text/plain",
            data=b"safe content",
        )
    assert exc_info.value.code == "invalid_filename"


def test_sanitize_display_filename_strips_special_chars() -> None:
    assert sanitize_display_filename("my weird<>file?.pdf") == "my_weird_file_.pdf"


def test_rejects_zip_disguised_as_docx() -> None:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("evil.txt", "not a docx")
    with pytest.raises(AppError) as exc_info:
        validate_upload_bytes(
            filename="fake.docx",
            content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            data=buf.getvalue(),
        )
    assert exc_info.value.code == "invalid_docx_structure"
