from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from uuid import uuid4

from app.ai.providers.base import ProviderAttemptRecord
from app.ai.schemas.roadmap_output import RoadmapDraftOutput
from app.ai.services.ai_orchestrator import AIOrchestrator
from app.ai.services.response_validator import validate_roadmap_response
from app.ai.state import GenerationStage, PipelineState
from app.ingestion.segmenter import chunk_segments_for_context, format_segments_for_prompt
from app.ingestion.service import IngestionService, NormalizedDocument
from app.schemas.common import PlanningMode, RoadmapCategory
from app.schemas.generation import CompletenessReport
from app.schemas.source import SourceSegment
from app.services.completeness_service import audit_roadmap_completeness
from app.services.planning_engine import ClassificationDecision, classify_roadmap_strategy

StageCallback = Callable[[GenerationStage, str], Awaitable[None]]


@dataclass(frozen=True, slots=True)
class PipelineResult:
    run_id: str
    document: NormalizedDocument
    classification: ClassificationDecision
    draft: RoadmapDraftOutput
    completeness: CompletenessReport
    provider_used: str
    model_used: str
    prompt_version: str
    fallback_used: bool
    latency_ms: int
    input_tokens: int | None
    output_tokens: int | None
    warnings: list[str] = field(default_factory=list)
    attempts: list[ProviderAttemptRecord] = field(default_factory=list)


class RoadmapGenerationPipeline:
    """Modular 7-stage roadmap draft generation pipeline.

    Stages:
    1. Source analysis & normalization
    2. Information extraction (traceable segments & bounded context chunks)
    3. Classification (category + planning mode respecting user preferences)
    4. Dependency analysis (mode-aware planning hints)
    5. Roadmap construction (via AIOrchestrator: Gemini primary, Groq fallback)
    6. Completeness validation (evidence-backed coverage + source notes)
    7. Final deterministic validation (schema, references, DAG acyclicity)

    Always emits a ``draft`` for user review — never auto-approves.
    """

    def __init__(
        self,
        *,
        ingestion_service: IngestionService,
        orchestrator: AIOrchestrator,
    ) -> None:
        self._ingestion = ingestion_service
        self._orchestrator = orchestrator

    async def run(
        self,
        *,
        raw_text: str,
        prebuilt_segments: list[SourceSegment] | None = None,
        source_filename: str | None = None,
        preferred_category: RoadmapCategory | None = None,
        preferred_planning_mode: PlanningMode | None = None,
        run_id: str | None = None,
        on_stage: StageCallback | None = None,
    ) -> PipelineResult:
        resolved_run_id = run_id or str(uuid4())
        state = PipelineState(run_id=resolved_run_id)

        async def emit(stage: GenerationStage, message: str) -> None:
            if on_stage is not None:
                await on_stage(stage, message)

        # Stage 1 — Source Analysis & Normalization
        await emit("ingest_normalize", "Normalizing source content.")
        document = self._ingestion.ingest_text(raw_text)
        segments = prebuilt_segments if prebuilt_segments else document.segments
        state.segments = segments
        state.warnings.extend(document.warnings)

        # Stage 2 — Information Extraction / Context Chunking
        await emit("extract_entities", f"Prepared {len(segments)} traceable source segments.")
        chunks = chunk_segments_for_context(segments)
        if len(chunks) > 1:
            state.warnings.append(
                f"Long source document spanned {len(chunks)} context chunks; review completeness "
                "warnings carefully."
            )
            # Keep bounded high-density representation so nothing is silently dropped
            prompt_parts = [format_segments_for_prompt(chunk) for chunk in chunks]
            structured_source = "\n\n---\n\n".join(prompt_parts)
        else:
            structured_source = format_segments_for_prompt(segments)

        # Stage 3 — Classification
        await emit("classify_strategy", "Classifying roadmap category and planning mode.")
        classification = classify_roadmap_strategy(
            document.raw_text,
            preferred_category=preferred_category,
            preferred_planning_mode=preferred_planning_mode,
        )
        state.category = classification.category
        state.planning_mode = classification.planning_mode
        state.warnings.extend(classification.ambiguity_warnings)

        # Stage 4 & 5 — Dependency Analysis & Roadmap Construction (Gemini -> Groq)
        await emit(
            "structure_graph",
            f"Constructing {classification.planning_mode.value} draft for "
            f"{classification.category.value}.",
        )
        orchestrated = await self._orchestrator.generate_roadmap_draft(
            raw_input=structured_source,
            input_format="text",
            preferred_category=classification.category,
            preferred_planning_mode=classification.planning_mode,
            run_id=resolved_run_id,
        )

        # Respect explicit user preference override deterministically if provided
        draft = orchestrated.draft
        if preferred_category is not None and draft.category != preferred_category:
            draft = draft.model_copy(update={"category": preferred_category})
        if preferred_planning_mode is not None and draft.planning_mode != preferred_planning_mode:
            draft = draft.model_copy(update={"planning_mode": preferred_planning_mode})

        # Stage 6 — Completeness Validation (source traceability & preserved notes)
        await emit("coverage_audit", "Auditing source coverage and preserving unmapped items.")
        completeness = audit_roadmap_completeness(segments=segments, draft=draft)
        state.unmapped_segment_ids = completeness.unmapped_segment_ids
        state.warnings.extend(completeness.warnings)

        # Stage 7 — Final Deterministic Validation (schema, refs, DAG acyclicity)
        await emit("validate_dag", "Validating schema, references, and dependencies.")
        validated_draft = validate_roadmap_response(
            draft.model_dump_json(),
            provider=orchestrated.provider_used,
        )

        # Preserve original filename metadata when supplied
        if source_filename:
            document = NormalizedDocument(
                source_type=document.source_type,
                original_filename=source_filename,
                safe_storage_filename=document.safe_storage_filename,
                mime_type=document.mime_type,
                sha256_hash=document.sha256_hash,
                raw_text=document.raw_text,
                segments=segments,
                chunk_count=len(chunks),
                page_count=document.page_count,
                used_ocr=document.used_ocr,
                warnings=document.warnings,
            )

        deduped_warnings = list(dict.fromkeys(state.warnings))

        return PipelineResult(
            run_id=resolved_run_id,
            document=document,
            classification=classification,
            draft=validated_draft,
            completeness=completeness,
            provider_used=orchestrated.provider_used,
            model_used=orchestrated.model_used,
            prompt_version=orchestrated.prompt_version,
            fallback_used=orchestrated.fallback_used,
            latency_ms=orchestrated.latency_ms,
            input_tokens=orchestrated.input_tokens,
            output_tokens=orchestrated.output_tokens,
            warnings=deduped_warnings,
            attempts=orchestrated.attempts,
        )
