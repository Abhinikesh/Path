# ADR 0002: Universal Roadmap Model & User-Edit Protection

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
The platform handles daily routines, learning, academic preparation, software projects, business plans, fitness, travel, and general plans. Forcing every plan into a single rigid structure degrades usability, and future AI reassessment must never overwrite a user's completed work or manual notes.

## Decision
1. Every roadmap pairs a `category` (8 types) with a flexible `planning_mode`:
   - `chronological`
   - `dependency_dag`
   - `milestone_phased`
   - `recurring_cadence`
   - `hybrid`
2. Store traceable source segments (`roadmap_sources.segments`) and link nodes via `source_refs` so nothing important from the raw input is silently discarded.
3. Protect manual edits directly in PostgreSQL (`roadmap_nodes.is_user_edited`, `edited_fields`, `locked_by_user`, `version`, `status_updated_at`) via trigger. Future AI reassessment must emit an explicit `ReassessmentProposal` listing `skipped_protected_fields` and store approved changes in `roadmap_revisions`.
4. Keep the AI pipeline staged and modular (`PipelineState` + `AgentStage` protocol) so extraction, coverage audit, and DAG validation are independently testable before LangGraph orchestration is introduced in M4.

## Consequences
- Daily routines and travel plans render naturally by time/day without forced difficulty tags.
- Completed tasks, user notes, and manually edited fields cannot be silently clobbered by AI updates.
