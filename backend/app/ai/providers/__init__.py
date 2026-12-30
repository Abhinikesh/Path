"""AI provider abstraction layer (Gemini primary, Groq fallback, extensible registry)."""

from app.ai.providers.base import (
    AIProvider,
    AIProviderError,
    AllProvidersFailedError,
    InvalidStructuredOutputError,
    InvalidUserInputError,
    ProviderAuthError,
    ProviderConfigurationError,
    ProviderNetworkError,
    ProviderRateLimitError,
    ProviderRequest,
    ProviderResponse,
    ProviderServiceError,
    ProviderTimeoutError,
    ProviderUnavailableError,
    UnsupportedInputFormatError,
    sanitize_error_message,
)
from app.ai.providers.gemini import GeminiProvider
from app.ai.providers.groq import GroqProvider
from app.ai.providers.registry import ProviderRegistry, build_default_registry

__all__ = [
    "AIProvider",
    "AIProviderError",
    "AllProvidersFailedError",
    "GeminiProvider",
    "GroqProvider",
    "InvalidStructuredOutputError",
    "InvalidUserInputError",
    "ProviderAuthError",
    "ProviderConfigurationError",
    "ProviderNetworkError",
    "ProviderRateLimitError",
    "ProviderRegistry",
    "ProviderRequest",
    "ProviderResponse",
    "ProviderServiceError",
    "ProviderTimeoutError",
    "ProviderUnavailableError",
    "UnsupportedInputFormatError",
    "build_default_registry",
    "sanitize_error_message",
]
