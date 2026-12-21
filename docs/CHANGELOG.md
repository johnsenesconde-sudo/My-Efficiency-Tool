# Changelog

## 21 December 2026

### Real Estate OS sandbox foundation

- Added a signed-in Real Estate OS section with PurchRock and Northline fictional workspaces.
- Added a local authenticated sandbox store and collaboration engine.
- Did not create Supabase tables, deploy, or change existing Email Assistant or Command Center persistence.

### Five9 event relay preparation

- Prepared an undeployed Supabase Edge Function and a new `five9_call_events` table migration.
- Added a signed-in dashboard list of locally stored events.
- Did not deploy the function, run the SQL, open a tunnel, or change the n8n relay URL.

### Acquisitions Call Analyst V2.0

- Added a local Acquisitions testing console and authenticated backend for the V2 transcript webhook.
- Added a local Five9 event store and relay endpoint. Five9 remains not connected.
- Copied the V2 export to `docs/n8n/` and kept the V1 export.
- Manual transcript testing does not depend on the event relay.
- No public tunnel, deploy, n8n activation, CRM update, or seller contact was performed.

### Documentation audit

- Replaced duplicated In Your Words copies in `AGENTS.md` with permanent engineering rules.
- Pointed `AGENT.md` at `AGENTS.md`.
- Corrected the port 1234 rule so it uses `C:\Users\Admin\Desktop\AI Project`.
- Added `docs/PROJECT_STATUS.md`, `docs/ARCHITECTURE.md`, `docs/AUTOMATION_REGISTRY.md`, `docs/TESTING.md`, and this changelog.
- Marked older status claims in existing docs as historical where they no longer match the source.

No application behavior was changed in this audit.

Verified during the audit:

- Port 1234 returned HTTP 200 from this folder.
- `npm test` passed 18 tests.
- Dead Lead production webhook GET indicated the POST route is registered.

Not verified during the audit:

- Signed-in UI
- A successful live Dead Lead report
- Current live Supabase columns

### Earlier local work recorded for context

These items were implemented locally before this audit. They are listed here so later agents do not treat them as undocumented:

- Command Center shell, project registry, and browser persistence
- Dead Lead V1.2 upload and backend test path
- Dead Lead 403 diagnosis: n8n returned `Authorization data is wrong!`

A live Dead Lead pass was not recorded.
