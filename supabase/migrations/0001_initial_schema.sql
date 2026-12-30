-- ============================================================================
-- Migration: 0001_initial_schema.sql
-- Purpose:   Initial universal roadmap schema, progress calculation trigger,
--            user-edit protection metadata, and strict Row-Level Security.
-- Brand:     Strictly brand-agnostic table and column names.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Domain Enums
-- ----------------------------------------------------------------------------
create type public.roadmap_category as enum (
  'daily_routine',
  'learning',
  'academic',
  'software_project',
  'business_plan',
  'fitness_wellness',
  'travel',
  'general'
);

create type public.planning_mode as enum (
  'chronological',
  'dependency_dag',
  'milestone_phased',
  'recurring_cadence',
  'hybrid'
);

create type public.roadmap_status as enum ('draft', 'active', 'archived');
create type public.phase_type as enum ('phase', 'day', 'week', 'sprint', 'section');
create type public.node_type as enum ('task', 'milestone', 'recurring', 'note');
create type public.node_status as enum ('todo', 'in_progress', 'completed', 'skipped');
create type public.node_difficulty as enum ('easy', 'medium', 'hard');
create type public.edge_type as enum ('prerequisite', 'sequence', 'blocks', 'related');
create type public.resource_type as enum ('link', 'document', 'book', 'video', 'note');
create type public.source_type as enum ('text', 'pdf', 'docx');
create type public.generation_run_type as enum ('generate', 'reassess');
create type public.generation_run_status as enum ('queued', 'running', 'completed', 'failed');

-- ----------------------------------------------------------------------------
-- Shared Utility Triggers
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------

