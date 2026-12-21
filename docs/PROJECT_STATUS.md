# Project status

Last verified: 21 December 2026.

This file records current state. It is not a permanent rule file. Permanent rules are in `AGENTS.md`.

## Serving location

- App URL: `http://127.0.0.1:1234/`
- Folder serving port 1234: `C:\Users\Admin\Desktop\AI Project`
- Git branch: `Sandbox`
- Working tree: uncommitted local files. Nothing in this work was committed, pushed, or deployed.

## Implemented

- Supabase email/password sign-in. No public sign-up.
- Command Center navigation: Overview, Automation Projects, Testing Lab, Execution History, Integrations, Documentation, Email Assistant, Settings.
- Ten seeded automation projects with milestone-based progress.
- Project create, edit, archive, card, table, and Kanban views.
- Command Center data saved in browser `localStorage` under `efficiency-command-center:${email}`.
- Dead Lead Reactivation V1.2 testing console: sample data, CSV/XLSX/JSON upload, column mapping, backend run path, and results layout.
- Local Vite backend routes under `/api/dead-lead/` that require a signed-in user token.
- Acquisitions Call Analyst V2.0 local console: sample conversation, custom transcript editor, preview, authorization, results cards, evidence table, raw JSON, and download.
- Local Vite backend routes under `/api/acquisitions/` that require a signed-in user token.
- Local Five9 event store at `.data/five9-events-synthetic.json` and `.data/five9-events-genuine.json`.
- Server-to-server route `POST /api/integrations/five9/events` using `X-REVA-FIVE9-RELAY-KEY`.
- Email Assistant screens: mail overview, Sync Inbox, Action Items, Drafts, Needs Review, All Emails.
- Existing sign-in and Email Assistant were preserved.
- Real Estate OS sandbox section with fictional PurchRock and Northline workspaces, role perspective switching, and a local authenticated store at `.data/reva-os.json`.

## Verified on 21 December 2026

- `http://127.0.0.1:1234/` returned HTTP 200.
- `npm test` passed 26 tests. `npm run build` succeeded.
- Unauthenticated `/api/acquisitions/status` and `/api/acquisitions/analyze` returned 401.
- Local relay POST without the relay key, and with a wrong key, returned 401 and `durable: false`.
- A local synthetic event POST with the configured relay key returned a durable acknowledgment, and an exact duplicate returned the same `event_id` with `duplicate: true`. This does not mean Five9 is connected.
- Dead Lead production webhook GET indicated the POST route is registered. A successful Dead Lead report has not been received.
- Acquisitions V2 production GET checks for `transcript-ready` and `test-event` returned 404 with a message that the workflow must be active. Those webhooks are not registered.
- The V2 export is inactive. Live Five9 gates are false. The relay URL is still `https://your-backend.invalid/api/integrations/five9/events`.

## Not verified

- Signed-in Command Center screens. The available browser session was on the sign-in page.
- Signed-in Real Estate OS screens and the browser collaboration demonstration.
- A successful live Acquisitions or Dead Lead dashboard run.
- A successful Acquisitions dashboard analysis. On 21 December 2026, n8n accepted `N8N_ANALYSIS_KEY` only when it was sent as `X-REVA-REACTIVATION-KEY`. The required header name is `X-REVA-ANALYSIS-KEY`.
- Current live Supabase column names.

## Partial or not implemented

- Genuine Five9 integration is disabled. No transcript worker is implemented.
- n8n cannot reach `http://localhost:1234`. No public tunnel or deployment was created.
- Documentation upload, preview, and download are not connected.
- Workflow-version upload in the project page is not connected.
- Command Center persistence is not in Supabase.
- Eight of the ten projects have no imported workflow export.

## Outstanding blockers

- Dead Lead n8n Header Auth does not currently accept the server-side secret. The n8n credential value must match `N8N_REACTIVATION_KEY` in `.env.local`. Do not print that value.
- Dead Lead V1.2 OpenRouter node does not set a model and has no credential in the export.
- Acquisitions V2 must be imported as a new workflow. Header Auth must use `X-REVA-ANALYSIS-KEY` matching `N8N_ANALYSIS_KEY`. OpenRouter credential is not in the export.
- Five9 is not connected. Administrator access, vendor authentication, subscription type, and real event schemas are unverified.
- The synthetic event relay is blocked until an approved HTTPS backend is reachable from n8n. The local Edge Function and table SQL are prepared and have not been deployed or applied.
- Email write-back functions in `supabase/functions` are local code and must not be deployed until live column names are verified.

## Environment names present

`.env.local` currently contains these names: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `N8N_BASE_URL`, `N8N_DEAD_LEAD_WEBHOOK_MODE`, `N8N_REACTIVATION_KEY`, `N8N_ANALYSIS_KEY`, `N8N_FIVE9_RELAY_KEY`. Values are secrets or private config and are not recorded here.
