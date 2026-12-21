-- New table only. Do not run this against the live database until approved.
-- Do not drop or alter existing mailbox tables.
-- Do not rerun supabase/migrations/20261217160000_efficiency_n8n.sql.

create table if not exists public.five9_call_events (
  event_id text primary key,
  source text not null check (source in ('synthetic_test', 'five9_event')),
  kind text not null check (kind in ('synthetic_event', 'cti_event', 'stream_status')),
  call_id text,
  domain_id text,
  subscription_id text,
  query_event text,
  fingerprint text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  unique (source, fingerprint)
);

create index if not exists five9_call_events_source_received_idx
  on public.five9_call_events (source, received_at desc);

alter table public.five9_call_events enable row level security;

revoke all on public.five9_call_events from anon, authenticated;
