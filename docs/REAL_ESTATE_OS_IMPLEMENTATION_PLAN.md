# REVA Real Estate OS implementation plan

Created 21 December 2026 after inspecting the local Efficiency Tool. This is a plan, not a completion claim.

## Current architecture to reuse

- App: Vite + React + TypeScript at `http://127.0.0.1:1234/` from `C:\Users\Admin\Desktop\AI Project`.
- Auth: Supabase email/password. Private workspace renders only after a session exists.
- Command Center persistence: browser `localStorage`. Not Supabase.
- Email Assistant: existing Supabase mail tables and sync UI. Do not change that flow.
- Local backend: Vite middleware in `server/dead-lead-plugin.ts` and `server/acquisitions-plugin.ts`. Auth is a Bearer token checked with Supabase.
- Automations: Acquisitions Call Analyst V2 and Dead Lead Reactivation V1.2 already have local consoles. Live n8n passes are not verified.
- Five9: local synthetic event store exists. Hosted n8n cannot reach localhost. Five9 is not connected.
- Design: existing `--reva-blue`, `--desk`, `--surface`, `--line`, light and dark themes.

## Persistence decision

Do not create or modify a production Supabase database for this sandbox.

Use a local authenticated repository:

- Store: `.data/reva-os.json`
- API: `/api/reva-os/*`
- Auth: existing signed-in Bearer token
- Isolation: every record is scoped to a client workspace and `sandbox` environment
- Later: the same repository interface can be backed by Supabase after a reviewed migration and explicit approval

Sandbox role switching changes perspective only. It does not replace production sign-in.

## Phases

### Phase 1 — Foundation

- Real Estate OS navigation
- Sandbox banner, client selector, role switcher
- Shared data model and PurchRock plus second fictional client seed
- Calculated overview metrics

### Phase 2 — Collaboration

- Universal Deal ID workspace
- Tasks, messages, approvals, notifications, activity history
- Accountability views
- Simulated clock and escalation defaults

### Phase 3 — Real estate operations

- Lead ingestion, pipeline, underwriting, transaction coordination, documents

### Phase 4 — Automation integration

- Reuse Acquisitions and Dead Lead consoles
- Mock versus connected test modes
- Five9 synthetic events with blocked relay status

### Phase 5 — Configuration and intelligence

- Client configuration, SOP placeholders, proposed AI config for human review
- Executive reporting from recorded data

### Phase 6 — Verification

- Scenarios A–H
- Permission and isolation tests
- Persistence across refresh

## First implementation slice

Implement Phase 1 and the functional Phase 2 collaboration loop first. Other modules may show real seeded records, but unfinished actions must be labeled as not implemented. Do not fake successful automation runs.
