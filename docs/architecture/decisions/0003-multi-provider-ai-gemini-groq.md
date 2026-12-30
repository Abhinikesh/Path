# ADR 0003: Multi-Provider AI Architecture (Gemini Primary, Groq Fallback)

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
Relying on a single AI provider introduces rate-limit, outage, and structured-output availability risks. The product needs deterministic roadmap generation across two independent providers while keeping provider selection isolated from roadmap planning domain logic.

## Decision
1. Introduce a provider abstraction layer under `backend/app/ai/providers/` implementing a shared `AIProvider` protocol with an extensible `ProviderRegistry`.
2. Ship **Google Gemini** (`AI_PRIMARY_PROVIDER=gemini`) as primary and **Groq** (`AI_FALLBACK_PROVIDER=groq`) as fallback, configurable entirely through environment variables without code changes.
3. Enforce **identical** system instructions, classification rules, dependency format, and Pydantic JSON Schema (`RoadmapDraftOutput`) across both providers, verified deterministically by `response_validator.py` (including DAG cycle validation via `validate_dependency_graph`).
4. Separate **recoverable** errors (`429`, `500`/`502`/`503`/`504`, timeout, network, invalid structured output) from **non-recoverable** errors (invalid user input, unsupported format, auth `401`/`403`, permanent config errors). Retry with bounded exponential backoff before falling back; never create infinite loops.
5. Pass Gemini API keys via the `x-goog-api-key` HTTP header (never query params), redact secret patterns in error messages, avoid logging raw document contents, and record the winning `provider`, `model`, `fallback_used`, and `attempt_count` via migration `0002_ai_provider_tracking.sql`.

## Consequences
- Swapping primary/fallback providers or adding future hosted/self-hosted models requires zero changes to orchestration or roadmap planning code.
- If both providers fail, the caller receives a sanitized `AllProvidersFailedError` while preserving the user's original input.
