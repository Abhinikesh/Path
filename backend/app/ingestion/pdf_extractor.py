from __future__ import annotations

from dataclasses import dataclass, field

from app.core.errors import AppError
from app.ingestion.ocr_service import run_ocr_on_png_bytes
from app.ingestion.segmenter import normalize_text, segment_text
from app.schemas.source import SourceSegment

MIN_CHARS_BEFORE_OCR = 25


@dataclass(frozen=True, slots=True)
class RawExtractionResult:
    raw_text: str
    segments: list[SourceSegment]
    page_count: int | None = None
    used_ocr: bool = False
    warnings: list[str] = field(default_factory=list)


def extract_pdf_bytes(
    data: bytes,
    *,
    max_pages: int = 100,
    ocr_timeout_seconds: int = 60,
    enable_ocr: bool = True,
) -> RawExtractionResult:
    """Extract text from PDF via PyMuPDF with bounded page cap and OCR fallback."""
    import fitz

    try:
        doc = fitz.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise AppError(
            status_code=400,
            code="corrupted_pdf",
            title="Corrupted PDF",
            detail="The uploaded PDF file is corrupted or cannot be opened.",
        ) from exc

    warnings: list[str] = []
    all_segments: list[SourceSegment] = []
    page_texts: list[str] = []
    used_ocr = False
    next_seg_index = 1

    try:
        total_pages = doc.page_count
        if total_pages == 0:
            raise AppError(
                status_code=400,
                code="empty_document",
                title="Empty PDF",
                detail="The uploaded PDF contains no pages.",
            )
        if total_pages > max_pages:
            warnings.append(
                f"PDF has {total_pages} pages; only the first {max_pages} pages were extracted."
            )
        pages_to_process = min(total_pages, max_pages)

        for idx in range(pages_to_process):
            page_num = idx + 1
            page = doc.load_page(idx)
            extracted = normalize_text(page.get_text("text"))

            if len(extracted) < MIN_CHARS_BEFORE_OCR and enable_ocr:
                try:
                    pix = page.get_pixmap(dpi=200)
                    ocr_res = run_ocr_on_png_bytes(
                        pix.tobytes("png"),
                        page_number=page_num,
                        timeout_seconds=ocr_timeout_seconds,
                    )
                    if ocr_res.text:
                        extracted = normalize_text(ocr_res.text)
                        used_ocr = True
                    if ocr_res.warning:
                        warnings.append(ocr_res.warning)
                except Exception:
                    warnings.append(f"Unable to render page {page_num} for OCR.")
            elif len(extracted) < MIN_CHARS_BEFORE_OCR:
                warnings.append(
                    f"Page {page_num} contains little or no selectable text and OCR is disabled."
                )

            if extracted:
                page_texts.append(extracted)
                segs = segment_text(extracted, page=page_num, start_index=next_seg_index)
                all_segments.extend(segs)
                next_seg_index += len(segs)
    finally:
        doc.close()

    combined = "\n\n".join(page_texts).strip()
    if not combined:
        reason = warnings[0] if warnings else "No readable text could be extracted from the PDF."
        raise AppError(
            status_code=422,
            code="unreadable_pdf",
            title="No Extractable Text",
            detail=f"Could not extract readable text from this PDF. {reason}",
        )

    return RawExtractionResult(
        raw_text=combined,
        segments=all_segments,
        page_count=total_pages,
        used_ocr=used_ocr,
        warnings=warnings,
    )
