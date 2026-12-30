# AI Provider Configuration (Gemini Primary, Groq Fallback)

PathPilot uses a provider-agnostic abstraction layer in `backend/app/ai/providers/`. Both providers share the exact same system prompt, classification rules, dependency format, and `RoadmapDraftOutput` JSON Schema.

## Environment Variables (`backend/.env` only)

```env
AI_PRIMARY_PROVIDER=gemini
AI_FALLBACK_PROVIDER=groq

GEMINI_API_KEY=<your-google-ai-studio-key>
GEMINI_MODEL=gemini-2.5-flash

GROQ_API_KEY=<your-groq-console-key>
GROQ_MODEL=llama-3.3-70b-versatile

AI_REQUEST_TIMEOUT_SECONDS=45
AI_MAX_RETRIES_PER_PROVIDER=2
AI_RETRY_BASE_DELAY_SECONDS=0.5
AI_RETRY_MAX_DELAY_SECONDS=8.0
```

> **Never expose `GEMINI_API_KEY` or `GROQ_API_KEY` in `frontend/.env` (`VITE_*`).**

## Fallback Rules

- **Retries & falls back** on: rate limits (`429`, honoring capped `Retry-After`), service outages (`5xx`), provider unavailable (`503`), network/timeout errors, and invalid structured JSON/schema/DAG output.
- **Fails fast without fallback** on: invalid user input, unsupported format, authentication errors (`401`/`403`), and permanent configuration errors (`400`).
- **Security:** Gemini keys are sent via `x-goog-api-key` HTTP header (never query params). Error messages redact secret patterns before logging or returning. Winning `provider`, `model`, `fallback_used`, and `attempt_count` are recorded in `ai_generation_runs`.

## Swapping or Extending Providers

- Swap primary and fallback purely via `AI_PRIMARY_PROVIDER` / `AI_FALLBACK_PROVIDER` in `backend/.env`.
- Register additional hosted or self-hosted providers in `backend/app/ai/providers/registry.py`.
