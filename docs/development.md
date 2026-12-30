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

Initial schema and strict Row-Level Security policies live in [`supabase/migrations/0001_initial_schema.sql`](../supabase/migrations/0001_initial_schema.sql). Apply it to a Supabase project in M3 via the Supabase Dashboard SQL Editor or `npx supabase db push`.

## Security Checklist

- Never commit `.env` files or API keys.
- Never put OpenAI keys or Supabase `service_role` keys in `frontend/` (`VITE_*`).
- Never use `*` in `CORS_ORIGINS`.
