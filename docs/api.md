# API Contract & Android Integration Notes

- **Base Path:** `/api/v1`
- **Machine-Readable Contracts:**
  - OpenAPI 3.1: [`contracts/openapi.json`](../contracts/openapi.json)
  - Portable Roadmap JSON Schema: [`contracts/roadmap_schema.v1.json`](../contracts/roadmap_schema.v1.json)

## Current M1 Endpoints

| Method | Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Public | Liveness and non-secret capability readiness flags |
| `GET` | `/api/v1/meta/capabilities` | Public | Supported `categories`, `planning_modes`, `node_statuses`, `edge_types`, and `schema_version` |

## Cross-Platform Conventions (Web & Future Kotlin/Compose Android)

- **Authentication:** Supabase Auth JWT passed as `Authorization: Bearer <access_token>`. Backend verifies signatures via `SUPABASE_JWT_SECRET` (HS256) or `SUPABASE_JWKS_URL` (RS256/ES256) and fails closed if unconfigured. Never pass `user_id` from client bodies.
- **Errors:** RFC 7807 `ProblemDetails` (`type`, `title`, `status`, `detail`, `code`, `instance`, `request_id`, `errors`).
- **Pagination:** `CursorPage<T>` (`items`, `next_cursor`, `has_more`) for stable mobile sync.
- **Optimistic Concurrency:** `RoadmapNodeUpdate.expected_version` prevents conflicting offline/multi-device overwrites.
- **Code Generation:** Run `backend/scripts/export_openapi.py` whenever schemas or routes change; feed `contracts/openapi.json` into `openapi-typescript` (web) or `openapi-generator` (Kotlin + Ktor/Retrofit).
