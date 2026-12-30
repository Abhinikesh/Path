from __future__ import annotations

from dataclasses import dataclass, field
from uuid import uuid4

from app.ai.prompts.roadmap_prompts import (
    ROADMAP_PROMPT_VERSION,
    build_roadmap_system_prompt,
    build_roadmap_user_prompt,
)
from app.ai.providers.base import (
    AIProvider,
    InvalidUserInputError,
    ProviderAttemptRecord,
    ProviderRequest,
    ProviderResponse,
    UnsupportedInputFormatError,
)
from app.ai.providers.registry import ProviderRegistry, build_default_registry
from app.ai.schemas.roadmap_output import RoadmapDraftOutput
from app.ai.services.fallback_manager import FallbackManager, RetryPolicy
from app.ai.services.response_validator import validate_roadmap_response
from app.core.config import Settings
from app.schemas.common import PlanningMode, RoadmapCategory

SUPPORTED_INPUT_FORMATS: frozenset[str] = frozenset({"text", "pdf", "docx", "md"})
MAX_INPUT_CHARS = 200_000


@dataclass(frozen=True, slots=True)
class OrchestratedRoadmapResult:
    """Validated roadmap draft plus sanitized provenance metadata."""

    run_id: str
    draft: RoadmapDraftOutput
    provider_used: str
    model_used: str
    prompt_version: str
    fallback_used: bool
    latency_ms: int
    input_tokens: int | None
    output_tokens: int | None
    attempts: list[ProviderAttemptRecord] = field(default_factory=list)


class AIOrchestrator:
    """Coordinates provider resolution, prompt building, fallback, and validation.

    Provider selection and retry/fallback mechanics remain strictly separated from
    roadmap planning domain logic.
    """

    def __init__(
        self,
        *,
        settings: Settings,
        registry: ProviderRegistry | None = None,
        fallback_manager: FallbackManager | None = None,
        providers_override: list[AIProvider] | None = None,
    ) -> None:
        self._settings = settings
        self._registry = registry or build_default_registry()
        self._providers_override = providers_override
        self._fallback_manager = fallback_manager or FallbackManager(
            policy=RetryPolicy(
                max_retries=settings.ai_max_retries_per_provider,
                base_delay_seconds=settings.ai_retry_base_delay_seconds,
                max_delay_seconds=settings.ai_retry_max_delay_seconds,
            )
        )

    async def generate_roadmap_draft(
        self,
        *,
        raw_input: str,
        input_format: str = "text",
        preferred_category: RoadmapCategory | None = None,
        preferred_planning_mode: PlanningMode | None = None,
        run_id: str | None = None,
    ) -> OrchestratedRoadmapResult:
        """Validate user input, invoke primary/fallback providers, and validate output."""
        resolved_run_id = run_id or str(uuid4())
        normalized_format = input_format.strip().lower()
        if normalized_format not in SUPPORTED_INPUT_FORMATS:
            raise UnsupportedInputFormatError(
                f"Unsupported input format '{normalized_format}'.",
                provider="orchestrator",
            )
        if not raw_input or not raw_input.strip():
            raise InvalidUserInputError(
                "Input text cannot be empty.",
                provider="orchestrator",
            )
        if len(raw_input) > MAX_INPUT_CHARS:
            raise InvalidUserInputError(
                f"Input exceeds maximum supported length of {MAX_INPUT_CHARS} characters.",
                provider="orchestrator",
            )

        providers = (
            self._providers_override
            if self._providers_override is not None
            else self._registry.resolve_chain(self._settings)
        )

        schema = RoadmapDraftOutput.model_json_schema()
        request = ProviderRequest(
            run_id=resolved_run_id,
            system_prompt=build_roadmap_system_prompt(schema),
            user_prompt=build_roadmap_user_prompt(
                raw_input=raw_input,
                preferred_category=preferred_category,
                preferred_planning_mode=preferred_planning_mode,
            ),
            json_schema=schema,
            timeout_seconds=self._settings.ai_request_timeout_seconds,
        )

        def _validate(response: ProviderResponse) -> RoadmapDraftOutput:
            return validate_roadmap_response(response.raw_text, provider=response.provider)

        result = await self._fallback_manager.execute(
            providers=providers,
            request=request,
            validator=_validate,
        )

        return OrchestratedRoadmapResult(
            run_id=resolved_run_id,
            draft=result.value,
            provider_used=result.provider_used,
            model_used=result.model_used,
            prompt_version=ROADMAP_PROMPT_VERSION,
            fallback_used=result.fallback_used,
            latency_ms=result.response.latency_ms,
            input_tokens=result.response.input_tokens,
            output_tokens=result.response.output_tokens,
            attempts=result.attempts,
        )
