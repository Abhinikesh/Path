from __future__ import annotations

import io
import shutil
from dataclasses import dataclass

from PIL import Image


@dataclass(frozen=True, slots=True)
class OcrPageResult:
    text: str
    warning: str | None = None


def is_tesseract_available() -> bool:
    return shutil.which("tesseract") is not None


def run_ocr_on_png_bytes(
    png_bytes: bytes,
    *,
    page_number: int,
    timeout_seconds: int = 60,
    language: str = "eng",
) -> OcrPageResult:
    """Run Tesseract OCR on a rendered page image with strict timeout and honest errors.

    Never fabricates text when OCR is unavailable, times out, or fails.
    """
    if not is_tesseract_available():
        return OcrPageResult(
            text="",
            warning=(f"Page {page_number} appears scanned, but Tesseract OCR is not installed."),
        )

    try:
        import pytesseract

        with Image.open(io.BytesIO(png_bytes)) as img:
            raw_text = pytesseract.image_to_string(
                img,
                lang=language,
                timeout=timeout_seconds,
            )
        cleaned = str(raw_text).strip()
        if not cleaned:
            return OcrPageResult(
                text="",
                warning=f"OCR completed on page {page_number}, but no readable text was detected.",
            )
        return OcrPageResult(text=cleaned)
    except RuntimeError:
        return OcrPageResult(
            text="",
            warning=f"OCR timed out on page {page_number} after {timeout_seconds}s.",
        )
    except Exception:
        return OcrPageResult(
            text="",
            warning=f"OCR failed while processing page {page_number}.",
        )
