from __future__ import annotations

import json
from typing import Any

import httpx
import pytest
from pydantic import SecretStr

from app.ai.providers.base import (
    AllProvidersFailedError,
    InvalidUserInputError,
    ProviderAuthError,
    ProviderConfigurationError,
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
from app.ai.services.ai_orchestrator import AIOrchestrator
from app.ai.services.fallback_manager import FallbackManager, RetryPolicy
from app.ai.services.response_validator import validate_roadmap_response
from app.core.config import Settings

VALID_ROADMAP_PAYLOAD: dict[str, Any] = {
    "title": "Learn FastAPI",
    "description": "Structured backend API learning plan.",
    "category": "learning",
    "planning_mode": "milestone_phased",
    "phases": [
        {
            "temp_id": "p1",
            "title": "Foundations",
            "description": "Core HTTP and Pydantic basics",
            "phase_type": "phase",
            "sort_order": 0,
        }
    ],
    "nodes": [
        {
            "temp_id": "n1",
            "phase_temp_id": "p1",
            "parent_temp_id": None,
            "node_type": "task",
            "title": "Read Pydantic docs",
            "description": "Understand validation and schemas.",
            "completion_criteria": "Create 3 validated models",
            "difficulty": "easy",
            "estimated_minutes": 45,
            "recurrence_rule": None,
            "day_offset": None,
            "time_of_day": None,
            "sort_order": 0,
            "source_refs": ["seg-1"],
        },
        {
            "temp_id": "n2",
            "phase_temp_id": "p1",
            "parent_temp_id": None,
            "node_type": "milestone",
            "title": "Build first CRUD API",
            "description": "Expose validated endpoints.",
            "completion_criteria": "Passing pytest suite",
            "difficulty": "medium",
            "estimated_minutes": 90,
            "recurrence_rule": None,
            "day_offset": None,
            "time_of_day": None,
            "sort_order": 1,
            "source_refs": ["seg-2"],
        },
    ],
    "edges": [
        {
            "source_temp_id": "n1",
            "target_temp_id": "n2",
            "edge_type": "prerequisite",
        }
    ],
    "assumptions": ["Assumes basic Python knowledge."],
    "unmapped_segment_ids": [],
}


def _valid_json() -> str:
    return json.dumps(VALID_ROADMAP_PAYLOAD)


class FakeProvider:
    """Scripted mock provider used to verify orchestration without paid API calls."""

    def __init__(
        self,
        name: str,
        model: str,
        outcomes: list[ProviderResponse | Exception],
    ) -> None:
        self.name = name
        self.model = model
        self._outcomes = list(outcomes)
        self.calls = 0

    async def generate_json(self, request: ProviderRequest) -> ProviderResponse:
        self.calls += 1
        outcome = self._outcomes.pop(0) if len(self._outcomes) > 1 else self._outcomes[0]
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


def _make_response(provider: str, model: str, text: str) -> ProviderResponse:
    return ProviderResponse(
        provider=provider,
        model=model,
        raw_text=text,
        latency_ms=120,
        input_tokens=300,
        output_tokens=200,
    )


def _make_settings(**overrides: Any) -> Settings:
    defaults: dict[str, Any] = {
        "environment": "test",
        "ai_primary_provider": "gemini",
        "ai_fallback_provider": "groq",
        "gemini_api_key": SecretStr("AIzaFakeGeminiTestKey1234567890"),
        "gemini_model": "gemini-2.5-flash",
        "groq_api_key": SecretStr("gsk_FakeGroqTestKey123456789012345"),
        "groq_model": "llama-3.3-70b-versatile",
        "ai_max_retries_per_provider": 1,
        "ai_retry_base_delay_seconds": 0.1,
        "ai_retry_max_delay_seconds": 1.0,
    }
    defaults.update(overrides)
    return Settings(**defaults)


def _instant_manager(max_retries: int = 1) -> tuple[FallbackManager, list[float]]:
    sleeps: list[float] = []

    async def fake_sleep(delay: float) -> None:
        sleeps.append(delay)

    manager = FallbackManager(
        policy=RetryPolicy(
            max_retries=max_retries,
            base_delay_seconds=0.1,
            max_delay_seconds=2.0,
            jitter_ratio=0.0,
        ),
        sleep_fn=fake_sleep,
    )
    return manager, sleeps


# --- Provider HTTP adapter tests (MockTransport, zero network) ---


async def test_gemini_http_adapter_uses_header_not_query_param() -> None:
    seen_request: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen_request["url"] = str(request.url)
        seen_request["header_key"] = request.headers.get("x-goog-api-key")
        body = {
            "candidates": [{"content": {"parts": [{"text": _valid_json()}]}}],
            "usageMetadata": {"promptTokenCount": 111, "candidatesTokenCount": 222},
        }
        return httpx.Response(200, json=body)

    secret = "AIzaTestHeaderOnlyKey1234567890"
    provider = GeminiProvider(
        api_key=secret,
        model="gemini-2.5-flash",
        transport=httpx.MockTransport(handler),
    )
    response = await provider.generate_json(
        ProviderRequest(
            run_id="run-1",
            system_prompt="sys",
            user_prompt="usr",
            json_schema={},
        )
    )

    assert secret not in seen_request["url"]
    assert seen_request["header_key"] == secret
    assert response.provider == "gemini"
    assert response.input_tokens == 111
    assert response.output_tokens == 222


async def test_gemini_http_rate_limit_and_auth_error_mapping() -> None:
    def handler_429(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(429, headers={"Retry-After": "1.5"}, text="quota exceeded")

    provider_429 = GeminiProvider(
        api_key="AIzaTestKey12345678901234567890",
        model="gemini-2.5-flash",
        transport=httpx.MockTransport(handler_429),
    )
    with pytest.raises(ProviderRateLimitError) as rl_exc:
        await provider_429.generate_json(
            ProviderRequest(run_id="r", system_prompt="s", user_prompt="u", json_schema={})
        )
    assert rl_exc.value.recoverable is True
    assert rl_exc.value.retry_after_seconds == 1.5

    def handler_401(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, text="invalid key")

    provider_401 = GeminiProvider(
        api_key="AIzaTestKey12345678901234567890",
        model="gemini-2.5-flash",
        transport=httpx.MockTransport(handler_401),
    )
    with pytest.raises(ProviderAuthError) as auth_exc:
        await provider_401.generate_json(
            ProviderRequest(run_id="r", system_prompt="s", user_prompt="u", json_schema={})
        )
    assert auth_exc.value.recoverable is False


async def test_groq_http_adapter_timeout_and_success() -> None:
    def timeout_handler(_request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out")

    groq_timeout = GroqProvider(
        api_key="gsk_TestTimeoutKey123456789012345",
        model="llama-3.3-70b-versatile",
        transport=httpx.MockTransport(timeout_handler),
    )
    with pytest.raises(ProviderTimeoutError) as t_exc:
        await groq_timeout.generate_json(
            ProviderRequest(run_id="r", system_prompt="s", user_prompt="u", json_schema={})
        )
    assert t_exc.value.recoverable is True

    def ok_handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["authorization"].startswith("Bearer ")
        return httpx.Response(
            200,
            json={
                "choices": [{"message": {"content": _valid_json()}}],
                "usage": {"prompt_tokens": 50, "completion_tokens": 75},
            },
        )

    groq_ok = GroqProvider(
        api_key="gsk_TestValidKey12345678901234567",
        model="llama-3.3-70b-versatile",
        transport=httpx.MockTransport(ok_handler),
    )
    res = await groq_ok.generate_json(
        ProviderRequest(run_id="r", system_prompt="s", user_prompt="u", json_schema={})
    )
    assert res.provider == "groq"
    assert res.input_tokens == 50
    assert res.output_tokens == 75


# --- Orchestrator & FallbackManager tests ---


async def test_gemini_success_no_fallback() -> None:
    gemini = FakeProvider(
        "gemini",
        "gemini-2.5-flash",
        [_make_response("gemini", "gemini-2.5-flash", _valid_json())],
    )
    groq = FakeProvider("groq", "llama-3.3-70b-versatile", [])
    manager, sleeps = _instant_manager()
    orchestrator = AIOrchestrator(
        settings=_make_settings(),
        fallback_manager=manager,
        providers_override=[gemini, groq],
    )

    result = await orchestrator.generate_roadmap_draft(raw_input="Learn FastAPI in 2 weeks")

    assert result.provider_used == "gemini"
    assert result.fallback_used is False
    assert result.draft.title == "Learn FastAPI"
    assert gemini.calls == 1
    assert groq.calls == 0
    assert sleeps == []


async def test_gemini_outage_falls_back_to_groq_success() -> None:
    gemini = FakeProvider(
        "gemini",
        "gemini-2.5-flash",
        [ProviderServiceError("HTTP 500 outage", provider="gemini", status_code=500)],
    )
    groq = FakeProvider(
        "groq",
        "llama-3.3-70b-versatile",
        [_make_response("groq", "llama-3.3-70b-versatile", _valid_json())],
    )
    manager, sleeps = _instant_manager(max_retries=1)
    orchestrator = AIOrchestrator(
        settings=_make_settings(),
        fallback_manager=manager,
        providers_override=[gemini, groq],
    )

    result = await orchestrator.generate_roadmap_draft(raw_input="Learn FastAPI")

    assert result.provider_used == "groq"
    assert result.fallback_used is True
    assert gemini.calls == 2
    assert groq.calls == 1
    assert sleeps == [0.1]
    assert len(result.attempts) == 3


async def test_gemini_rate_limit_retries_with_backoff_then_groq_succeeds() -> None:
    gemini = FakeProvider(
        "gemini",
        "gemini-2.5-flash",
        [
            ProviderRateLimitError("429", provider="gemini", retry_after_seconds=0.5),
            ProviderRateLimitError("429", provider="gemini", retry_after_seconds=0.5),
        ],
    )
    groq = FakeProvider(
        "groq",
        "llama-3.3-70b-versatile",
        [_make_response("groq", "llama-3.3-70b-versatile", _valid_json())],
    )
    manager, sleeps = _instant_manager(max_retries=1)
    orchestrator = AIOrchestrator(
        settings=_make_settings(),
        fallback_manager=manager,
        providers_override=[gemini, groq],
    )

    result = await orchestrator.generate_roadmap_draft(raw_input="Plan launch")

    assert result.provider_used == "groq"
    assert result.fallback_used is True
    assert sleeps == [0.5]


async def test_both_providers_unavailable_or_groq_fails_preserves_input() -> None:
    gemini = FakeProvider(
        "gemini",
        "gemini-2.5-flash",
        [ProviderUnavailableError("Gemini down", provider="gemini", status_code=503)],
    )
    groq = FakeProvider(
        "groq",
        "llama-3.3-70b-versatile",
        [ProviderUnavailableError("Groq down", provider="groq", status_code=503)],
    )
    manager, _ = _instant_manager(max_retries=1)
    orchestrator = AIOrchestrator(
        settings=_make_settings(),
        fallback_manager=manager,
        providers_override=[gemini, groq],
    )

    with pytest.raises(AllProvidersFailedError) as exc_info:
        await orchestrator.generate_roadmap_draft(raw_input="Keep my notes safe")

    assert exc_info.value.original_input_preserved is True
    assert len(exc_info.value.attempts) == 4
    assert {a.provider for a in exc_info.value.attempts} == {"gemini", "groq"}


async def test_invalid_ai_output_triggers_fallback_to_valid_groq() -> None:
    gemini = FakeProvider(
        "gemini",
        "gemini-2.5-flash",
        [_make_response("gemini", "gemini-2.5-flash", "{not valid json")],
    )
    groq = FakeProvider(
        "groq",
        "llama-3.3-70b-versatile",
        [_make_response("groq", "llama-3.3-70b-versatile", f"```json\n{_valid_json()}\n```")],
    )
    manager, _ = _instant_manager(max_retries=1)
    orchestrator = AIOrchestrator(
        settings=_make_settings(),
        fallback_manager=manager,
        providers_override=[gemini, groq],
    )

    result = await orchestrator.generate_roadmap_draft(raw_input="Build study plan")

    assert result.provider_used == "groq"
    assert result.fallback_used is True
    assert result.attempts[0].error_code == "invalid_structured_output"


async def test_provider_timeout_falls_back_to_groq() -> None:
    gemini = FakeProvider(
        "gemini",
        "gemini-2.5-flash",
        [ProviderTimeoutError("Request timed out", provider="gemini")],
    )
    groq = FakeProvider(
        "groq",
        "llama-3.3-70b-versatile",
        [_make_response("groq", "llama-3.3-70b-versatile", _valid_json())],
    )
    manager, _ = _instant_manager(max_retries=0)
    orchestrator = AIOrchestrator(
        settings=_make_settings(),
        fallback_manager=manager,
        providers_override=[gemini, groq],
    )

    result = await orchestrator.generate_roadmap_draft(raw_input="Timeout recovery test")

    assert result.provider_used == "groq"
    assert result.fallback_used is True
    assert gemini.calls == 1
    assert groq.calls == 1


@pytest.mark.parametrize(
    "error",
    [
        ProviderAuthError("Unauthorized key", provider="gemini", status_code=401),
        ProviderConfigurationError("Invalid model config", provider="gemini", status_code=400),
    ],
)
async def test_non_recoverable_provider_error_never_falls_back(error: Exception) -> None:
    gemini = FakeProvider("gemini", "gemini-2.5-flash", [error])
    groq = FakeProvider(
        "groq",
        "llama-3.3-70b-versatile",
        [_make_response("groq", "llama-3.3-70b-versatile", _valid_json())],
    )
    manager, sleeps = _instant_manager(max_retries=2)
    orchestrator = AIOrchestrator(
        settings=_make_settings(),
        fallback_manager=manager,
        providers_override=[gemini, groq],
    )

    with pytest.raises(type(error)):
        await orchestrator.generate_roadmap_draft(raw_input="Do not fallback")

    assert gemini.calls == 1
    assert groq.calls == 0
    assert sleeps == []


async def test_invalid_user_input_and_unsupported_format_fail_fast() -> None:
    orchestrator = AIOrchestrator(settings=_make_settings(), providers_override=[])

    with pytest.raises(InvalidUserInputError):
        await orchestrator.generate_roadmap_draft(raw_input="   ")

    with pytest.raises(UnsupportedInputFormatError):
        await orchestrator.generate_roadmap_draft(raw_input="data", input_format="exe")


# --- Validator, registry & security tests ---


def test_validator_accepts_valid_and_rejects_cyclic_dag() -> None:
    valid = validate_roadmap_response(_valid_json(), provider="gemini")
    assert len(valid.nodes) == 2

    cyclic = json.loads(_valid_json())
    cyclic["edges"].append(
        {"source_temp_id": "n2", "target_temp_id": "n1", "edge_type": "prerequisite"}
    )
    with pytest.raises(Exception, match="cycle"):
        validate_roadmap_response(json.dumps(cyclic), provider="gemini")


def test_registry_resolves_swapped_providers_from_config() -> None:
    registry: ProviderRegistry = build_default_registry()
    swapped = _make_settings(ai_primary_provider="groq", ai_fallback_provider="gemini")
    chain = registry.resolve_chain(swapped)

    assert [p.name for p in chain] == ["groq", "gemini"]


def test_sanitize_error_message_redacts_api_keys() -> None:
    raw = "Failed with AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz and gsk_1234567890abcdefghijklmno"
    cleaned = sanitize_error_message(raw)
    assert "AIzaSy" not in cleaned
    assert "gsk_" not in cleaned
    assert "[REDACTED]" in cleaned
