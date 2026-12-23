-- Proposed account and membership schema for review only.
-- Do not run this against the live Supabase project until approved.
-- Do not drop or alter existing mailbox tables.
-- Do not rerun supabase/migrations/20261217160000_efficiency_n8n.sql.
-- Identity is auth.users.id. Email is not the authoritative key.

create table if not exists public.account_profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete restrict,
  email text not null,
  display_name text not null,
  platform_role text not null check (
    platform_role in ('super_admin', 'csm', 'client_admin', 'client_team_member', 'va')
  ),
  status text not null default 'invitation_pending' check (
    status in ('active', 'invitation_pending', 'suspended')
  ),
  timezone text not null default 'America/New_York',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_memberships (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.account_profiles (id) on delete cascade,
  workspace_id text not null,
  workspace_role text not null check (
    workspace_role in ('super_admin', 'csm', 'client_admin', 'client_team_member', 'va')
  ),
  created_at timestamptz not null default now(),
  unique (account_id, workspace_id)
);

create table if not exists public.workspace_staff_assignments (
  workspace_id text primary key,
  csm_account_ids uuid[] not null default '{}',
  va_account_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.account_permission_overrides (
  account_id uuid not null references public.account_profiles (id) on delete cascade,
  permission text not null check (
    permission in ('command_center', 'email_assistant', 'real_estate_os', 'account_admin', 'integrations')
  ),
  granted boolean not null,
  primary key (account_id, permission)
);

create table if not exists public.account_invitations (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.account_profiles (id) on delete cascade,
  email text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table if not exists public.account_audit_events (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  actor_account_id uuid references public.account_profiles (id),
  actor_auth_user_id uuid,
  target_account_id uuid references public.account_profiles (id),
  workspace_id text,
  action text not null,
  outcome text not null check (outcome in ('allowed', 'denied')),
  detail text not null
);

alter table public.account_profiles enable row level security;
alter table public.workspace_memberships enable row level security;
alter table public.workspace_staff_assignments enable row level security;
alter table public.account_permission_overrides enable row level security;
alter table public.account_invitations enable row level security;
alter table public.account_audit_events enable row level security;

revoke all on public.account_profiles from anon, authenticated;
revoke all on public.workspace_memberships from anon, authenticated;
revoke all on public.workspace_staff_assignments from anon, authenticated;
revoke all on public.account_permission_overrides from anon, authenticated;
revoke all on public.account_invitations from anon, authenticated;
revoke all on public.account_audit_events from anon, authenticated;

-- Browser clients must not read or write these tables directly.
-- A later approved backend with a server-side secret may enforce membership.
-- No policy grants authenticated users table access in this draft.
