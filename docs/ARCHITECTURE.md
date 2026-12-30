# Architecture

Verified from the local source on 29 December 2026 for Lead Generation V2 wiring, Document Center V2 local file routes, Contract Intelligence V1 mock analysis, and fail-closed Real Estate OS store loading. Earlier architecture notes remain unless a later verified test contradicts them. If this file and the code disagree, the code wins.

## Runtime

- Vite + React + TypeScript app.
- Dev server: `127.0.0.1:1234`, `strictPort: true`.
- Entry: `src/main.tsx` → `src/App.tsx` → signed-in `src/shell/workspace.tsx`.
- Auth client: `src/lib/supabase.ts` using `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
- Account directory: `.data/reva-accounts.json` behind authenticated `/api/accounts/` routes. Proposed Supabase account tables are local review files only.

## Main surfaces

- Command Center: `src/command/`
- Dead Lead console: `src/command/dead-lead-lab.tsx`
- Dead Lead local backend: `server/dead-lead-plugin.ts`, loaded by `vite.config.ts`
- Acquisitions console: `src/command/acquisitions-lab.tsx`
- Acquisitions local backend: `server/acquisitions-plugin.ts` and `server/five9-events.ts`, loaded by `vite.config.ts`
- Email Assistant: `src/shell/workspace.tsx`, `src/shell/use-desk.ts`, `src/shell/use-sync.ts`

## Data flow

### Sign-in

Browser → Supabase Auth. Private workspace renders only after a session exists. After sign-in, the browser loads `/api/accounts/me`. Demonstration mode remains available until Super Admin bootstrap is complete. Account mode uses the authenticated user id and assigned memberships.

Forgot Password uses Supabase `resetPasswordForEmail` with a trusted local redirect. A recovery session opens Reset password and cannot open the private workspace. After `updateUser` succeeds, the app signs out and requires a fresh sign-in. Recovery mail is sent by Supabase Auth, not by the Email Assistant or n8n. Recovery simulation does not send email and does not change passwords. Unauthenticated local password changes are denied.

### Command Center

Browser reads and writes `localStorage` key `efficiency-command-center:${email}`. This is not a Supabase table.

### Dead Lead test

1. Browser sends the user access token to `/api/dead-lead/status`, `/preview`, or `/run`.
2. Vite middleware verifies the token with Supabase Auth.
3. Preview parses CSV, JSON, or XLSX on the server. Spreadsheet formulas and macros are not executed.
4. Run builds a demo or custom JSON payload and POSTs to the approved n8n URL.
5. The backend adds `Content-Type: application/json` and `X-REVA-REACTIVATION-KEY` from `N8N_REACTIVATION_KEY`.
6. The browser never receives that secret.
7. A run is passed only after the report body is validated.

Approved Dead Lead URLs:

- Production: `https://n8n-sen.revaglobal.ai/webhook/dead-lead-reactivation/test`
- Editor test: `https://n8n-sen.revaglobal.ai/webhook-test/dead-lead-reactivation/test`

The server chooses the URL from `N8N_DEAD_LEAD_WEBHOOK_MODE`. The browser cannot supply a webhook URL.

### Acquisitions transcript test

1. Browser sends the user access token to `/api/acquisitions/status` or `/api/acquisitions/analyze`.
2. Vite middleware verifies the token with Supabase Auth.
3. The backend builds a `manual_test` payload with unique IDs and POSTs to the approved V2 transcript URL.
4. The backend adds `Content-Type: application/json` and `X-REVA-ANALYSIS-KEY` from `N8N_ANALYSIS_KEY`.
5. The browser never receives that secret.
6. A run is passed only after the report body, IDs, source, review gates, and supported facts are validated.

Approved Acquisitions URLs:

- Transcript: `https://n8n-sen.revaglobal.ai/webhook/five9/acquisitions/v2/transcript-ready`
- Synthetic event: `https://n8n-sen.revaglobal.ai/webhook/five9/acquisitions/v2/test-event`

The browser cannot supply a webhook URL.

### Five9 event relay

Local development still has `POST /api/integrations/five9/events` on the Vite server. That route requires `X-REVA-FIVE9-RELAY-KEY`, stores the event or recognizes an exact duplicate, and acknowledges only after the write. Synthetic and genuine events stay in separate local files. The signed-in dashboard reads those events from `GET /api/acquisitions/events`.

n8n cannot reach `http://localhost:1234`. The prepared remote receiver is the undeployed Edge Function `five9-events`. After an approved deploy, n8n would call `https://ufjtxivpjywjoxwlfgin.supabase.co/functions/v1/five9-events`. That function is not live. The proposed table `five9_call_events` is not in the live schema. Manual transcript tests do not depend on the relay.

### Email Assistant

Browser → Supabase tables for mail rows, and `sync-start` for Sync Inbox. Those browser requests run only when the signed-in access context grants `email_assistant`. Local function code lives in `supabase/functions`. Those functions are not assumed to be deployed or schema-compatible until verified. Live mailbox RLS remains unverified.

## Local schema caution

`supabase/migrations/20261217160000_efficiency_n8n.sql` and local Edge Functions use names such as `owner_id`, `gmail_thread_id`, `heartbeat_at`, and `completed_at`. Earlier live probes found different live column names. Re-inspect the live schema before any deploy or SQL change.

### Lead List Enrichment

