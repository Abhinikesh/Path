# AI Roadmap Generation Pipeline

The M4 roadmap generation engine (`backend/app/ai/pipeline.py`) transforms normalized text or extracted documents into a **validated roadmap draft** using a modular 7-stage pipeline. Generated roadmaps are **always saved as `draft`** and never auto-approved.

## Stages

1. **`ingest_normalize` (Source Analysis):** Normalizes line endings, whitespace, and BOM characters; rejects empty inputs.
2. **`extract_entities` (Traceable Segmentation):** Segments input into deterministic `SourceSegment` records (`segment_id`, `page`, `heading`, `text`) and groups long documents into bounded context windows (`chunk_segments_for_context`).
3. **`classify_strategy` (Classification):** Infers `category` (8 types) and `planning_mode` (5 modes) while respecting explicit user preferences and flagging ambiguous or sparse inputs.
4. **`structure_graph` (Dependency Analysis & Construction):** Invokes `AIOrchestrator` with `<untrusted_source_input>` prompt-injection delimiters, canonical classification instructions, and strict JSON Schema (`RoadmapDraftOutput`). Uses **Google Gemini** first and falls back to **Groq** on recoverable failures.
5. **`coverage_audit` (Completeness Validation):** Compares every `SourceSegment` against generated `source_refs` and keyword overlap. Computes evidence-backed `coverage_pct`, preserves unmapped items in `preserved_source_notes`, and emits AI-estimate warnings.
6. **`validate_dag` (Final Deterministic Validation):** Re-validates the full schema, unique `temp_id`s, `phase_temp_id`/`parent_temp_id` references, self-loops, and DAG acyclicity via Kahn's algorithm (`validate_dependency_graph`).
7. **`persist_draft` (Draft Persistence & Review):** When PostgreSQL is configured, persists `roadmaps` (`status='draft'`), `roadmap_sources`, phases, nodes, edges, and `ai_generation_runs` provider provenance in one transaction. Approval requires explicit `POST /api/v1/roadmaps/{roadmap_id}/approve`.

## SSE Streaming

`POST /api/v1/roadmaps/generate/stream` emits Server-Sent Events:
- `event: stage` — `{ "stage": "...", "message": "..." }`
- `event: completed` — `{ "data": <DraftGenerationResponse> }`
- `event: error` — `{ "code": "...", "message": "..." }` (sanitized, no API keys)

## Running Tests

```bash
cd backend
.venv/bin/pytest tests/unit/test_generation_pipeline_api.py tests/unit/test_planning_and_completeness.py tests/unit/test_ai_providers.py
```
