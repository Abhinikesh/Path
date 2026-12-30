# Database Architecture & Security

PathPilot uses **Supabase PostgreSQL** accessed asynchronously from FastAPI via **SQLAlchemy 2.x + `asyncpg`** (`backend/app/db/`).

---

## Ordered Migrations (`supabase/migrations/`)

1. **`0001_initial_schema.sql`** — core universal roadmap schema, enums (8 categories, 5 planning modes), triggers (`set_updated_at`, `handle_new_user`, `protect_node_edits_and_version`, `recalculate_roadmap_progress`), Row-Level Security policies on every table, and private `roadmap-uploads` storage bucket (`{user_id}/*`).
2. **`0002_ai_provider_tracking.sql`** — adds `provider`, `fallback_used`, and `attempt_count` columns to `ai_generation_runs`.
3. **`0003_profile_email.sql`** — adds `email` column to `public.profiles` and updates `handle_new_user()` to idempotently upsert Google OAuth display name, email, and avatar URL.

## Tables Overview

| Table | Purpose |
| :--- | :--- |
| `profiles` | 1:1 mirror of `auth.users` (`id`, `email`, `display_name`, `avatar_url`, `timezone`, `preferences`) |
| `roadmaps` | User-owned roadmaps with `category`, `planning_mode`, `status`, progress counters, and `metadata` |
| `roadmap_sources` | Traceable source documents/text segments (`segments`, `warnings`, `used_ocr`, `storage_path`) |
| `roadmap_phases` | Ordered phases, days, weeks, sprints, or sections |
| `roadmap_nodes` | Tasks, milestones, recurring items, notes, subtasks (`parent_node_id`), and edit-protection metadata |
| `roadmap_edges` | Typed directed dependencies (`prerequisite`, `sequence`, `blocks`, `related`) |
| `node_resources` | Links, documents, books, videos, and notes attached to nodes |
| `roadmap_revisions` | Immutable snapshots & diff summaries for approval/undo/AI reassessment |
| `roadmap_shares` | SHA-256 hashed read-only share tokens with expiry and revocation |
| `ai_generation_runs` | Observability ledger (`provider`, `model`, `fallback_used`, tokens, latency, idempotency key) |

## Connection Pooling & Transactions (`backend/app/db/session.py`)

- `DatabaseManager` lazily creates an `AsyncEngine` with `pool_pre_ping=True`, `pool_size` (`DB_POOL_SIZE`), `max_overflow` (`DB_MAX_OVERFLOW`), and `pool_recycle` (`DB_POOL_RECYCLE_SECONDS`).
- Accepts standard `postgresql://` or `postgres://` URLs and normalizes them to `postgresql+asyncpg://`.
- Multi-step operations run inside explicit transactions (`commit` on success, `rollback` on exception).
- Connection/SQL errors are logged without credentials and mapped to sanitized `503` `ProblemDetails` responses.
- Engine pools are cleanly disposed during FastAPI shutdown (`lifespan`).

## Row-Level Security & Defense in Depth

1. **PostgreSQL RLS:** Every table enables `ROW LEVEL SECURITY` with policies enforcing `auth.uid() = user_id` (or parent roadmap ownership for child tables).
2. **Transaction-local claims:** `DatabaseManager.user_session(user_id, role)` sets `request.jwt.claims` transaction-locally (`set_config(..., true)`) so RLS evaluates `auth.uid()` accurately.
3. **Explicit repository filters:** Every query in `backend/app/db/repositories/` also filters explicitly by the verified `user_id` (`WHERE user_id = :user_id`), returning `404` on foreign IDs so existence is never leaked.
4. **Private Storage:** `roadmap-uploads` bucket restricts read/insert/delete to `(storage.foldername(name))[1] = auth.uid()::text`.
5. **RLS is never disabled.**

## Protected M3 API Endpoints

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/profile/me` | Idempotently initialize/fetch authenticated user's profile |
| `PATCH` | `/api/v1/profile/me` | Update own `display_name`, `timezone`, or `preferences` |
| `GET` | `/api/v1/roadmaps` | List authenticated user's roadmaps |
| `POST` | `/api/v1/roadmaps` | Create a roadmap owned by authenticated user |
| `GET` | `/api/v1/roadmaps/{roadmap_id}` | Fetch owned roadmap (`404` otherwise) |
| `DELETE` | `/api/v1/roadmaps/{roadmap_id}` | Delete owned roadmap (`404` otherwise) |