1. Browser sends the user access token to `/api/lead-enrichment/` routes.
2. Vite middleware verifies the token, rejects recovery sessions, and checks workspace membership.
3. Preview parses CSV or multi-sheet XLSX on the server. The backend then sends a JSON `sheets` payload.
4. Mock mode runs the local V2.1 normalize contract. Unknown contact permission stays unknown and is not treated as ambiguous DNC. Connected Test POSTs to the approved n8n path `reva-real-estate-leads/v2`.
5. The backend adds `X-REVA-KEY` from `N8N_LEAD_ENRICHMENT_KEY`. The browser never receives that secret.
6. A run is accepted only after schema version, request ID, review gates, and CSV payload validation.
7. Decoded CSV files are stored under `.data/lead-enrichment/` by workspace.
8. After a designated reviewer approves a row with source-indicated permission, **Add approved leads to Lead Management** appends new Lead Management records for that workspace. Existing lead IDs and addresses are not overwritten. Restricted, unknown-permission, and unapproved rows are skipped. No outreach is sent.

Approved Lead Enrichment URLs are built from `N8N_BASE_URL`:

- Production: `/webhook/reva-real-estate-leads/v2`
- Editor test: `/webhook-test/reva-real-estate-leads/v2`

The server chooses the URL from `N8N_LEAD_ENRICHMENT_WEBHOOK_MODE`. The browser cannot supply a webhook URL.

### Lead Generation Center V4

1. Browser sends the user access token to `/api/lead-generation/` routes.
2. Vite middleware verifies the token, rejects recovery sessions, and checks workspace membership.
3. Local development runs a labeled mock search. Live n8n, Firecrawl, RentCast, and paid calls stay off.
4. Results stay in staging under `.data/lead-generation/`. Demo records cannot be imported as real leads.
5. The V3 workflow export is unchanged. The separate V4 export is `docs/n8n/REVA_Lead_Generation_Center_V4.json`.
6. Demo and generate runs accept only the synthetic demonstration source. A corrupt existing generation index fails closed and is left unchanged.
7. Test Connection is a local simulation. It does not call n8n.

### Real Estate OS

Role-based navigation is defined in `src/accounts/navigation.ts`. The shell reads that registry for module and page visibility, grouped labels, and hash routes such as `#/reva/overview`. Direct hash navigation to a restricted page is denied in the UI. Account-mode `GET /api/reva-os/state` projects authorized workspaces and then removes unauthorized automation, integration, internal-note, and notification-link data. Restricted sandbox and integration actions are rejected by `authorizeOsAction`. Signed-in users can open Real Estate OS from the top navigation. The browser calls `/api/reva-os/state` and `/api/reva-os/action` with the existing access token. Vite middleware verifies that token, then reads or writes `.data/reva-os.json`. `loadOsState()` seeds that file only when it is missing. If the file exists but cannot be read, parsed, migrated, or recognized as sandbox data, the load fails closed, the existing bytes stay unchanged, and the API returns `The Real Estate OS store could not be loaded. The existing file was left unchanged.` Records are fictional and listed by client workspace. The Client / VA / CSM switcher changes sandbox perspective only. Client Workspaces stores each client's configuration in that same local file. Workspace config actions are bound to `selectedClientId` and sandbox membership. A crafted `action.clientId` is rejected. The permissions matrix is evaluated from the active configuration. Deal stage changes use `src/reva-os/workflow.ts` and the deal's published `workflowVersion` snapshot. Unpublished draft workflow changes do not apply to existing operational deals. Notification timing uses `src/reva-os/notifications.ts` and the applicable published notification rules, including business hours, timezone, reminder interval, and supported escalation text. Draft notification rules do not override a published snapshot. `advanceTime` and `evaluateNotifications` evaluate due reminders from the simulated clock. That is sandbox evaluation, not a production scheduler. Legacy approval escalations still use `configs.escalationHours`. Lead Generation discovery now also evaluates applicable workspace business rules through `src/reva-os/lead-generation-v2.ts`. Current rules apply when the workspace is Published or has never been published; otherwise the latest Published snapshot is used. Dataset preview uses authenticated `POST /api/reva-os/dataset-preview`. Mock property adapters perform zero external calls. Local discovery schedules are evaluated from the simulated clock and are not a production scheduler. These are local sandbox controls, not production authorization. Workspace readiness is calculated from persisted configuration by `src/reva-os/workspace-readiness.ts`. Submit and publish still run `validateWorkspaceConfig` on the server and now return every remaining error. Other Real Estate OS tabs have not been redesigned to consume every configuration section yet. SOP Library accepts local `.txt` / `.md` uploads stored as untrusted text. Document Center V2 accepts authenticated PDF, DOCX, and approved image uploads through `/api/reva-os/documents/upload` and serves authorized preview or download through `/api/reva-os/documents/file`, including a previous `version` when one is requested. File bytes stay in `.data/reva-documents/` under generated identifiers. Contract Intelligence V1 analyzes a stored document through authenticated `POST /api/reva-os/documents/analyze`. Extraction and mock analysis run on the server. Live AI and n8n are not called. Submit for review requires Draft. The deal drawer exposes CSM workflow migration. Account mode filters Real Estate OS responses to authorized workspaces and disables perspective switching. Authenticated accounts act as mapped workspace people from `personMappings` in `.data/reva-accounts.json`. Ambiguous legacy matches are reported and are not guessed. Demonstration mode remains labeled until Super Admin bootstrap. Client Workspaces UAT on 22 December 2026 is in `docs/CLIENT_WORKSPACES_UAT.md` and remains FAIL. Account details are in `docs/ACCOUNT_ARCHITECTURE.md`.

## What this architecture does not do

- It does not send email.
- It does not place calls.
- It does not update CRM records.
- It does not store Command Center history in Supabase.
