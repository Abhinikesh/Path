from __future__ import annotations

import asyncio
import logging
import random
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field

from app.ai.providers.base import (
    AIProvider,
    AIProviderError,
    AllProvidersFailedError,
    ProviderAttemptRecord,
    ProviderRequest,
    ProviderResponse,
)

logger = logging.getLogger(__name__)

SleepFn = Callable[[float], Awaitable[None]]
ValidatorFn[T] = Callable[[ProviderResponse], T]


@dataclass(frozen=True, slots=True)
class RetryPolicy:
    """Bounded exponential backoff retry configuration per provider."""

    max_retries: int = 2
    base_delay_seconds: float = 0.5
    max_delay_seconds: float = 8.0
    jitter_ratio: float = 0.15

    def __post_init__(self) -> None:
        if not 0 <= self.max_retries <= 3:
            raise ValueError("max_retries must be between 0 and 3.")
        if self.base_delay_seconds < 0:
            raise ValueError("base_delay_seconds must be non-negative.")
        if self.max_delay_seconds <= 0:
            raise ValueError("max_delay_seconds must be positive.")

    def compute_delay(self, attempt_number: int, retry_after_seconds: float | None = None) -> float:
        if retry_after_seconds is not None and retry_after_seconds >= 0:
            return min(retry_after_seconds, self.max_delay_seconds)
        exponential = self.base_delay_seconds * (2 ** max(0, attempt_number - 1))
        capped = min(exponential, self.max_delay_seconds)
        if capped <= 0 or self.jitter_ratio <= 0:
            return float(capped)
        jitter = random.uniform(0.0, capped * self.jitter_ratio)
        return float(min(capped + jitter, self.max_delay_seconds))


@dataclass(frozen=True, slots=True)
class FallbackExecutionResult[T]:
    value: T
    response: ProviderResponse
    provider_used: str
    model_used: str
    fallback_used: bool
    attempts: list[ProviderAttemptRecord] = field(default_factory=list)


class FallbackManager:
    """Executes ordered AI providers with bounded backoff and strict fallback rules.

    - Recoverable failures (429, 5xx, timeout, network, unavailable, invalid output)
      retry up to ``policy.max_retries`` then move to the next provider.
    - Non-recoverable failures (invalid user input, auth/401/403, unsupported format,
      permanent configuration error) fail fast without retrying or falling back.
    """

    def __init__(
        self,
        *,
        policy: RetryPolicy | None = None,
        sleep_fn: SleepFn = asyncio.sleep,
    ) -> None:
        self._policy = policy or RetryPolicy()
        self._sleep = sleep_fn

    async def execute[T](
        self,
        *,
        providers: list[AIProvider],
        request: ProviderRequest,
        validator: Callable[[ProviderResponse], T],
    ) -> FallbackExecutionResult[T]:
        if not providers:
            raise AllProvidersFailedError(
                "No AI providers are configured for roadmap generation.",
                attempts=[],
                original_input_preserved=True,
            )

        attempts: list[ProviderAttemptRecord] = []

        for provider_index, provider in enumerate(providers):
            max_attempts = self._policy.max_retries + 1
            for attempt in range(1, max_attempts + 1):
                response: ProviderResponse | None = None
                try:
                    response = await provider.generate_json(request)
                    validated = validator(response)
                    attempts.append(
                        ProviderAttemptRecord(
                            provider=provider.name,
                            model=response.model,
                            attempt=attempt,
                            succeeded=True,
                            latency_ms=response.latency_ms,
                        )
                    )
                    logger.info(
                        "AI generation succeeded",
                        extra={
                            "request_id": request.run_id,
                        },
                    )
                    return FallbackExecutionResult(
                        value=validated,
                        response=response,
                        provider_used=provider.name,
                        model_used=response.model,
                        fallback_used=provider_index > 0,
                        attempts=attempts,
                    )
                except AIProviderError as exc:
                    attempts.append(
                        ProviderAttemptRecord(
                            provider=provider.name,
                            model=provider.model,
                            attempt=attempt,
                            succeeded=False,
                            latency_ms=response.latency_ms if response is not None else 0,
                            error_code=exc.code,
                            error_message=exc.message,
                            status_code=exc.status_code,
                        )
                    )
                    logger.warning(
                        "AI provider attempt failed (provider=%s, attempt=%s/%s, code=%s)",
                        provider.name,
                        attempt,
                        max_attempts,
                        exc.code,
                    )
                    if not exc.recoverable:
                        raise
                    if attempt < max_attempts:
                        delay = self._policy.compute_delay(attempt, exc.retry_after_seconds)
                        if delay > 0:
                            await self._sleep(delay)

        raise AllProvidersFailedError(
            "All configured AI providers failed to generate a valid roadmap. "
            "Your original input has been preserved.",
            attempts=attempts,
            original_input_preserved=True,
        )
