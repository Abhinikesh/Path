# PathPilot *(working name)*

> **Universal AI-powered roadmap generation and execution platform.**  
> Transform messy notes, PDFs, syllabuses, PRDs, business plans, routines, and personal goals into structured, interactive, and actionable roadmaps.

> [!NOTE]
> `PathPilot` is a temporary working name. All branding is centralized in configuration (`frontend/src/config/brand.ts` and `APP_NAME` on the backend) and never hardcoded into database schemas, API routes, or domain logic.

---

## Product Vision

Most planning tools force every goal into the same flat to-do list. This platform adapts its planning model to the meaning of the input:

- **Daily routines & travel plans** → chronological ordering, time blocks, and recurring cadences.
- **Software projects** → dependency-based DAG sequencing, milestones, and completion criteria.
- **Academic syllabuses & learning goals** → phased modules, concept prerequisites, and source traceability.
- **Business plans, fitness & general execution** → flexible hybrid hierarchies with explicit assumptions.

Every generated roadmap starts as an **editable draft** with source-coverage warnings so important information from the original input is never silently discarded.

---

## Planned Core Experiences

1. **Split-Screen Landing & Authentication**
   - Brand showcase, value proposition, visual workflow preview, and concise feature highlights.
   - Clean authentication panel with Google OAuth and optional email sign-in.
2. **Unified Roadmap Workspace**
   - **Left Sidebar:** New Roadmap, My Roadmaps, saved roadmap switcher, Settings, and User profile.
   - **Central Workspace:** Roadmap title, automatic progress tracking, **Mind Map** (`@xyflow/react`), **Timeline**, and **List** views synced to the same data model, plus edit, save, share, and export actions.
   - **Right Details Panel:** Selected task details, description, subtasks, prerequisites, notes, resources, schedule/recurrence, and completion status.

---

## Architecture Overview

```text
React + TypeScript + Vite (Vercel)
        │  HTTPS (Bearer JWT, REST JSON + SSE)
        ▼
FastAPI + Pydantic + Multi-Provider AI (Render) ──► Google Gemini (primary) / Groq (fallback)
        │  PyMuPDF / python-docx / Tesseract OCR       (shared schema + DAG validation)
        ▼
Supabase (PostgreSQL + RLS, Auth, Private Storage)
```

Key architectural decisions:
- **Strictly decoupled frontend and backend** communicating over versioned `/api/v1/*` endpoints.
- **Controlled LangGraph workflow** (`ingest → classify → extract → coverage audit → structure → DAG validate/repair → persist draft`).
- **Row-Level Security (RLS)** on every table and user-scoped private Storage paths.
- **Android-ready contracts:** OpenAPI 3.1 exported to `/contracts/openapi.json` so a future native **Kotlin + Jetpack Compose** app shares the same backend and Supabase Auth tokens.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React, TypeScript (strict), Vite, Tailwind CSS, shadcn/ui, Lucide React, React Router, `@xyflow/react`, `@dagrejs/dagre`, TanStack Query, Zod |
| **Backend** | Python 3.12, FastAPI, Pydantic v2 |
| **AI Workflow** | Multi-provider abstraction: **Google Gemini** (primary) + **Groq** (fallback), shared structured-output schema & deterministic DAG validation |
| **Data & Auth** | Supabase (PostgreSQL, Auth with Google OAuth, Storage) |
| **Document Ingestion** | PyMuPDF, `python-docx`, Tesseract OCR + Poppler (`pdftoppm`) |
| **Deployment** | Vercel (frontend), Render (backend Docker service), Supabase (managed) |

---

## Planned Repository Structure

```text
.
├── README.md
├── contracts/          # Exported OpenAPI 3.1 & portable roadmap JSON Schema
├── docs/               # ADRs, API docs, deployment runbooks
├── supabase/           # SQL migrations, RLS policies, local seed
├── frontend/           # React + TypeScript + Vite SPA
└── backend/            # FastAPI + LangGraph + document ingestion service
```

---

## Development Prerequisites

Verified local tooling requirements:
- **Node.js** 22+ and **npm**
- **Python 3.12** (recommended runtime for prebuilt PDF/AI wheels)
- **Tesseract OCR** and **Poppler** (`pdftoppm`) for scanned PDF ingestion
- **Git** (and optionally Docker for containerized backend parity)

