# Local Development Guide

## Prerequisites

- **Node.js** 22+ and **npm**
- **Python 3.12** (`/opt/homebrew/bin/python3.12` on macOS ARM64)
- **Tesseract OCR** and **Poppler** (`pdftoppm`) — used starting in M4 for scanned PDFs
- **Git**

## Backend Setup (`backend/`)

```bash
cd backend
/opt/homebrew/bin/python3.12 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env
```

Common commands:

```bash
# Run API locally
uvicorn app.main:app --reload --port 8000

# Lint, format check, typecheck, and tests
ruff check .
ruff format --check .
mypy app
pytest

# Regenerate /contracts/openapi.json and /contracts/roadmap_schema.v1.json
python scripts/export_openapi.py
```

Optional dependency extras (`db`, `ai`, `ingestion`) are declared in `backend/pyproject.toml` and will be installed in M3/M4 as those features are implemented.

## Frontend Setup (`frontend/`)

```bash
cd frontend
npm install
cp .env.example .env
```

Common commands:

```bash
npm run dev           # Vite dev server on http://localhost:5173
npm run typecheck     # Strict TypeScript check
npm run lint          # ESLint check
npm run format:check  # Prettier check
npm run test          # Vitest unit tests
npm run build         # Production typecheck + Vite build
```

## Database & RLS (`supabase/`)

Initial schema, strict Row-Level Security policies, and AI provider tracking live in `supabase/migrations/`:

1. [`0001_initial_schema.sql`](../supabase/migrations/0001_initial_schema.sql)
2. [`0002_ai_provider_tracking.sql`](../supabase/migrations/0002_ai_provider_tracking.sql)

Apply them in numeric order to a Supabase project in M3 via the Supabase Dashboard SQL Editor or `npx supabase db push`.

## AI Provider Configuration (`backend/.env`)

- **Primary provider:** `AI_PRIMARY_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.5-flash`
- **Fallback provider:** `AI_FALLBACK_PROVIDER=groq`, `GROQ_API_KEY`, `GROQ_MODEL=llama-3.3-70b-versatile`
- **Retry & timeout controls:** `AI_REQUEST_TIMEOUT_SECONDS=45`, `AI_MAX_RETRIES_PER_PROVIDER=2`, `AI_RETRY_BASE_DELAY_SECONDS=0.5`, `AI_RETRY_MAX_DELAY_SECONDS=8.0`

Both providers share the exact same canonical prompt and Pydantic roadmap schema (`RoadmapDraftOutput`) with deterministic DAG validation.

## Security Checklist

- Never commit `.env` files or API keys.
- Never put Gemini API keys, Groq API keys, or Supabase `service_role` keys in `frontend/` (`VITE_*`).
- Never use `*` in `CORS_ORIGINS`.
