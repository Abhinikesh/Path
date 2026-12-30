from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Protocol

_SECRET_PATTERNS = (
    re.compile(r"AIza[0-9A-Za-z\-_]{20,}"),
    re.compile(r"gsk_[0-9A-Za-z]{20,}"),
    re.compile(r"sk-[0-9A-Za-z\-_]{20,}"),
    re.compile(r"(?i)(bearer\s+)[0-9A-Za-z\-._~+/]+=*"),
)


def sanitize_error_message(message: str, max_length: int = 240) -> str:
    """Strip potential API keys/tokens and cap length before logging or returning errors."""
    sanitized = message
    for pattern in _SECRET_PATTERNS:
        if pattern.groups:
            sanitized = pattern.sub(r"\1[REDACTED]", sanitized)
        else:
            sanitized = pattern.sub("[REDACTED]", sanitized)
    sanitized = " ".join(sanitized.split())
    if len(sanitized) > max_length:
        return sanitized[: max_length - 3] + "..."
    return sanitized


@dataclass(frozen=True, slots=True)
class ProviderRequest:
    """Normalized provider-agnostic generation request."""

    run_id: str
    system_prompt: str
    user_prompt: str
    json_schema: dict[str, Any]
    temperature: float = 0.2
    max_output_tokens: int = 8192
    timeout_seconds: float = 45.0


@dataclass(frozen=True, slots=True)
class ProviderResponse:
    """Normalized provider-agnostic generation response."""

    provider: str
    model: str
    raw_text: str
    latency_ms: int
    input_tokens: int | None = None
    output_tokens: int | None = None


class AIProviderError(Exception):
    """Base typed exception with explicit recoverability classification."""

    code: str = "ai_provider_error"
    recoverable: bool = False

    def __init__(
        self,
        message: str,
        *,
        provider: str,
        status_code: int | None = None,
        retry_after_seconds: float | None = None,
    ) -> None:
        clean = sanitize_error_message(message)
        super().__init__(clean)
        self.message = clean
        self.provider = provider
        self.status_code = status_code
        self.retry_after_seconds = retry_after_seconds


# --- Recoverable errors (eligible for capped retry and fallback) ---


class ProviderRateLimitError(AIProviderError):
    code = "rate_limited"
    recoverable = True


class ProviderServiceError(AIProviderError):
    code = "service_outage"
    recoverable = True


class ProviderUnavailableError(AIProviderError):
    code = "provider_unavailable"
    recoverable = True


class ProviderTimeoutError(AIProviderError):
    code = "timeout"
    recoverable = True


class ProviderNetworkError(AIProviderError):
    code = "network_error"
    recoverable = True


class InvalidStructuredOutputError(AIProviderError):
    code = "invalid_structured_output"
    recoverable = True


# --- Non-recoverable errors (fail fast; NEVER fallback) ---


class InvalidUserInputError(AIProviderError):
    code = "invalid_user_input"
    recoverable = False


class UnsupportedInputFormatError(AIProviderError):
    code = "unsupported_input_format"
    recoverable = False


class ProviderAuthError(AIProviderError):
    code = "provider_auth_error"
    recoverable = False


class ProviderConfigurationError(AIProviderError):
    code = "provider_configuration_error"
    recoverable = False


@dataclass(frozen=True, slots=True)
class ProviderAttemptRecord:
    """Sanitized metadata record for a single provider attempt (no keys or raw input)."""

    provider: str
    model: str
    attempt: int
    succeeded: bool
    latency_ms: int
    error_code: str | None = None
    error_message: str | None = None
    status_code: int | None = None


@dataclass
class AllProvidersFailedError(Exception):
    """Raised when every eligible AI provider fails with recoverable errors."""

    message: str
    attempts: list[ProviderAttemptRecord] = field(default_factory=list)
    original_input_preserved: bool = True

    def __post_init__(self) -> None:
        clean = sanitize_error_message(self.message)
        self.message = clean
        super().__init__(clean)


class AIProvider(Protocol):
    """Contract implemented by Gemini, Groq, and any future hosted/self-hosted provider."""

    name: str
    model: str

    async def generate_json(self, request: ProviderRequest) -> ProviderResponse: ...