Environment variables (never commit real secrets):
- **Frontend (`frontend/.env`):** `VITE_APP_NAME`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL`
- **Backend (`backend/.env`):** `APP_NAME`, `ENVIRONMENT`, `CORS_ORIGINS`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET` (or `SUPABASE_JWKS_URL`), `SUPABASE_JWT_ISSUER`, `DATABASE_URL`, `AI_PRIMARY_PROVIDER` (`gemini`), `AI_FALLBACK_PROVIDER` (`groq`), `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `AI_REQUEST_TIMEOUT_SECONDS`, `AI_MAX_RETRIES_PER_PROVIDER`, `AI_RETRY_BASE_DELAY_SECONDS`, `AI_RETRY_MAX_DELAY_SECONDS`

---

## Security & Quality Principles

- Zero secrets or AI API keys in frontend bundles.
- Verified Supabase JWTs on every protected backend route; never trust client-supplied `user_id`.
- PostgreSQL RLS policies enforcing strict per-user data isolation.
- Upload hardening: magic-byte validation, file size/page caps, DOCX zip-bomb guards, and OCR timeouts.
- Prompt-injection-resistant extraction treating all inputs as untrusted data.
- Tokenized share links stored hashed with expiry and revocation support.
- No hardcoded mock data in production flows; meaningful unit/integration tests for core domain logic.

---

## Development Milestones

1. **M1 — Foundation & Contracts:** Git init, monorepo skeleton, Python 3.12 venv, brand config, `/api/v1/health`, initial SQL schema & RLS migration, OpenAPI export.
2. **M2 — Design System & Landing / Auth UI:** Tokens, shadcn/ui, split-screen landing & sign-in UI, workspace shell.
3. **M3 — Auth, Database & Persistence:** Supabase Auth (Google + email), JWT verification, My Roadmaps CRUD, status/notes persistence.
4. **M4 — Document Ingestion & LangGraph Generator:** Text/PDF/DOCX/OCR pipeline, SSE progress streaming, Draft Review & Approve flow.
5. **M5 — Multi-View Interactive Workspace:** Mind Map (`@xyflow/react`), Timeline, List view, synchronized Right Details Panel.
6. **M6 — Sharing, Export & AI Reassessment:** Share links, Markdown/JSON export, diff-based reassessment, settings.
7. **M7 — Hardening & Launch:** E2E tests, security audit, rate limits/quotas, Vercel + Render + Supabase deployment.

---

## Documentation Index

- **[DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)** — Color tokens (WCAG 2.1 AA verified), typography, spacing, and reusable UI primitives.
- **[docs/development.md](docs/development.md)** — Local setup, lint/test/build commands, and security checklist.
- **[docs/supabase-setup.md](docs/supabase-setup.md)** — Step-by-step Supabase project, migrations, and Google OAuth configuration.
- **[docs/authentication.md](docs/authentication.md)** — Frontend PKCE flow, route guards, and backend JWT verification.
- **[docs/database.md](docs/database.md)** — Async SQLAlchemy 2.x layer, connection pooling, ordered migrations, and RLS.
- **[docs/ai-generation-pipeline.md](docs/ai-generation-pipeline.md)** — 7-stage draft generation pipeline & SSE streaming.
- **[docs/document-ingestion.md](docs/document-ingestion.md)** — PDF/DOCX/TXT/OCR extraction & upload hardening.
- **[docs/planning-engine.md](docs/planning-engine.md)** — Universal categories, planning modes & completeness validation.
- **[docs/ai-provider-configuration.md](docs/ai-provider-configuration.md)** — Gemini (primary) & Groq (fallback) setup and retry rules.
- **[docs/roadmap-sharing.md](docs/roadmap-sharing.md)** — Hashed share links, rate limiting & sanitized public viewer.
- **[docs/roadmap-exports.md](docs/roadmap-exports.md)** — PDF, JSON, CSV (formula-safe), and Markdown exports.
- **[docs/roadmap-reassessment.md](docs/roadmap-reassessment.md)** — Change-aware AI reassessment & user-work preservation.
- **[docs/version-history.md](docs/version-history.md)** — Non-destructive revision snapshots & restore.
- **[docs/api.md](docs/api.md)** — Versioned `/api/v1` API contract and future Android integration notes.
- **[docs/architecture/decisions/](docs/architecture/decisions/)** — Architecture Decision Records (ADRs).
- **[contracts/](contracts/)** — Exported `openapi.json` (OpenAPI 3.1) and `roadmap_schema.v1.json`.

---

## Project Status

**Milestone M6 — Sharing, Export & AI Reassessment (Complete).**  
Ready for review before proceeding to **M7 — Hardening & Production Launch**.
# Path
