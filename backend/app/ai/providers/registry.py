from __future__ import annotations

from collections.abc import Callable

from app.ai.providers.base import AIProvider, ProviderConfigurationError
from app.ai.providers.gemini import GeminiProvider
from app.ai.providers.groq import GroqProvider
from app.core.config import Settings

ProviderFactory = Callable[[Settings], AIProvider]


class ProviderRegistry:
    """Extensible registry mapping provider names to constructors.

    Adding future hosted or self-hosted providers only requires registering a factory
    here without modifying orchestration or roadmap planning logic.
    """

    def __init__(self) -> None:
        self._factories: dict[str, ProviderFactory] = {}

    def register(self, name: str, factory: ProviderFactory) -> None:
        normalized = name.strip().lower()
        if not normalized:
            raise ValueError("Provider name cannot be empty.")
        self._factories[normalized] = factory

    def list_registered(self) -> list[str]:
        return sorted(self._factories.keys())

    def get(self, name: str, settings: Settings) -> AIProvider:
        normalized = name.strip().lower()
        factory = self._factories.get(normalized)
        if factory is None:
            registered = ", ".join(self.list_registered())
            raise ProviderConfigurationError(
                f"Unknown AI provider '{normalized}'. Registered: {registered}.",
                provider=normalized or "unknown",
            )
        return factory(settings)

    def resolve_chain(self, settings: Settings) -> list[AIProvider]:
        """Resolve ordered ``[primary, fallback]`` providers strictly from config."""
        names: list[str] = [settings.ai_primary_provider]
        if (
            settings.ai_fallback_provider
            and settings.ai_fallback_provider != settings.ai_primary_provider
        ):
            names.append(settings.ai_fallback_provider)

        return [self.get(name, settings) for name in names]


def _build_gemini(settings: Settings) -> AIProvider:
    api_key = settings.gemini_api_key.get_secret_value() if settings.gemini_api_key else ""
    return GeminiProvider(api_key=api_key, model=settings.gemini_model)


def _build_groq(settings: Settings) -> AIProvider:
    api_key = settings.groq_api_key.get_secret_value() if settings.groq_api_key else ""
    return GroqProvider(api_key=api_key, model=settings.groq_model)


def build_default_registry() -> ProviderRegistry:
    """Create the default registry with Gemini (primary) and Groq (fallback)."""
    registry = ProviderRegistry()
    registry.register("gemini", _build_gemini)
    registry.register("groq", _build_groq)
    return registry
