-- Proposed Lead Generation V4 schema for review only.
-- Do not run this against the live Supabase project until approved.
-- Existing lead, campaign, and mailbox tables are not altered.

create table if not exists public.lg_jobs (
  id uuid primary key default gen_random_uuid(),
  request_id text not null,
  workspace_id text not null,
  campaign_id text,
  mode text not null,
  status text not null,
  search jsonb not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, request_id)
);

create table if not exists public.lg_search_configs (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null,
  campaign_id text,
  search jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.lg_source_registry (
  id text primary key,
  workspace_id text,
  name text not null,
  status text not null,
  reuse_approval text not null,
  credential_status text not null
);

create table if not exists public.lg_staging_properties (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.lg_jobs (id) on delete cascade,
  workspace_id text not null,
  property_id text not null,
  payload jsonb not null,
  review_status text not null default 'pending',
  unique (workspace_id, property_id)
);

create table if not exists public.lg_exports (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.lg_jobs (id) on delete cascade,
  workspace_id text not null,
  storage_path text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.lg_api_usage (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.lg_jobs (id) on delete cascade,
  workspace_id text not null,
  provider text not null,
  units integer not null default 0,
  paid boolean not null default false
);

alter table public.lg_jobs enable row level security;
alter table public.lg_search_configs enable row level security;
alter table public.lg_source_registry enable row level security;
alter table public.lg_staging_properties enable row level security;
alter table public.lg_exports enable row level security;
alter table public.lg_api_usage enable row level security;

revoke all on public.lg_jobs from anon, authenticated;
revoke all on public.lg_search_configs from anon, authenticated;
revoke all on public.lg_source_registry from anon, authenticated;
revoke all on public.lg_staging_properties from anon, authenticated;
revoke all on public.lg_exports from anon, authenticated;
revoke all on public.lg_api_usage from anon, authenticated;

-- Browser clients must not read these tables directly.
-- A later approved backend enforces workspace membership. Staging rows are not Lead Management records.
