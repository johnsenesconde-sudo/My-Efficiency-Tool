-- The live project already has these tables, including task_states.
-- Do not run this file again. Do not drop the existing tables.
-- The browser uses the publishable key and can only read its own rows.
-- n8n writes go through Edge Functions with the service-role key, which bypasses these policies.

create extension if not exists pgcrypto;

create table if not exists public.mailboxes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  address text not null,
  connected boolean not null default false,
  last_successful_sync_at timestamptz,
  created_at timestamptz not null default now(),
  unique (owner_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  mailbox_id uuid not null references public.mailboxes (id) on delete cascade,
  gmail_message_id text not null,
  gmail_thread_id text not null,
  subject text,
  sender_name text,
  sender_email text,
  received_at timestamptz,
  labels text[] not null default '{}',
  priority text,
  action_type text,
  requires_attention boolean not null default false,
  request_summary text,
  request_quote text,
  deadline_text text,
  deadline_normalized_at timestamptz,
  deadline_confirmed boolean,
  draft_status text,
  draft_exists boolean not null default false,
  draft_id text,
  draft_preview text,
  draft_verified_at timestamptz,
  review_required boolean not null default false,
  review_reason text,
  body_text text,
  observed_at timestamptz,
  unique (mailbox_id, gmail_message_id)
);

create table if not exists public.action_items (
  id uuid primary key default gen_random_uuid(),
  mailbox_id uuid not null references public.mailboxes (id) on delete cascade,
  gmail_thread_id text not null,
  sender_name text,
  sender_email text,
  request_summary text,
  request_quote text,
  deadline_text text,
  priority text,
  labels text[] not null default '{}',
  draft_status text,
  draft_exists boolean not null default false,
  draft_id text,
  review_required boolean not null default false,
  review_reason text,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (mailbox_id, gmail_thread_id)
);

create table if not exists public.task_statuses (
  id uuid primary key default gen_random_uuid(),
  mailbox_id uuid not null references public.mailboxes (id) on delete cascade,
  gmail_thread_id text not null,
  status text not null default 'Pending' check (
    status in ('Pending', 'In Progress', 'Waiting', 'Completed', 'Dismissed')
  ),
  updated_at timestamptz not null default now(),
  unique (mailbox_id, gmail_thread_id)
);

create table if not exists public.personal_notes (
  id uuid primary key default gen_random_uuid(),
  mailbox_id uuid not null references public.mailboxes (id) on delete cascade,
  gmail_thread_id text not null,
  body text not null default '',
  updated_at timestamptz not null default now(),
  unique (mailbox_id, gmail_thread_id)
);

create table if not exists public.sync_runs (
  id uuid primary key,
  mailbox_id uuid not null references public.mailboxes (id) on delete cascade,
  status text not null,
  stage text,
  mode text not null,
  snapshot_complete boolean not null default false,
  error text,
  counts jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  heartbeat_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.sync_events (
  id uuid primary key default gen_random_uuid(),
  sync_run_id uuid not null references public.sync_runs (id) on delete cascade,
  event_id text not null,
  sequence integer not null,
  status text not null,
  stage text,
  counts jsonb not null default '{}'::jsonb,
  reported_at timestamptz not null default now(),
  unique (sync_run_id, event_id)
);

create table if not exists public.ingest_batches (
  sync_run_id uuid not null references public.sync_runs (id) on delete cascade,
  batch_id text not null,
  created_at timestamptz not null default now(),
  primary key (sync_run_id, batch_id)
);

alter table public.mailboxes enable row level security;
alter table public.messages enable row level security;
alter table public.action_items enable row level security;
alter table public.task_statuses enable row level security;
alter table public.personal_notes enable row level security;
alter table public.sync_runs enable row level security;
alter table public.sync_events enable row level security;
alter table public.ingest_batches enable row level security;

create or replace function public.owns_mailbox(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.mailboxes
    where id = target and owner_id = auth.uid()
  );
$$;

revoke all on function public.owns_mailbox(uuid) from public;
grant execute on function public.owns_mailbox(uuid) to authenticated;

drop policy if exists mailboxes_select on public.mailboxes;
drop policy if exists mailboxes_insert on public.mailboxes;
drop policy if exists mailboxes_update on public.mailboxes;
create policy mailboxes_select on public.mailboxes for select to authenticated using (owner_id = auth.uid());
create policy mailboxes_insert on public.mailboxes for insert to authenticated with check (owner_id = auth.uid());
create policy mailboxes_update on public.mailboxes for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated using (public.owns_mailbox(mailbox_id));

drop policy if exists action_items_select on public.action_items;
create policy action_items_select on public.action_items for select to authenticated using (public.owns_mailbox(mailbox_id));

drop policy if exists task_statuses_all on public.task_statuses;
create policy task_statuses_all on public.task_statuses for all to authenticated
  using (public.owns_mailbox(mailbox_id))
  with check (public.owns_mailbox(mailbox_id));

drop policy if exists personal_notes_all on public.personal_notes;
create policy personal_notes_all on public.personal_notes for all to authenticated
  using (public.owns_mailbox(mailbox_id))
  with check (public.owns_mailbox(mailbox_id));

drop policy if exists sync_runs_select on public.sync_runs;
create policy sync_runs_select on public.sync_runs for select to authenticated using (public.owns_mailbox(mailbox_id));

drop policy if exists sync_events_select on public.sync_events;
create policy sync_events_select on public.sync_events for select to authenticated using (
  exists (
    select 1 from public.sync_runs run
    where run.id = sync_run_id and public.owns_mailbox(run.mailbox_id)
  )
);

revoke all on public.mailboxes from anon;
revoke all on public.messages from anon;
revoke all on public.action_items from anon;
revoke all on public.task_statuses from anon;
revoke all on public.personal_notes from anon;
revoke all on public.sync_runs from anon;
revoke all on public.sync_events from anon;
revoke all on public.ingest_batches from anon;

grant select, insert, update on public.mailboxes to authenticated;
grant select on public.messages to authenticated;
grant select on public.action_items to authenticated;
grant select, insert, update on public.task_statuses to authenticated;
grant select, insert, update on public.personal_notes to authenticated;
grant select on public.sync_runs to authenticated;
grant select on public.sync_events to authenticated;
