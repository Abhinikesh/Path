# Document Ingestion Architecture

Implemented in `backend/app/ingestion/`, exposing `POST /api/v1/sources/upload` (authenticated).

## Supported Formats

| Format | Extensions | Extractor | Provenance |
| :--- | :--- | :--- | :--- |
| Pasted text | — | `text_extractor.py` | `segment_id` |
| Plain text / Markdown | `.txt`, `.md` | `text_extractor.py` (UTF-8 / BOM / Latin-1 fallback) | `segment_id`, headings |
| PDF | `.pdf` | `pdf_extractor.py` (PyMuPDF + Tesseract OCR fallback) | `segment_id`, `page` |
| Word document | `.docx` | `docx_extractor.py` (`python-docx` headings, paragraphs, tables) | `segment_id`, `heading` |

## Security Controls (`validator.py`)

- Rejects path traversal (`..`, `/`, `\`, null bytes) and sanitizes display filenames.
- Generates UUID-based storage filenames — untrusted filenames are never used as filesystem paths.
- Verifies extensions, MIME types, and file magic bytes (`%PDF-`, DOCX `PK\x03\x04` + `word/document.xml`).
- Guards against DOCX zip bombs (max 100 MB uncompressed, max 50:1 compression ratio).
- Enforces configurable `MAX_UPLOAD_SIZE_MB` (default `20`), `MAX_PDF_PAGES` (default `100`), and `OCR_TIMEOUT_SECONDS` (default `60`).
- Never executes uploaded content. Private storage paths follow `{user_id}/{roadmap_id}/{safe_filename}`.

## Scanned PDF / OCR Handling (`ocr_service.py`)

- Pages with fewer than 25 selectable characters trigger Tesseract OCR (`dpi=200`, configurable timeout).
- If Tesseract is missing, times out, or detects no text, an explicit warning is recorded; if zero text is extracted from the entire PDF, the API returns HTTP `422 unreadable_pdf` instead of pretending extraction succeeded.

## Running Tests

```bash
cd backend
.venv/bin/pytest tests/unit/test_ingestion.py
```
