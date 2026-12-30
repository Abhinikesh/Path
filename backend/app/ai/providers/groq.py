from __future__ import annotations

import time
from typing import Any

import httpx

from app.ai.providers.base import (
    ProviderAuthError,
    ProviderConfigurationError,
    ProviderNetworkError,
    ProviderRateLimitError,
    ProviderRequest,
    ProviderResponse,
    ProviderServiceError,
    ProviderTimeoutError,
    ProviderUnavailableError,
)

GROQ_CHAT_COMPLETIONS_URL = "https://api.groq.com/openai/v1/chat/completions"


def _parse_retry_after(header_value: str | None) -> float | None:
    if not header_value:
        return None
    try:
        parsed = float(header_value)
    except ValueError:
        return None
    return parsed if parsed >= 0 else None


class GroqProvider:
    """Groq OpenAI-compatible REST API provider (fallback or selectable primary)."""

    name = "groq"

    def __init__(
        self,
        *,
        api_key: str,
        model: str,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        if not api_key.strip():
            raise ProviderConfigurationError(
                "Groq API key is not configured.",
                provider=self.name,
            )
        if not model.strip():
            raise ProviderConfigurationError(
                "Groq model name is not configured.",
                provider=self.name,
            )
        self._api_key = api_key.strip()
        self.model = model.strip()
        self._transport = transport

    async def generate_json(self, request: ProviderRequest) -> ProviderResponse:
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self._api_key}",
        }
        payload: dict[str, Any] = {
            "model": self.model,
            "temperature": request.temperature,
            "max_tokens": request.max_output_tokens,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": request.system_prompt},
                {"role": "user", "content": request.user_prompt},
            ],
        }

        started = time.perf_counter()
        try:
            async with httpx.AsyncClient(
                timeout=request.timeout_seconds,
                transport=self._transport,
            ) as client:
                response = await client.post(
                    GROQ_CHAT_COMPLETIONS_URL,
                    headers=headers,
                    json=payload,
                )
        except httpx.TimeoutException as exc:
            raise ProviderTimeoutError(
                "Groq request timed out.",
                provider=self.name,
            ) from exc
        except httpx.NetworkError as exc:
            raise ProviderNetworkError(
                "Network error communicating with Groq API.",
                provider=self.name,
            ) from exc

        latency_ms = int((time.perf_counter() - started) * 1000)
        self._raise_for_status(response)

        try:
            data = response.json()
        except ValueError as exc:
            raise ProviderServiceError(
                "Groq returned an unreadable response envelope.",
                provider=self.name,
                status_code=response.status_code,
            ) from exc

        raw_text = self._extract_text(data)
        usage = data.get("usage") if isinstance(data, dict) else None
        input_tokens = usage.get("prompt_tokens") if isinstance(usage, dict) else None
        output_tokens = usage.get("completion_tokens") if isinstance(usage, dict) else None

        return ProviderResponse(
            provider=self.name,
            model=self.model,
            raw_text=raw_text,
            latency_ms=latency_ms,
            input_tokens=input_tokens if isinstance(input_tokens, int) else None,
            output_tokens=output_tokens if isinstance(output_tokens, int) else None,
        )

    def _raise_for_status(self, response: httpx.Response) -> None:
        status = response.status_code
        if 200 <= status < 300:
            return
        retry_after = _parse_retry_after(response.headers.get("Retry-After"))
        if status == 429:
            raise ProviderRateLimitError(
                "Groq rate limit exceeded.",
                provider=self.name,
                status_code=status,
                retry_after_seconds=retry_after,
            )
        if status in (401, 403):
            raise ProviderAuthError(
                "Groq authentication or authorization failed.",
                provider=self.name,
                status_code=status,
            )
        if status == 400:
            raise ProviderConfigurationError(
                "Groq rejected request configuration or parameters.",
                provider=self.name,
                status_code=status,
            )
        if status == 503:
            raise ProviderUnavailableError(
                "Groq service is temporarily unavailable.",
                provider=self.name,
                status_code=status,
                retry_after_seconds=retry_after,
            )
        if status >= 500:
            raise ProviderServiceError(
                f"Groq service error (HTTP {status}).",
                provider=self.name,
                status_code=status,
                retry_after_seconds=retry_after,
            )
        raise ProviderServiceError(
            f"Unexpected Groq response (HTTP {status}).",
            provider=self.name,
            status_code=status,
        )

    def _extract_text(self, data: Any) -> str:
        if not isinstance(data, dict):
            return ""
        choices = data.get("choices")
        if not isinstance(choices, list) or not choices:
            return ""
        message = choices[0].get("message") if isinstance(choices[0], dict) else None
        content = message.get("content") if isinstance(message, dict) else None
        return content.strip() if isinstance(content, str) else ""
