# AI-Powered Roadmap Reassessment

Reassessment proposes targeted, reviewable changes to an existing roadmap using the **Gemini-primary / Groq-fallback** provider chain (`backend/app/services/reassessment_service.py`). Changes are **never auto-applied**.

## Workflow

1. `POST /api/v1/roadmaps/{roadmap_id}/reassess` — accepts `instructions` and optional `additional_context`.
2. Backend deterministically enforces user-work preservation (`protect_and_enrich_changes`):
   - **Completed tasks** cannot be silently reopened or removed (flagged with `conflict_warning`).
   - **User notes**, **locked tasks**, and **manually edited fields** (`edited_fields`) are stripped from updates and reported in `skipped_protected_fields`.
3. `PATCH /api/v1/roadmaps/{roadmap_id}/reassess/{proposal_id}/decisions` — accept or reject individual changes.
4. `POST /api/v1/roadmaps/{roadmap_id}/reassess/{proposal_id}/apply` — requires `confirm_destructive: true` if any accepted change removes a task or milestone; applies only accepted items inside one DB transaction and records an `ai_reassess` snapshot in `roadmap_revisions`.
