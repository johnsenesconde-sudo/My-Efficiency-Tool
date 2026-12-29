# REVA Real Estate OS architecture

Status: Phase 1, the Phase 2 collaboration engine, and the Client Workspaces configuration center are implemented locally. Signed-in browser verification is still outstanding. Production Supabase tables are not used. Client Workspaces UAT on 22 December 2026 classified the configuration center as FAIL. See `docs/CLIENT_WORKSPACES_UAT.md`.

## Placement

Real Estate OS is a signed-in section inside the existing Efficiency Tool. It does not replace Command Center or Email Assistant.

Client Workspaces is the configuration and onboarding source for each sandbox client. Pipeline, Overview, deal details, and `changeStage` now read the published workflow for each deal through `src/reva-os/workflow.ts`. Stage changes use the deal's `workflowVersion` and the matching Published snapshot. Draft workflow edits do not apply to existing operational deals. Workspaces without a published configuration cannot complete operational stage changes.

## Trust boundary

1. The browser must present the existing Supabase access token.
2. The local Vite backend verifies that token before any sandbox read or write.
3. The Client / VA / CSM switcher is a sandbox perspective. It cannot bypass sign-in.
4. Record listing helpers filter by `clientId` and `environment: sandbox`.
5. `/api/reva-os/isolate` can reject a mismatched client pair after sign-in.
6. `applyAction`, `applyWorkspaceAction`, and `POST /api/reva-os/action` bind writes to `selectedClientId` and reject a crafted `action.clientId`.
7. UI visibility is not authorization. Perspective checks in the engine are demonstration rules only.
8. The saved permissions matrix is evaluated by `src/reva-os/permissions.ts`. Published snapshots win over unapproved draft grants. Role ceilings cannot be exceeded. Unknown permissions are denied.

These sandbox checks are not production-grade multi-tenant authorization. `selectedClientId` is not production identity.

On 23 December 2026, account mode was added on top of this sandbox. After Super Admin bootstrap, Real Estate OS identity comes from the authenticated user id and `.data/reva-accounts.json`. Account-mode `GET /api/reva-os/state` returns only authorized workspace records. Perspective switching is disabled in account mode. Until bootstrap is complete, an unmapped signed-in operator remains in labeled demonstration mode.

## Data

Local file: `.data/reva-os.json`

Store version 2 adds workspace configuration. A version 1 file is migrated on load. If an existing store cannot be read, parsed, or migrated, `loadOsState()` fails closed and does not write seed data over the live file. Seeding is allowed only when the file is missing on first local bootstrap.

On 22 December 2026 the original UAT audit found the live file at version 2 with PurchRock Under Review, `publishedVersion` 1, and Northline Draft. Later the same day a read-only handoff found hash `EDCB7A64E7092978FC1E1642AE0A2F3CDF5CFE41F3146AABE5B8030E9B378683`: PurchRock Draft with `publishedVersion` 1, Northline Under Review with `publishedVersion` null, Cedar Demo Draft and never published, `selectedClientId` `cd`, and deals still on `workflowVersion` 1. The original UAT hash survived refresh and a restart of this Vite server. Later signed-in use changed the live file. Source and the live file win.

Entities: clients, users, memberships, leads, deals, tasks, conversations, messages, documents, approvals, notifications, activities, automations, executions, configurations, workspace configurations, configuration versions, test runs, simulated clock.

Each workspace configuration includes company profile, permissions, business rules, workflow stages, SOPs, document templates, approval matrix, notification rules, integrations, and change history.

Configuration lifecycle: Draft, Under Review, Approved, Published, Archived.

Universal Deal IDs use the pattern `PR-2026-001` for PurchRock demo records. Existing deals keep `workflowVersion` until a CSM performs an explicit migration. The engine has `migrateDealWorkflow`. The deal drawer exposes that CSM action.

## Reusable interfaces

- `workspaceSummaries`
- `configurationCompletion`
- `validateWorkspaceConfig`
- `workspaceReadiness`
- `publishedWorkspaceConfig`
- `workflowStagesForDeal`
- `applicableWorkflowForDeal`
- `evaluateStageTransition`
- `workspacePipelineStages`
- `applicableNotificationConfig`
- `evaluateWorkspaceNotifications`
- `notifyWorkspaceEvent`

Pipeline, Overview, and deal details use these helpers. Client Workspaces uses `workspaceReadiness` to list every missing required onboarding item from persisted configuration. Submit and publish still call `validateWorkspaceConfig`. Underwriting, leads, and document modules were not redesigned in this change.

## Safety

- Lead Generation V2 can import authorized local CSV/XLSX datasets and evaluate published workspace business rules. Live property providers stay disabled. Local discovery schedules are not a production scheduler.
- Canonical Lead Management still starts from sandbox seed leads plus approved local handoffs. Live provider ingest is not enabled.
- No email, SMS, calls, contract execution, or CRM writes
- Mock automation does not call n8n
- Connected tests reuse existing authenticated backend routes
- Lead List Enrichment stores workspace-scoped runs in `.data/lead-enrichment/`. Approved handoff appends new Lead Management records only after review, source-indicated permission, and a human decision. Existing lead IDs and addresses are not overwritten. Restricted contacts are skipped. It does not send outreach.
- Five9 remains not connected unless a live authorized event is verified
- Integration records store mock, disconnected, or authorized-test state only. They do not store credentials.
- SOP text is stored as untrusted content and rendered in a `<pre>` block. Local `.txt` / `.md` upload is implemented. Uploaded contents are never executed. The SOP assistant is a local mock that writes draft proposals only.
- Document Center V2 stores deal files as untrusted local sandbox bytes under `.data/reva-documents/`. Preview and download require authentication and workspace permission. The workspace UI uses independent document rows and a split details panel. Production storage and malware scanning are not implemented.
- Contract Intelligence V1 runs local mock analysis through authenticated `/api/reva-os/documents/analyze`. Findings require human review. Live AI and n8n are not connected.
- Workspace notification timing uses published rules in `src/reva-os/notifications.ts`. `businessHoursOnly`, timezone, operating days, holidays, `reminderIntervalHours`, and supported `escalationRule` text are executed from the simulated clock. Draft rules do not override a published snapshot. Unsupported escalation text is labeled and not executed. Legacy approval escalations still use `configs.escalationHours` and are a separate path. There is no continuously running production scheduler.

## Isolation limits

Sandbox isolation is local file scoping by workspace ID plus membership and permission checks. Account-mode reads and writes are filtered by authenticated membership. Demonstration mode still returns sandbox workspace records to the local operator while bootstrap is incomplete. This is not production-grade Supabase Row Level Security. Signed-in UI remains unverified.
