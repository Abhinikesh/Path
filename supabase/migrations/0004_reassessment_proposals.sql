-- ============================================================================
-- Migration: 0004_reassessment_proposals.sql
-- Purpose:   Persist reviewable AI reassessment proposals with per-change
--            accept/reject decisions and allow 'restore' revision entries.
-- ============================================================================

create table if not exists public.roadmap_reassessment_proposals (
  id uuid primary key default gen_random_uuid(),
  roadmap_id uuid not null references public.roadmaps(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  base_version integer not null check (base_version >= 1),
  status text not null default 'pending' check (status in ('pending', 'applied', 'cancelled')),
  summary text not null,
  instructions text not null,
  provider text not null,
  model text not null,
  fallback_used boolean not null default false,
  changes jsonb not null default '[]'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  applied_revision_number integer,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_reassessment_proposals_roadmap
  on public.roadmap_reassessment_proposals (roadmap_id, created_at desc);

alter table public.roadmap_reassessment_proposals enable row level security;

create policy "reassessment_proposals_all_own" on public.roadmap_reassessment_proposals
  for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.roadmaps r where r.id = roadmap_id and r.user_id = auth.uid())
  );

-- Extend revision reason check to support non-destructive version restores
alter table public.roadmap_revisions
  drop constraint if exists roadmap_revisions_reason_check;

alter table public.roadmap_revisions
  add constraint roadmap_revisions_reason_check
  check (reason in ('initial', 'manual_edit', 'ai_reassess', 'approve', 'restore'));
