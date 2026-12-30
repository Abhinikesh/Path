# Secure Roadmap Sharing

- **Endpoints:**
  - `GET /api/v1/roadmaps/{roadmap_id}/shares` (owner)
  - `POST /api/v1/roadmaps/{roadmap_id}/shares` (owner, optional `expires_in_days`)
  - `POST /api/v1/roadmaps/{roadmap_id}/shares/{share_id}/revoke` (owner)
  - `GET /api/v1/public/shares/{share_token}` (public, rate-limited `30 req/min/IP`)
- **Token Security:** CSPRNG opaque token (`secrets.token_urlsafe(32)`). Returned **once** upon creation. Only its **SHA-256 hex digest** is persisted in `public.roadmap_shares.token_hash`.
- **Sanitized Public Projection:** `build_public_roadmap_view()` maps internal UUIDs to positional IDs (`phase-1`, `task-1`) and strips owner email, owner ID, internal roadmap ID, private notes, source documents, `source_refs`, edit-protection history, and AI provider metadata.
- **Read-Only Viewer:** `/shared/:token` requires no account and provides no mutation controls. Revoked or expired tokens return HTTP `404`.
