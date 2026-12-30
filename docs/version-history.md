# Roadmap Version History

Version history is stored in `public.roadmap_revisions` (append-only snapshots protected by RLS).

- **Tracked reasons:** `initial`, `manual_edit`, `ai_reassess`, `approve`, `restore`.
- **Endpoints:**
  - `GET /api/v1/roadmaps/{roadmap_id}/revisions` — lists revisions newest-first with `diff_summary`.
  - `POST /api/v1/roadmaps/{roadmap_id}/revisions/{revision_number}/restore` — restores roadmap metadata from an earlier snapshot **non-destructively** by appending a new `restore` revision (prior history is never deleted).
- **Concurrency:** Node mutations continue enforcing `expected_version` (`409 version_conflict`) so stale edits never overwrite newer work.