-- 1. Profiles (1:1 mirror of auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  timezone text not null default 'UTC',
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Roadmaps
create table public.roadmaps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text check (description is null or char_length(description) <= 2000),
  category public.roadmap_category not null default 'general',
  planning_mode public.planning_mode not null default 'hybrid',
  status public.roadmap_status not null default 'draft',
  total_nodes integer not null default 0 check (total_nodes >= 0),
  completed_nodes integer not null default 0 check (completed_nodes >= 0),
  skipped_nodes integer not null default 0 check (skipped_nodes >= 0),
  in_progress_nodes integer not null default 0 check (in_progress_nodes >= 0),
  progress_pct numeric(5, 2) not null default 0.00 check (progress_pct between 0 and 100),
  estimated_minutes integer check (estimated_minutes is null or estimated_minutes >= 0),
  schema_version integer not null default 1 check (schema_version >= 1),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_roadmaps_user_updated on public.roadmaps (user_id, updated_at desc);
create index idx_roadmaps_user_status on public.roadmaps (user_id, status);

create trigger trg_roadmaps_updated_at
  before update on public.roadmaps
  for each row execute function public.set_updated_at();

-- 3. Roadmap Sources (original inputs + traceable segments; never silently discarded)
create table public.roadmap_sources (
  id uuid primary key default gen_random_uuid(),
  roadmap_id uuid not null references public.roadmaps(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  source_type public.source_type not null,
  original_filename text,
  storage_path text,
  mime_type text,
  sha256_hash text,
  used_ocr boolean not null default false,
  page_count integer check (page_count is null or page_count >= 1),
  raw_text text,
  segments jsonb not null default '[]'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_roadmap_sources_roadmap on public.roadmap_sources (roadmap_id);

-- 4. Roadmap Phases (ordered sections, days, weeks, or sprints)
create table public.roadmap_phases (
  id uuid primary key default gen_random_uuid(),
  roadmap_id uuid not null references public.roadmaps(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 180),
  description text check (description is null or char_length(description) <= 1500),
  phase_type public.phase_type not null default 'phase',
  sort_order integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_roadmap_phases_order on public.roadmap_phases (roadmap_id, sort_order);

create trigger trg_roadmap_phases_updated_at
  before update on public.roadmap_phases
  for each row execute function public.set_updated_at();

-- 5. Roadmap Nodes (tasks, milestones, recurring habits, notes; supports subtasks)
--    Includes explicit user-edit protection metadata so AI reassessment never
--    silently overwrites completed tasks, notes, or manually edited fields.
create table public.roadmap_nodes (
  id uuid primary key default gen_random_uuid(),
  roadmap_id uuid not null references public.roadmaps(id) on delete cascade,
  phase_id uuid references public.roadmap_phases(id) on delete set null,
  parent_node_id uuid references public.roadmap_nodes(id) on delete cascade,
  node_type public.node_type not null default 'task',
  title text not null check (char_length(trim(title)) between 1 and 240),
  description text check (description is null or char_length(description) <= 4000),
  completion_criteria text check (completion_criteria is null or char_length(completion_criteria) <= 1500),
  difficulty public.node_difficulty,
  estimated_minutes integer check (estimated_minutes is null or estimated_minutes between 1 and 100000),
  recurrence_rule text check (recurrence_rule is null or char_length(recurrence_rule) <= 256),
  day_offset integer check (day_offset is null or day_offset >= 0),
  time_of_day text check (time_of_day is null or time_of_day ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  status public.node_status not null default 'todo',
  notes text check (notes is null or char_length(notes) <= 10000),
  sort_order integer not null default 0,
  position_x double precision,
  position_y double precision,
  source_refs jsonb not null default '[]'::jsonb,
  is_user_edited boolean not null default false,
  edited_fields text[] not null default '{}'::text[],
  locked_by_user boolean not null default false,
  version integer not null default 1 check (version >= 1),
  status_updated_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint chk_node_not_own_parent check (parent_node_id is null or parent_node_id <> id)
);

create index idx_roadmap_nodes_roadmap_order on public.roadmap_nodes (roadmap_id, sort_order);
create index idx_roadmap_nodes_parent on public.roadmap_nodes (parent_node_id) where parent_node_id is not null;
create index idx_roadmap_nodes_status on public.roadmap_nodes (roadmap_id, status);

create or replace function public.protect_node_edits_and_version()
returns trigger
language plpgsql
as $$
declare
  tracked text[] := array[]::text[];
begin
  if new.title is distinct from old.title then tracked := array_append(tracked, 'title'); end if;
  if new.description is distinct from old.description then tracked := array_append(tracked, 'description'); end if;
  if new.completion_criteria is distinct from old.completion_criteria then tracked := array_append(tracked, 'completion_criteria'); end if;
  if new.notes is distinct from old.notes then tracked := array_append(tracked, 'notes'); end if;
  if new.status is distinct from old.status then
    tracked := array_append(tracked, 'status');
    new.status_updated_at := timezone('utc', now());
  end if;
  if new.difficulty is distinct from old.difficulty then tracked := array_append(tracked, 'difficulty'); end if;
  if new.estimated_minutes is distinct from old.estimated_minutes then tracked := array_append(tracked, 'estimated_minutes'); end if;
  if new.recurrence_rule is distinct from old.recurrence_rule then tracked := array_append(tracked, 'recurrence_rule'); end if;
  if new.day_offset is distinct from old.day_offset then tracked := array_append(tracked, 'day_offset'); end if;
  if new.time_of_day is distinct from old.time_of_day then tracked := array_append(tracked, 'time_of_day'); end if;
  if new.position_x is distinct from old.position_x then tracked := array_append(tracked, 'position_x'); end if;
  if new.position_y is distinct from old.position_y then tracked := array_append(tracked, 'position_y'); end if;

  if array_length(tracked, 1) > 0 then
    new.is_user_edited := true;
    new.edited_fields := (
      select array_agg(distinct f order by f)
      from unnest(coalesce(old.edited_fields, '{}'::text[]) || tracked) as f
    );
  end if;

  new.version := old.version + 1;
  new.updated_at := timezone('utc', now());
  return new;
end;
$$;

create trigger trg_roadmap_nodes_protect_edits
  before update on public.roadmap_nodes
  for each row execute function public.protect_node_edits_and_version();

-- Automatic atomic roadmap progress recalculation (excludes skipped nodes from denominator)
create or replace function public.recalculate_roadmap_progress()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_roadmap_id uuid;
  v_total integer;
  v_completed integer;
  v_skipped integer;
  v_in_progress integer;
  v_actionable integer;
  v_pct numeric(5, 2);
begin
  target_roadmap_id := coalesce(new.roadmap_id, old.roadmap_id);

  select
    count(*),
    count(*) filter (where status = 'completed'),
    count(*) filter (where status = 'skipped'),
    count(*) filter (where status = 'in_progress')
  into v_total, v_completed, v_skipped, v_in_progress
  from public.roadmap_nodes
  where roadmap_id = target_roadmap_id;

  v_actionable := v_total - v_skipped;
  v_pct := case when v_actionable <= 0 then 0.00 else round((v_completed::numeric / v_actionable::numeric) * 100, 2) end;

  update public.roadmaps
  set
    total_nodes = v_total,
    completed_nodes = v_completed,
    skipped_nodes = v_skipped,
    in_progress_nodes = v_in_progress,
    progress_pct = v_pct,
    updated_at = timezone('utc', now())
  where id = target_roadmap_id;

  return null;
end;
$$;

create trigger trg_roadmap_nodes_progress
  after insert or update of status, roadmap_id or delete on public.roadmap_nodes
  for each row execute function public.recalculate_roadmap_progress();

-- 6. Roadmap Edges (typed directed connections)
create table public.roadmap_edges (
  id uuid primary key default gen_random_uuid(),
  roadmap_id uuid not null references public.roadmaps(id) on delete cascade,
  source_node_id uuid not null references public.roadmap_nodes(id) on delete cascade,
  target_node_id uuid not null references public.roadmap_nodes(id) on delete cascade,
  edge_type public.edge_type not null default 'prerequisite',
  created_at timestamptz not null default timezone('utc', now()),
  constraint chk_edge_not_self_loop check (source_node_id <> target_node_id),
  constraint uq_roadmap_edge unique (source_node_id, target_node_id, edge_type)
);

create index idx_roadmap_edges_roadmap on public.roadmap_edges (roadmap_id);

-- 7. Node Resources
create table public.node_resources (
  id uuid primary key default gen_random_uuid(),
  node_id uuid not null references public.roadmap_nodes(id) on delete cascade,
  resource_type public.resource_type not null default 'link',
  title text not null check (char_length(trim(title)) between 1 and 240),
  url text,
  description text check (description is null or char_length(description) <= 1000),
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_node_resources_node on public.node_resources (node_id, sort_order);

-- 8. Roadmap Revisions (immutable snapshots & diff summaries for AI reassessment/undo)
create table public.roadmap_revisions (
  id uuid primary key default gen_random_uuid(),
  roadmap_id uuid not null references public.roadmaps(id) on delete cascade,
  revision_number integer not null check (revision_number >= 1),
  reason text not null check (reason in ('initial', 'manual_edit', 'ai_reassess', 'approve')),
  snapshot jsonb not null,
  diff_summary jsonb not null default '{}'::jsonb,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  constraint uq_roadmap_revision unique (roadmap_id, revision_number)
);

-- 9. Roadmap Shares (hashed tokens only; raw token shown once upon creation)
create table public.roadmap_shares (
  id uuid primary key default gen_random_uuid(),
  roadmap_id uuid not null references public.roadmaps(id) on delete cascade,
  token_hash text not null unique,
  permission text not null default 'read' check (permission in ('read')),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_roadmap_shares_roadmap on public.roadmap_shares (roadmap_id);

-- 10. AI Generation Runs (ledger for observability, rate limits, and idempotency)
create table public.ai_generation_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  roadmap_id uuid references public.roadmaps(id) on delete set null,
  run_type public.generation_run_type not null,
  status public.generation_run_status not null default 'queued',
  current_stage text,
  model text,
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  error_code text,
  error_message text,
  idempotency_key text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_generation_idempotency unique (user_id, idempotency_key)
);

create index idx_ai_runs_user_created on public.ai_generation_runs (user_id, created_at desc);

create trigger trg_ai_runs_updated_at
  before update on public.ai_generation_runs
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Row-Level Security (Strict Per-User Data Isolation)
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.roadmaps enable row level security;
alter table public.roadmap_sources enable row level security;
alter table public.roadmap_phases enable row level security;
alter table public.roadmap_nodes enable row level security;
alter table public.roadmap_edges enable row level security;
alter table public.node_resources enable row level security;
alter table public.roadmap_revisions enable row level security;
alter table public.roadmap_shares enable row level security;
alter table public.ai_generation_runs enable row level security;

-- Profiles
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Roadmaps
create policy "roadmaps_select_own" on public.roadmaps
  for select using (auth.uid() = user_id);
create policy "roadmaps_insert_own" on public.roadmaps
  for insert with check (auth.uid() = user_id);
create policy "roadmaps_update_own" on public.roadmaps
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "roadmaps_delete_own" on public.roadmaps
  for delete using (auth.uid() = user_id);

-- Roadmap Sources
create policy "sources_select_own" on public.roadmap_sources
  for select using (auth.uid() = user_id);
create policy "sources_insert_own" on public.roadmap_sources
  for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.roadmaps r
      where r.id = roadmap_id and r.user_id = auth.uid()
    )
  );
create policy "sources_delete_own" on public.roadmap_sources
  for delete using (auth.uid() = user_id);

-- Roadmap Phases
create policy "phases_all_own" on public.roadmap_phases
  for all
  using (exists (select 1 from public.roadmaps r where r.id = roadmap_id and r.user_id = auth.uid()))
  with check (exists (select 1 from public.roadmaps r where r.id = roadmap_id and r.user_id = auth.uid()));

-- Roadmap Nodes
create policy "nodes_all_own" on public.roadmap_nodes
  for all
  using (exists (select 1 from public.roadmaps r where r.id = roadmap_id and r.user_id = auth.uid()))
  with check (exists (select 1 from public.roadmaps r where r.id = roadmap_id and r.user_id = auth.uid()));

-- Roadmap Edges
create policy "edges_all_own" on public.roadmap_edges
  for all
  using (exists (select 1 from public.roadmaps r where r.id = roadmap_id and r.user_id = auth.uid()))
  with check (exists (select 1 from public.roadmaps r where r.id = roadmap_id and r.user_id = auth.uid()));

-- Node Resources
create policy "resources_all_own" on public.node_resources
  for all
  using (
    exists (
      select 1
      from public.roadmap_nodes n
      join public.roadmaps r on r.id = n.roadmap_id
      where n.id = node_id and r.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.roadmap_nodes n
      join public.roadmaps r on r.id = n.roadmap_id
      where n.id = node_id and r.user_id = auth.uid()
    )
  );

-- Roadmap Revisions (append-only for users via select + insert)
create policy "revisions_select_own" on public.roadmap_revisions
  for select
  using (exists (select 1 from public.roadmaps r where r.id = roadmap_id and r.user_id = auth.uid()));
create policy "revisions_insert_own" on public.roadmap_revisions
  for insert
  with check (
    auth.uid() = created_by
    and exists (select 1 from public.roadmaps r where r.id = roadmap_id and r.user_id = auth.uid())
  );

-- Roadmap Shares (owner manages; public resolution happens via backend service query checking hash/expiry/revocation)
create policy "shares_all_own" on public.roadmap_shares
  for all
  using (exists (select 1 from public.roadmaps r where r.id = roadmap_id and r.user_id = auth.uid()))
  with check (
    auth.uid() = created_by
    and exists (select 1 from public.roadmaps r where r.id = roadmap_id and r.user_id = auth.uid())
  );

-- AI Generation Runs (users can read their own runs; mutations performed by authenticated backend)
create policy "ai_runs_select_own" on public.ai_generation_runs
  for select using (auth.uid() = user_id);
create policy "ai_runs_insert_own" on public.ai_generation_runs
  for insert with check (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- Private Storage Bucket Policy (roadmap-uploads: {user_id}/{roadmap_id}/*)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'roadmap-uploads',
  'roadmap-uploads',
  false,
  20971520,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'text/markdown'
  ]
)
on conflict (id) do nothing;

create policy "uploads_select_own_prefix" on storage.objects
  for select
  using (bucket_id = 'roadmap-uploads' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "uploads_insert_own_prefix" on storage.objects
  for insert
  with check (bucket_id = 'roadmap-uploads' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "uploads_delete_own_prefix" on storage.objects
  for delete
  using (bucket_id = 'roadmap-uploads' and (storage.foldername(name))[1] = auth.uid()::text);
