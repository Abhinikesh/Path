-- ============================================================================
-- Migration: 0002_ai_provider_tracking.sql
-- Purpose:   Track which AI provider generated each roadmap run and whether
--            automatic fallback occurred (without storing raw documents or keys).
-- ============================================================================

alter table public.ai_generation_runs
  add column if not exists provider text,
  add column if not exists fallback_used boolean not null default false,
  add column if not exists attempt_count integer not null default 1 check (attempt_count >= 1);

create index if not exists idx_ai_runs_provider_created
  on public.ai_generation_runs (provider, created_at desc);
