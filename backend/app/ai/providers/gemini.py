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

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"


def _parse_retry_after(header_value: str | None) -> float | None:
    if not header_value:
        return None
    try:
        parsed = float(header_value)
    except ValueError:
        return None
    return parsed if parsed >= 0 else None


class GeminiProvider:
    """Google Gemini REST API provider.

    Uses the ``x-goog-api-key`` HTTP header (never query string params) so API keys
    cannot leak into HTTP URL logs or proxy traces.
    """

    name = "gemini"

    def __init__(
        self,
        *,
        api_key: str,
        model: str,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        if not api_key.strip():
            raise ProviderConfigurationError(
                "Gemini API key is not configured.",
                provider=self.name,
            )
        if not model.strip():
            raise ProviderConfigurationError(
                "Gemini model name is not configured.",
                provider=self.name,
            )
        self._api_key = api_key.strip()
        self.model = model.strip()
        self._transport = transport

    async def generate_json(self, request: ProviderRequest) -> ProviderResponse:
        url = f"{GEMINI_API_BASE}/{self.model}:generateContent"
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self._api_key,
        }
        payload: dict[str, Any] = {
            "system_instruction": {"parts": [{"text": request.system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": request.user_prompt}]}],
            "generationConfig": {
                "temperature": request.temperature,
                "maxOutputTokens": request.max_output_tokens,
                "responseMimeType": "application/json",
                "responseJsonSchema": request.json_schema,
            },
        }

        started = time.perf_counter()
        try:
            async with httpx.AsyncClient(
                timeout=request.timeout_seconds,
                transport=self._transport,
            ) as client:
                response = await client.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            raise ProviderTimeoutError(
                "Gemini request timed out.",
                provider=self.name,
            ) from exc
        except httpx.NetworkError as exc:
            raise ProviderNetworkError(
                "Network error communicating with Gemini API.",
                provider=self.name,
            ) from exc

        latency_ms = int((time.perf_counter() - started) * 1000)
        self._raise_for_status(response)

        try:
            data = response.json()
        except ValueError as exc:
            raise ProviderServiceError(
                "Gemini returned an unreadable response envelope.",
                provider=self.name,
                status_code=response.status_code,
            ) from exc

        raw_text = self._extract_text(data)
        usage = data.get("usageMetadata") if isinstance(data, dict) else None
        input_tokens = usage.get("promptTokenCount") if isinstance(usage, dict) else None
        output_tokens = usage.get("candidatesTokenCount") if isinstance(usage, dict) else None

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
                "Gemini rate limit exceeded.",
                provider=self.name,
                status_code=status,
                retry_after_seconds=retry_after,
            )
        if status in (401, 403):
            raise ProviderAuthError(
                "Gemini authentication or authorization failed.",
                provider=self.name,
                status_code=status,
            )
        if status == 400:
            raise ProviderConfigurationError(
                "Gemini rejected request configuration or parameters.",
                provider=self.name,
                status_code=status,
            )
        if status == 503:
            raise ProviderUnavailableError(
                "Gemini service is temporarily unavailable.",
                provider=self.name,
                status_code=status,
                retry_after_seconds=retry_after,
            )
        if status >= 500:
            raise ProviderServiceError(
                f"Gemini service error (HTTP {status}).",
                provider=self.name,
                status_code=status,
                retry_after_seconds=retry_after,
            )
        raise ProviderServiceError(
            f"Unexpected Gemini response (HTTP {status}).",
            provider=self.name,
            status_code=status,
        )

    def _extract_text(self, data: Any) -> str:
        if not isinstance(data, dict):
            return ""
        candidates = data.get("candidates")
        if not isinstance(candidates, list) or not candidates:
            return ""
        content = candidates[0].get("content") if isinstance(candidates[0], dict) else None
        parts = content.get("parts") if isinstance(content, dict) else None
        if not isinstance(parts, list):
            return ""
        texts = [
            p.get("text", "")
            for p in parts
            if isinstance(p, dict) and isinstance(p.get("text"), str)
        ]
        return "".join(texts).strip()
