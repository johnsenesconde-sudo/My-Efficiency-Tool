# ChatGPT handoff pack

Copy everything below this line into a new ChatGPT session. It contains no secret values.

---

You are continuing work on the Efficiency Tool / REVA Real Estate OS project. Read this entire handoff before proposing changes. Do not invent APIs, tables, credentials, webhook results, or test outcomes. If a fact is marked unverified, keep it unverified. If a document conflicts with current source code or a verified test, the source code and verified test win.

This pack was updated on 22 December 2026 late afternoon after the Client Workspaces re-audit. Previous packs are stale where they said the current suite was 66, 79, 89, 103, 104, 108, 120, 139, or 149 tests, where they said SOP file upload was not implemented, where they said submit from Published did not require a new Draft version, where they said migrate UI did not exist, where they said `submitConfigReview` returns only `errors[0]`, where they said workspace `businessHoursOnly`, `reminderIntervalHours`, and `escalationRule` were stored and not executed, where they said `changeStage` ignored workspace stage requirements, where they described the live store as `selectedClientId` `purchrock` or `northline`, where they said the live hash was `90A1FC8D0A6ECD0D7388471A7D759AA3AB626E54A3A5BCE91A896211F6B9745B` or `EDCB7A64E7092978FC1E1642AE0A2F3CDF5CFE41F3146AABE5B8030E9B378683`, or where they said the live store still contained only PurchRock and Northline. The current live store hash is `7EAF12B9C6503B9A4007ED719C11D68B461632004DBF316AB65A96DFE0EF51AF`. Current `selectedClientId` is `cd` (Cedar Demo). Cedar Demo is Published version 1. Live task `T-7yw69s` is `Completed`. The only remaining pending review is `T-dkz03v`. Live task `T-wjp05c` is `Assigned`. Client Workspaces UAT remains **FAIL**. The user manually validated the Client–VA–CSM collaboration lifecycle. That is distinct from independently automated browser testing. Signed-in Client Workspaces UI was not verified. The agent browser showed Sign in.

## 1. What this product is

This is a local Vite + React + TypeScript web app named Efficiency (`package.json` name `efficiency`, version `0.0.0`). It is a signed-in operations tool with:

- Supabase email/password sign-in. No public sign-up.
- Command Center for automation projects.
- Dead Lead Reactivation V1.2 testing console.
- Acquisitions Call Analyst V2.0 testing console.
- Email Assistant for mailbox review and unsent drafts.
- Real Estate OS sandbox, including Client Workspaces.

What it is not:

- It is not a production multi-tenant Real Estate OS.
- It is not a live n8n, Five9, Podio, Smarter Contact, or Google Drive operations system.
- It is not an email sender. The app must never send email. Drafts remain unsent.
- Client Workspaces is a local sandbox configuration center. It is not production authorization.
- Command Center data is browser `localStorage`, not Supabase.
- Real Estate OS sandbox data is `.data/reva-os.json`, not Supabase.
- Client / VA / CSM switching is a demonstration perspective. It does not replace sign-in.

## 2. Mandatory folders, URL, and branch

- Work only in `C:\Users\Admin\Desktop\AI Project`.
- Do not start, edit, or deploy from `C:\Users\Admin\efficiency`. That is a different folder.
- App URL: `http://127.0.0.1:1234/`
- Vite config: host `127.0.0.1`, port `1234`, `strictPort: true`
- Git branch: `Sandbox`
- Working tree on 22 December 2026 late afternoon: dirty and uncommitted. Do not commit, push, merge, or deploy unless the user explicitly asks.

Confirm the process listening on port 1234 belongs to `C:\Users\Admin\Desktop\AI Project` before editing or restarting the server.

Verified on 22 December 2026, this handoff pass:

- Port 1234 Listen owner: PID 12232, `node.exe` running Vite from `C:\Users\Admin\Desktop\AI Project\node_modules\vite\bin\vite.js --host 127.0.0.1 --port 1234 --strictPort`
- Homepage `http://127.0.0.1:1234/` returned HTTP 200 before and after tests, lint, build, and unauthenticated API probes
- Current branch: `Sandbox`
- Last commits: `95c86f3` Add the Real Estate OS sandbox files to Sandbox; `46596f4` Add the local efficiency app to the Sandbox branch; `d2f44ba` Initial commit
- Agent browser snapshot at `http://127.0.0.1:1234/` showed the Sign in page. Signed-in UI is unavailable in the agent browser. No credentials were invented. The user is signed in in their own browser for a manual notification walkthrough; this pass could not observe that session.

Dirty tree summary at this handoff:

Modified:

- `AGENT.md`, `AGENTS.md`
- `docs/ARCHITECTURE.md`, `docs/CHANGELOG.md`, `docs/CLIENT_ONBOARDING_REQUIREMENTS.md`, `docs/IMPLEMENTATION_PROGRESS.md`, `docs/PROJECT_STATUS.md`, `docs/REAL_ESTATE_OS_ARCHITECTURE.md`, `docs/REAL_ESTATE_OS_TEST_SCENARIOS.md`, `docs/REQUIREMENTS_TRACEABILITY.md`, `docs/TESTING.md`
- `index.html`, `package.json`
- `server/reva-os-plugin.ts`, `server/reva-os-store.ts`
- `src/App.tsx`, `src/index.css`, `src/main.tsx`, `src/theme.tsx`
- `src/reva-os/engine.ts`, `src/reva-os/reva-os.tsx`, `src/reva-os/seed.ts`, `src/reva-os/types.ts`
- `src/shell/workspace.tsx`
- `tests/reva-os.test.ts`

Untracked:

- `.cursor/skills/in-your-own-words/`
- `docs/CHATGPT_HANDOFF.md`, `docs/CLIENT_WORKSPACES_UAT.md`, `docs/DESIGN_SYSTEM.md`
- `src/reva-os/migrate.ts`, `src/reva-os/os-overview.tsx`, `src/reva-os/os-toolbar.tsx`, `src/reva-os/workspace-config.ts`, `src/reva-os/workspace-defaults.ts`, `src/reva-os/workspaces.tsx`, `src/reva-os/collaboration.ts`, `src/reva-os/permissions.ts`, `src/reva-os/workflow.ts`, `src/reva-os/notifications.ts`
- `src/shell/app-frame.tsx`, `src/shell/navigation.ts`
- `supabase/.temp/`
- `tests/reva-os-tasks.test.ts`, `tests/reva-os-workspaces.test.ts`, `tests/reva-os-review.test.ts`, `tests/reva-os-feedback.test.ts`, `tests/reva-os-permissions.test.ts`, `tests/reva-os-workflow.test.ts`, `tests/reva-os-notifications.test.ts`

The maintained In Your Words skill used by `AGENTS.md` is `.cursor/skills/in-your-words/SKILL.md`. An untracked `.cursor/skills/in-your-own-words/` folder is also present. Do not treat chat history as a substitute for source or `docs/`.

## 3. Local-only and approval rules

Permanent rules: `AGENTS.md`. `AGENT.md` points to `AGENTS.md`. Current status lives in `docs/`.

Do not do any of the following without explicit user approval:

- Push, merge, or publish to GitHub
- Deploy the app, Edge Functions, or n8n workflows
- Activate or overwrite a live n8n workflow
- Run SQL that changes a live database
- Delete data
- Trigger a live inbox scan or other live automation
- Send communications, initiate calls, or modify CRM records

Also:

- Keep secrets in server-side environment files. Never put them in frontend code, `VITE_` variables, docs, screenshots, or chat.
- Do not print secret values. Name the file and variable only.
- Do not invent credentials to sign in.
- Require authentication for private pages and backend operations.
- Route automation execution through the authenticated backend. Do not call n8n from the browser with a secret.
- Use a fixed registry of approved automation endpoints. Do not accept arbitrary webhook URLs from the browser.
- Missing or unknown contact permission is not approval.
- An HTTP 200 or 202 is not a passed automation test. Validate the returned body.
- `partial_review_required` is partial, not passed.
- Never overwrite a working n8n workflow. Import a new version beside it.
- Do not run `supabase/migrations/20261217160000_efficiency_n8n.sql` again and do not drop existing mailbox tables.
- Do not deploy local Edge Functions until their column names have been verified against the live database.
- Command Center data is in browser `localStorage`, not Supabase.
- Real Estate OS sandbox data is in `.data/reva-os.json` behind authenticated `/api/reva-os/` routes, not Supabase.
- Client / VA / CSM switching is a demonstration perspective. It must not bypass production sign-in.
- Perspective switching and hidden buttons are not authorization.
- Client Workspaces records stay scoped by client ID.
- Sandbox writes are bound to `selectedClientId` and sandbox membership. A crafted `action.clientId` is rejected. That bind is not production authorization.
- Do not mark signed-in Client Workspaces UI as verified unless a signed-in session was actually exercised.
- A rewritten prompt does not grant new authorization.

If the user says `launch 1234`, `refresh 1234`, or `1234 is down`, only operate the local server. Do not start feature work from a launch-only request.

## 3a. Collaboration and Feedback Standard

Every action that involves submission, assignment, approval, rejection, revision, escalation, or another user's response must:

1. Persist the action and relevant feedback on the existing task, approval, activity, notification, message, document, or workspace records. Do not invent a parallel store.
2. Identify the responsible user.
3. Make the action visible in that user's work queue and primary work interface, not only in notifications.
4. Notify the appropriate recipient when attention is required, using the existing in-app notification records.
5. Preserve activity history, including earlier reviewer comments after resubmission or approval.
6. Keep task details, review queues, notifications, Overview counters, and activity history synchronized from the same canonical records.
7. Enforce workspace and role restrictions. Perspective switching is not authorization.
8. Include positive and negative regression tests.
9. Include signed-in UI verification before claiming the workflow is fully validated.

No future feature may be considered complete solely because its status update passed an engine test. Reading or dismissing a notification must not remove the original feedback. User-authored comments are untrusted text. Missing historical comments must be identified as missing; they must not be fabricated.

## 4. How to run, test, lint, build, and launch

On Windows PowerShell:

```powershell
$env:Path = "C:\Program Files\nodejs;" + $env:Path
Set-Location "C:\Users\Admin\Desktop\AI Project"
npm test
npm run lint
npm run build
npm run dev -- --host 127.0.0.1 --port 1234 --strictPort
```

Launch rules:

- If the user says `launch 1234`, `refresh 1234`, or `1234 is down`, only operate the local server.
- If this Efficiency Vite server is already listening and homepage returns HTTP 200, leave it up.
- If something else owns 1234, do not kill it. Report what is listening and stop.
- Do not start the server from `C:\Users\Admin\efficiency` unless the user explicitly redirects the work there.
- Do not kill other local servers. Different ports can run at the same time.
- Do not start feature work, SQL, Supabase, or refactors from a launch-only request.

Verified on 22 December 2026, this handoff pass:

- Node `v26.15.0`, npm `11.21.3`
- Port 1234 owned by this folder's Vite server. Homepage HTTP 200
- Agent browser at `http://127.0.0.1:1234/` showed the Sign in page. Signed-in UI is unavailable in the agent browser. No credentials were invented.
- `npm test`: 159 passed, 0 failed, `TEST_EXIT=0`. Counted from the runner output: `tests 159`, `pass 159`, `fail 0`. Pre-audit baseline in this re-audit was 149 passed.
- `npm run lint`: `LINT_EXIT=0` with existing warnings, including Fast Refresh warnings in `src/theme.tsx`
- `npm run build`: `BUILD_EXIT=0`. `tsc -b` succeeded. Vite reported a chunk-size warning for `dist/assets/index-DVstQusl.js` at 806.39 kB
- Unauthenticated `GET /api/reva-os/state`, `POST /api/reva-os/action`, `POST /api/reva-os/isolate`, `GET /api/dead-lead/status`, `POST /api/dead-lead/preview`, `POST /api/dead-lead/run`, `GET /api/acquisitions/status`, `GET /api/acquisitions/events`, `POST /api/acquisitions/analyze`, `POST /api/acquisitions/synthetic-event`, and `POST /api/acquisitions/local-event-store` returned 401
- `POST /api/integrations/five9/events` without a key, and with `wrong-key`, returned 401
- Local `POST /api/email` and `POST /functions/v1/sync-start` returned 404. Email Assistant uses Supabase, not a Vite mail API. Live `sync-start` was not called.
- `.data/reva-os.json` SHA-256 stayed `7EAF12B9C6503B9A4007ED719C11D68B461632004DBF316AB65A96DFE0EF51AF` after tests, lint, build, and unauthenticated probes
- This handoff pass did not restart Vite, write the sandbox store, sign in, send communications, or call n8n

Test files currently run by `npm test`, with `test(` counts read from source:

- `tests/integration.test.ts` — 11
- `tests/dead-lead.test.ts` — 7
- `tests/acquisitions.test.ts` — 9
- `tests/reva-os.test.ts` — 8
- `tests/reva-os-workspaces.test.ts` — 11
- `tests/reva-os-tasks.test.ts` — 11
- `tests/reva-os-review.test.ts` — 9
- `tests/reva-os-feedback.test.ts` — 27
- `tests/reva-os-permissions.test.ts` — 15
- `tests/reva-os-workflow.test.ts` — 12
- `tests/reva-os-notifications.test.ts` — 19
- `tests/reva-os-readiness.test.ts` — 10
- `tests/reva-os-uat.test.ts` — 10
- Total: 159

Historical test counts, same project:

- 21 December 2026 documentation audit: 18 passed
- 21 December 2026 later: 26 passed
- 22 December 2026 Client Workspaces UAT: 45 passed
- 22 December 2026 after task-assignment fix: 56 passed
- 22 December 2026 after workspace-switch fix: 57 passed
- 22 December 2026 after task-review handoff fix: 66 passed
- 22 December 2026 after collaboration feedback fix: 79 passed
- 22 December 2026 after VA submission comment Overview fix: 89 passed
- 22 December 2026 after workspace isolation and permission enforcement: 103 passed
- 22 December 2026 after over-ceiling permissions save fix: 104 passed
- 22 December 2026 after CSM-routed collaboration visibility fix: 108 passed
- 22 December 2026 after published workflow enforcement: 120 passed
- 22 December 2026 after notification timing: 139 passed
- 22 December 2026 this handoff pass: 139 passed
- 22 December 2026 after workspace readiness: 149 passed
- 22 December 2026 after Client Workspaces re-audit: 159 passed

## 5. Full tech stack and versions

From `package.json` and `npm ls --depth=0` on 22 December 2026, this handoff pass:

Runtime / app:

- Node.js v26.15.0
- npm 11.21.3
- Vite 8.4.4 installed (`package.json` range `^8.4.3`)
- React 19.3.1
- react-dom 19.3.1
- TypeScript 7.0.2 (`~7.0.2`)
- `@vitejs/plugin-react` 6.3.1
- Tailwind CSS 4.3.5
- `@tailwindcss/vite` 4.3.5
- `@supabase/supabase-js` 2.120.1
- `@supabase/ssr` 0.12.7
- lucide-react 1.94.0
- radix-ui 1.9.0
- shadcn 4.24.1
- class-variance-authority 0.7.1
- cn 0.5.2
- `@fontsource-variable/geist` 5.3.1
- tw-animate-css 1.5.0
- oxlint 1.98.0 installed (`package.json` range `^1.97.0`)
- `@types/node` 26.6.12
- `@types/react` 19.3.4
- `@types/react-dom` 19.3.0

App shape:

- `"type": "module"`
- Path alias `@` -> `./src`
- Entry: `src/main.tsx` -> `src/App.tsx` -> signed-in `src/shell/workspace.tsx`
- Tests: Node test runner with `--experimental-strip-types`
- Local backend: Vite middleware plugins, not a separate Express server
- TypeScript target: ES2023, `jsx: react-jsx`, `noEmit: true`

Vite plugins in `vite.config.ts`:

- `@vitejs/plugin-react`
- `@tailwindcss/vite`
- `deadLeadPlugin`
- `acquisitionsPlugin`
- `revaOsPlugin`

## 6. Environment variable names only

`.env.example` names:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `N8N_WEBHOOK_URL`
- `N8N_TRIGGER_SECRET`
- `EFFICIENCY_INGESTION_SECRET`
- `EFFICIENCY_APP_URL`
- `N8N_BASE_URL`
- `N8N_DEAD_LEAD_WEBHOOK_MODE`
- `N8N_REACTIVATION_KEY`
- `N8N_ANALYSIS_KEY`
- `N8N_FIVE9_RELAY_KEY`

`.env.local` currently contains these names only:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `N8N_BASE_URL`
- `N8N_DEAD_LEAD_WEBHOOK_MODE`
- `N8N_REACTIVATION_KEY`
- `N8N_ANALYSIS_KEY`
- `N8N_FIVE9_RELAY_KEY`

Never print or request the values. Browser-safe names are only the two `VITE_` Supabase names. All n8n and relay keys are server-only. If a secret is needed, open `.env.local` locally and read the named variable. Do not paste values into chat.

## 7. Architecture, auth, data stores, APIs, modules

### Auth

- Browser signs in with Supabase email/password via `src/lib/supabase.ts` and `src/App.tsx`.
- Private workspace renders only after a session exists.
- Local Vite APIs require `Authorization: Bearer <access token>` and verify it with Supabase Auth `/auth/v1/user`.
- Five9 relay uses `X-REVA-FIVE9-RELAY-KEY`, not a user token.
- The current agent browser session is Sign in. Signed-in UI is unavailable until the user signs in. Do not invent credentials.

### Data stores

- Command Center: `localStorage` key `efficiency-command-center:${email}`
- Real Estate OS: `.data/reva-os.json`
- Five9 local events: `.data/five9-events-synthetic.json` is present. `.data/five9-events-genuine.json` was not present in `.data/` during this handoff pass.
- Email Assistant: existing Supabase mail tables. Local Edge Function code may not match live columns.
- Theme preference: `localStorage` key `efficiency-theme`

What is not Supabase:

- Command Center project data
- Real Estate OS sandbox records
- Local Five9 synthetic event files
- Theme preference

### Local APIs

Dead Lead, signed-in:

- `GET /api/dead-lead/status`
- `POST /api/dead-lead/preview`
- `POST /api/dead-lead/run`

Acquisitions, signed-in:

- `GET /api/acquisitions/status`
- `GET /api/acquisitions/events`
- `POST /api/acquisitions/analyze`
- `POST /api/acquisitions/synthetic-event`
- `POST /api/acquisitions/local-event-store`

Five9 relay:

- `POST /api/integrations/five9/events`

Real Estate OS, signed-in:

- `GET /api/reva-os/state`
- `POST /api/reva-os/action`
- `POST /api/reva-os/isolate`

`POST /api/reva-os/action` verifies the token, then rejects a crafted `action.clientId` that does not match `selectedClientId`, except for `setClient`, `openWorkspace`, and `createWorkspace`. `applyAction` and `applyWorkspaceAction` apply the same bind and require sandbox membership. `/api/reva-os/isolate` can reject a mismatched client pair after sign-in. These are sandbox checks, not production authorization. `GET /api/reva-os/state` still returns the full local file after sign-in.

Email Assistant does not use a local Vite mail API. The browser calls Supabase tables and `functions/v1/sync-start`, `test-connection`, and related functions. Local POSTs to `/api/email` and `/functions/v1/sync-start` returned 404 during this handoff pass. Live `sync-start` was not called.

Unauthenticated results rechecked on 22 December 2026, this handoff pass:

- Homepage 200
- All listed Dead Lead, Acquisitions, and Real Estate OS private routes 401
- Five9 relay without a key 401
- Five9 relay with a wrong key 401
- Local `/api/email` 404
- Local `/functions/v1/sync-start` 404

### Approved n8n URLs

Dead Lead:

- Production: `https://n8n-sen.revaglobal.ai/webhook/dead-lead-reactivation/test`
- Editor test: `https://n8n-sen.revaglobal.ai/webhook-test/dead-lead-reactivation/test`
- App header: `X-REVA-REACTIVATION-KEY` from `N8N_REACTIVATION_KEY`

Acquisitions:

- Transcript: `https://n8n-sen.revaglobal.ai/webhook/five9/acquisitions/v2/transcript-ready`
- Synthetic event: `https://n8n-sen.revaglobal.ai/webhook/five9/acquisitions/v2/test-event`
- App header: `X-REVA-ANALYSIS-KEY` from `N8N_ANALYSIS_KEY`

The browser cannot supply a webhook URL.

### Modules

Top-level dock: Command Center, Real Estate OS, Email Assistant, Settings.

Command Center pages: Overview, Automation Projects, Testing Lab, Execution History, Integrations, Documentation. Email Assistant is a separate top-level module. Settings is a separate top-level module.

Email Assistant pages: Mail overview, Action Items, Drafts, Needs Review, All Emails. Sync Inbox lives in the Email Assistant desk.

Real Estate OS modules: Overview, Client Workspaces, Lead Management, Acquisitions, Deal Pipeline, Underwriting, Transaction Coordination, Tasks and Collaboration, Approval Center, Document Center, Notifications, AI Automation Center, Reports and Analytics, Client Configuration, Sandbox and Testing.

Perspective navigation from `visibleNav()`, then further filtered by `visibleNavFor()` using the active permissions matrix:

- Client: all modules except Sandbox and Testing
- VA: all modules except Reports and Analytics, Client Configuration, and Sandbox and Testing
- CSM: all modules

Client Workspaces sections: Company Profile, Team and Permissions, Business Rules, Workflow Builder, SOP Library, Document Templates, Approval Matrix, Notifications, Integrations.

Real Estate OS source modules:

- `engine.ts` — sandbox actions, collaboration, clock, scenarios
- `workspace-config.ts` — Client Workspaces lifecycle and validation
- `workspace-readiness.ts` — persisted readiness, missing items, and lifecycle action reasons
- `workspace-defaults.ts` — seed and new-workspace defaults
- `permissions.ts` — membership, matrix, role ceilings, crafted `clientId` bind
- `workflow.ts` — published `workflowVersion` stage enforcement
- `notifications.ts` — published notification timing, reminders, escalations
- `collaboration.ts` — shared selectors for submissions, feedback, and queues
- `workspaces.tsx`, `os-overview.tsx`, `os-toolbar.tsx`, `reva-os.tsx` — UI
- `migrate.ts`, `seed.ts`, `types.ts`

## 8. Implementation history and current progress

Historical, 17 December 2026: `docs/REQUIREMENTS_TRACEABILITY.md` is a discovery snapshot. It is stale. Do not treat it as current status.

21 December 2026:

- Documentation audit and permanent `AGENTS.md`
- Dead Lead and Acquisitions local consoles
- Five9 local relay preparation, not a live Five9 connection
- Real Estate OS sandbox foundation with PurchRock and Northline

22 December 2026, in order:

- Client Workspaces configuration center implemented locally
- Store version 2 with workspace configs
- Automated tests increased to 45
- UAT audit completed. Classification: FAIL
- ChatGPT handoff first written. Later packs are now stale where they describe the live store or an earlier test suite.
- Phase 1 UI redesign: design tokens, `docs/DESIGN_SYSTEM.md`, floating module dock, contextual sidebar, compact Real Estate OS toolbar, redesigned Overview
- Phase 1 UI modernization: PurchRock-scoped light and dark theme, refined shell, role-aware Overview queues from existing sandbox records
- Task assignment defect investigation and local fix. Engine tests passed. Signed-in UI unverified. Not marked fully resolved.
- Workspace switch leak investigation and local fix. Engine tests passed. Signed-in switch unverified. Not marked fully resolved.
- Task review handoff investigation and local fix. Engine tests passed. Signed-in review UI unverified by this handoff. Not marked fully resolved.
- Collaboration feedback fix: VA task details now derive reviewer comments from persisted approval records. Existing `T-7yw69s` feedback remains discoverable without rewriting the live store. Engine tests passed. Signed-in VA feedback UI unverified. Not marked fully resolved.
- VA submission comment Overview fix: Overview, Tasks, Approval Center, and the deal drawer now derive the VA submission comment from persisted `task.evidence` and `approval.submission`. Engine tests passed. Signed-in Overview UI unverified. Not marked fully resolved.
- Workspace isolation and permission enforcement: CW-UAT-06 and CW-UAT-15 repaired in the sandbox engine. Engine tests passed. Signed-in UI unverified. Overall UAT remains FAIL.
- Over-ceiling permissions save fix: live PurchRock draft permissions already stored grants above the role ceilings. Saving that existing matrix was rejected with `Permission configuration cannot grant authority beyond the role limit.` The Team editor now clamps stored over-ceiling grants for display and save, and disables checkboxes above the role limit. Crafted over-ceiling saves are still rejected by the engine. A failed action no longer marks the sandbox store unavailable. Suite then 104.
- CSM-routed collaboration visibility fix: live `T-dkz03v` is a CSM-routed PurchRock submission. Client Overview queues, Client Approval Center, and Client notifications previously hid it. Client Overview now lists that submission as read-only workspace collaboration. Only the designated CSM reviewer can approve or request a revision. Engine tests passed. Signed-in UI unverified. Suite then 108.
- Published workflow enforcement for CW-UAT-20 and CW-UAT-50: `changeStage` now uses the deal's published `workflowVersion` snapshot. Required fields, documents, tasks, approvals, dependencies, and responsible roles are enforced in the engine. Pipeline, Overview, and deal details read that published workflow. Draft edits do not apply to existing deals. Live Northline has no published workflow, so operational transitions are blocked. Engine tests passed. Signed-in UI unverified. Suite then 120.
- Notification timing for CW-UAT-33 and CW-UAT-34: published workspace rules now execute `businessHoursOnly`, timezone, operating days, holidays, `reminderIntervalHours`, and supported `escalationRule` text from the simulated clock. Draft rules do not override a published snapshot. After-hours notices are deferred. Legacy approval escalations still use `configs.escalationHours`. Engine tests passed. Signed-in UI unverified. Suite now 139. There is no production scheduler.
- The user manually validated the Client–VA–CSM collaboration lifecycle. That is not independent automated browser testing.
- After later signed-in use, the live store changed again. This handoff read the new file. It did not write it.

Current live sandbox store, read-only on 22 December 2026, this handoff pass:

- File: `.data/reva-os.json`
- SHA-256: `7EAF12B9C6503B9A4007ED719C11D68B461632004DBF316AB65A96DFE0EF51AF`
- Last write: 22 December 2026, 4:53:40 PM local time
- Length: 382568 bytes
- version 2, environment `sandbox`
- `selectedClientId`: `cd`
- `perspective`: `csm`
- `automationMode`: `mock`
- `simulatedNow`: `2026-12-22T00:00:00.000Z`
- Clients: PurchRock Demo (`purchrock`, PR), Northline Demo (`northline`, NL), and Cedar Demo (`cd`, CD)
- PurchRock client onboarding: Complete
- Northline client onboarding: In progress
- Cedar Demo client onboarding: Complete
- PurchRock workspace config: Draft, version 2, `publishedVersion` 1, profile `PurchRock Demo`, business model `Wholesale and assignment`, hours 09:00-17:00, timezone America/New_York, operating days Monday-Friday, holiday `2026-12-25` Christmas Day, contact Maya Chen, markets Philadelphia and South Jersey
- PurchRock current notification rule: `purchrock-ntf-1`, trigger `config.published`, recipients `csm` and `client_admin`, `businessHoursOnly` true, `reminderIntervalHours` 4, escalation `Notify CSM if unpublished changes remain after review`
- PurchRock draft permissions currently store over-ceiling grants, including `va.configuration=true`, `va.reporting=true`, `va.approvals=true`, and `client_user.configuration=true`. The latest Published snapshot `va.configuration` is false. Draft grants do not authorize extra authority. Role ceilings still apply.
- Northline workspace config: Under Review, version 1, `publishedVersion` null, profile `Northline Demo`, business model `Direct-to-seller acquisitions`, hours 10:00-18:00, timezone America/Chicago, operating days Monday-Thursday, no holidays, contact Sam Ortega, market Columbus
- Northline current notification rule: `northline-ntf-1`, trigger `config.published`, `reminderIntervalHours` 6. Northline has never been published, so draft operational reminders do not execute.
- Cedar Demo workspace config: Published, version 1, `publishedVersion` 1, onboarding Complete, profile `Cedar Demo`, empty business model, empty primary contact, hours 09:00-17:00, timezone America/Denver, market Denver, 0 SOPs, 1 master template, 2 notification rules, 2 approval rules
- Cedar Demo approval rules currently stored: `APR-khwuz9` Document review, requesting `csm`, approving `authorized_approver`; `APR-los70r` Document review, requesting `va`, approving `csm`. Both require `review-packet.txt` and an 8-hour review deadline.
- Cedar Demo change history records approval-rule saves, notification-rule saves, a master-template save, submit, approve, and publish by `cd-csm` at `2026-12-22T00:00:00.000Z`. That is store evidence, not signed-in UI verification by this pass
- Deals: PR-2026-001 through PR-2026-006 and NL-2026-001, all `workflowVersion` 1. Cedar Demo has no deals.
- Tasks: 8
- Leads: 7
- People: 10. PurchRock Maya Chen / Jordan Hale / Priya Shah / Alex Rivera; Northline Sam Ortega / Riley Quinn / Alex Rivera; Cedar Demo admin / Cedar Demo VA / Alex Rivera
- Approvals: 7
- Notifications: 33, all unread. 1 deferred
- Documents: 3
- Activities: 23
- Messages: 2
- Config versions: 14
- Workspace configs: 3

Current live tasks:

- `T-7yw69s` PurchRock `PR-2026-001`, title `Review fictional repair notes`, created by `pr-client`, assigned to `pr-va-acq`, status `Completed`, evidence `updated evidence`. Linked approval `AP-zkvh9b` is `Approved` for `pr-client` with submission `updated evidence` and comment `Reviewed in sandbox.` Earlier approval `AP-xrg0wi` remains `Revision Requested` with comment `needs more revision`. Activity `A-lzipo7` records `Maya Chen marked AP-zkvh9b Approved. Feedback: Reviewed in sandbox.` VA notification `N-bkn6ql` says `T-7yw69s was marked Approved. Reviewed in sandbox.`
- `T-dkz03v` PurchRock `PR-2026-001`, title `Review fictional repair notes`, created by `pr-csm`, assigned to `pr-va-acq`, status `Submitted for Review`, waiting on CSM, evidence `Synthetic completed work`. Linked approval `AP-tk363x` is `Pending Review` for `pr-csm`. CSM notification `N-qm5y6m` is unread and unresolved. VA assignment notification `N-qxwbgp` is resolved. There is no Client notification for this task. This is the only remaining `Submitted for Review` task. After the CSM-routed visibility fix, Client Overview and Approval Center can show this submission as read-only workspace collaboration. The Client still cannot decide it.
- `T-v6m5z8` PurchRock `PR-2026-001`, title `Review fictional repair notes`, created by `pr-client`, assigned to `pr-va-acq`, status `Completed`. Linked approvals: `AP-t62jgk` `Revision Requested` with comment `Reviewed in sandbox.`; `AP-fzzbrb` `Approved` with comment `Reviewed in sandbox.`
- `T-wjp05c` PurchRock `PR-2026-001`, title `Review fictional repair notes`, created by `pr-client`, assigned to `pr-va-acq`, status `Assigned`, waiting on VA, due `2026-12-23T21:00:00.000Z`. VA notification `N-jc8d7m` is unread and unresolved. There is no linked approval yet.
- `T-1001` PurchRock `PR-2026-003`, `Prepare underwriting packet`, status `Completed`
- `T-1002` PurchRock `PR-2026-004`, `Review offer draft`, status `Completed`. Linked approval `AP-1001` is `Approved`.
- `T-1003` PurchRock `PR-2026-005`, `Collect inspection report`, status `Blocked`
- `T-NL-1` Northline `NL-2026-001`, `Northline intake call`, status `Assigned`

Outstanding live tasks: `T-dkz03v` Submitted for Review, `T-wjp05c` Assigned, `T-1003` Blocked, `T-NL-1` Assigned. No live task is currently `Revision Required`.

Live notification records created after the previous afternoon snapshot, store evidence only:

- `N-g3894z` Cedar Demo CSM `Workspace created`
- `N-7berik` and `N-z0lqwz` PurchRock client/CSM reminders `Unpublished workspace changes remain` at `2026-12-21T14:00:00.000Z`
- `N-ahztug` PurchRock CSM `Workspace escalation` at `2026-12-21T20:00:00.000Z`
- `N-3mjc99` and `N-exojbu` PurchRock client/CSM reminders `Unpublished workspace changes remain` at `2026-12-21T20:00:00.000Z`

Those reminder and escalation records are consistent with published PurchRock `config.published` rule execution after the clock moved. This pass did not observe the signed-in clicks that created them.

Do not tell a new assistant that `T-7yw69s` is still `Revision Required` or still `Submitted for Review`. Do not tell a new assistant that `T-v6m5z8` is still waiting for review. Do not tell a new assistant that `T-wjp05c` is still missing from the live store. Do not tell a new assistant that the live store is still selected on PurchRock or Northline. Do not tell a new assistant that the live hash is still `90A1FC8D0A6ECD0D7388471A7D759AA3AB626E54A3A5BCE91A896211F6B9745B`. Do not tell a new assistant that the simulated clock is still `2026-12-21T14:00:00.000Z`.

Store history that must not be collapsed into one snapshot:

- UAT hash: `517D98FAD2887F84B824BFED063794CFFFB35E09EA3548EED565BA4C3B054129`. At that audit: PurchRock Under Review, `publishedVersion` 1, onboarding Complete. Northline Draft.
- After Phase 1 UI work, hash `FDC440B726534564160FE11970278E1670F95CD2B39A0B7E4C218B3CB5BAAA9F`. That UI pass reported it did not write the store.
- After the task-assignment pass, hash `58EBB0D1B5E07D0A8F3B5F9138F6F479C5A945A250503E4221E034E9534CC60B`. That pass reported it did not write the live store.
- After the workspace-switch and review-handoff passes, hash `9E0A8A93F7B58455B24EAC2B1209780AA9958CC9D67FDE94FE8FC85BAF76C4CF`. Those passes recorded `T-v6m5z8` as `Submitted for Review`, 6 tasks, last write 2:10:16 PM, length 324393 bytes.
- Collaboration-feedback hash `70F5BD2E9B7FA5BA3B777DE326B9002BFCD4E94076A4CA9A5CB202A2FC1D3C1F`. Last write 2:27:00 PM. At that snapshot `T-7yw69s` was `Revision Required`.
- Overview VA-comment hash `9EF68FCF2EB15F9D0C5246FEC8D5657A0F8C183CC1FD9371D69FC624277A132D`. Last write 2:46:24 PM. Length 337293 bytes. At that snapshot `T-7yw69s` was `Submitted for Review` with evidence `updated evidence`, perspective was `va`, and notifications were 24.
- Isolation and permission hash `58E29EA1A3E5BF7A72322D2F1CD1BAD59830342C34D1AF56876CC623F1C06563`. Last write 2:54:32 PM. Length 338100 bytes. Perspective `client`. `T-7yw69s` `Completed`. `T-dkz03v` `Submitted for Review`.
- CSM-routed visibility pass start hash `E29936211915C26EFF223C2DE6358FF0AB0D21B731B82345E77B108DBEA9450B`, recorded in `docs/PROJECT_STATUS.md`. During the user's signed-in session the file changed to `588B61F6FDF6C2F1F0A2C0AD666C09277F6C36F1EEF8CB67046994928989D2EC`.
- Published-workflow hash `588B61F6FDF6C2F1F0A2C0AD666C09277F6C36F1EEF8CB67046994928989D2EC`. Last write 3:20:36 PM. Length 338501 bytes. `selectedClientId` `purchrock`. Perspective `csm`. `T-7yw69s` `Completed`. `T-dkz03v` `Submitted for Review`. `T-wjp05c` `Assigned`.
- Notification-timing hash `90A1FC8D0A6ECD0D7388471A7D759AA3AB626E54A3A5BCE91A896211F6B9745B`. Last write 4:03:36 PM. Length 338501 bytes. 8 tasks. `selectedClientId` `northline`. Perspective `csm`. Clock `2026-12-21T14:00:00.000Z`. Notifications 25. Clients: PurchRock and Northline only.
- Current hash `7EAF12B9C6503B9A4007ED719C11D68B461632004DBF316AB65A96DFE0EF51AF`. Last write 4:53:40 PM. Length 382568 bytes. 8 tasks. 3 clients. `selectedClientId` `cd`. Perspective `csm`. Clock `2026-12-22T00:00:00.000Z`. Notifications 33. Cedar Demo is Published version 1. This pass read the file and did not write it. The writer of the 4:53:40 PM change was not identified by this pass. That is store evidence, not a signed-in UI verification by this pass.

Do not reset, archive, or rewrite PurchRock, Northline, or Cedar Demo unless the user asks. Do not treat the UAT store snapshot, the earlier `T-v6m5z8` Submitted for Review snapshot, the earlier `T-7yw69s` Revision Required snapshot, the earlier `T-7yw69s` Submitted for Review snapshot, the earlier perspective `client` snapshot, the earlier `selectedClientId` `purchrock` snapshot, the earlier `selectedClientId` `northline` snapshot, or the earlier hash `90A1FC8D...` as the current live file.

Some other docs still describe earlier snapshots:

- `docs/CLIENT_WORKSPACES_UAT.md` keeps the original UAT store snapshot as historical evidence and records the current re-audit hash `7EAF12B9...`.
- `docs/TESTING.md` still describes `T-7yw69s` as `Submitted for Review` in the collaboration-feedback section from that earlier pass
- `docs/REAL_ESTATE_OS_ARCHITECTURE.md` now records the current live store after this handoff
- `docs/PROJECT_STATUS.md` now records this handoff's store read
- Source and the live file win.

## 9. Client Workspaces requirements vs verified behavior

Approved intent: more than one real estate client without rewriting the app. Each workspace needs company profile, roles, lead rules, deal stages, documents, approvals, escalations, SOP and template uploads, isolation, and a draft-to-publish lifecycle.

Verified locally in engine / in-memory UAT, not in signed-in UI:

- Create, edit, and archive a new synthetic workspace
- Seeded PurchRock and Northline cannot be archived
- Saving PurchRock rules with `clientId=purchrock` does not change Northline
- Company profile, distinct hours, business rules, and stage fields can be stored
- VA cannot create or publish; client cannot publish; VA cannot approve
- SOP text can be saved and is rendered as untrusted text
- Locked master templates version without changing the original
- Incomplete submit and incomplete publish are denied
- Draft cannot publish; lifecycle Draft -> Under Review -> Approved -> Published works in the engine
- Existing deals keep `workflowVersion`
- Publish creates in-app notifications for configured PurchRock recipients and does not notify Northline
- SOP assistant is a local mock that writes draft proposals only
- Integrations store mock/disconnected/authorized_test and no credentials

Repaired later on 22 December 2026 in the sandbox engine:

- CW-UAT-06: writes are bound to `selectedClientId` and sandbox membership. A crafted `action.clientId` is rejected.
- CW-UAT-15: the permissions matrix is evaluated from the active configuration. Role ceilings apply. Draft grants after publish do not authorize extra authority.
- Over-ceiling save: existing stored grants above the role ceiling can be displayed and saved after clamping. Crafted over-ceiling saves remain rejected.
- CW-UAT-20 and CW-UAT-50: `changeStage` now evaluates the published workflow for the deal's `workflowVersion`. Pipeline, Overview, and deal details read that published workflow. Draft edits do not apply to existing deals.
- CW-UAT-33 and CW-UAT-34: published notification rules now execute business hours, reminder intervals, and supported CSM escalations from the simulated clock.

Failed or not implemented. Source inspection on this handoff pass still matches these remaining UAT findings:

- Workspace `businessHoursOnly`, `reminderIntervalHours`, and supported `escalationRule` text now execute from published rules in `src/reva-os/notifications.ts`. Legacy approval escalations still use `configs.escalationHours` and are not workspace-rule execution. There is no production scheduler. Signed-in UI remains unverified.
- SOP file upload now accepts local `.txt` / `.md` text and stores untrusted content. Signed-in upload UI is unverified.
- Submit from Published is rejected until a saved change creates a new Draft version.
- `migrateDealWorkflow` exists in the engine. The deal drawer now exposes a CSM migrate control. Signed-in migrate UI is unverified.
- Other modules besides Pipeline, Overview, and deal details do not consume full workspace configuration.
- Sandbox cross-client workspace writes are now rejected by the engine and action handler. That is not production authorization.
- A newly created workspace starts with empty approval matrix, notification rules, templates, and SOPs. Submit for review is blocked until those required records exist. Workspace readiness now lists every missing required item. Submit and publish still validate on the server and return every remaining error.

`docs/CLIENT_ONBOARDING_REQUIREMENTS.md` records that a local mock SOP assistant exists. That is not a production AI configuration service.

UAT classification remains **FAIL**. Full report: `docs/CLIENT_WORKSPACES_UAT.md`. The later notification phase repaired CW-UAT-33 and CW-UAT-34 in the sandbox engine. It did not resume UAT as a full re-audit.

Key remaining UAT failures:

- CW-UAT-43 signed-in existing modules blocked, High
- CW-UAT-44 signed-in Client Workspaces UI blocked, High
- CW-UAT-52 authenticated `GET /api/reva-os/state` still returns the full local file, Critical for production

UAT recorded 45 tests. Current suite is 159 tests. The extra tests cover task assignment, `setClient` scoping, task review, collaboration feedback, VA submission comments on Overview, workspace isolation, permission enforcement, over-ceiling permission saves, CSM-routed Client visibility, published workflow enforcement, notification timing, workspace readiness, SOP upload, submit-from-Published versioning, and deal migration. They do not convert UAT to PASS.

Relevant CW-UAT status after later repairs, engine tests only unless noted:

- CW-UAT-06 Pass on engine tests. Signed-in UI unverified.
- CW-UAT-15 Pass on engine tests. Signed-in UI unverified.
- CW-UAT-17 Pass on engine tests and source file picker. Signed-in UI unverified.
- CW-UAT-20 Pass on engine tests. Signed-in UI unverified.
- CW-UAT-27 Pass on engine tests. Signed-in UI unverified.
- CW-UAT-29 Pass on engine tests and deal-drawer control. Signed-in UI unverified.
- CW-UAT-33 Pass on engine tests. Signed-in UI unverified. No production scheduler.
- CW-UAT-34 Pass on engine tests. Signed-in UI unverified.
- CW-UAT-43 Blocked. Agent browser showed Sign in.
- CW-UAT-44 Blocked. Agent browser showed Sign in.
- CW-UAT-50 Pass on engine tests. Signed-in UI unverified.

## 10. Phase 1 UI / PurchRock theme status

Implemented in source:

- Design tokens in `src/index.css` and specification in `docs/DESIGN_SYSTEM.md`
- Light / dark / system switching in `src/theme.tsx`
- Shared shell in `src/shell/app-frame.tsx` and navigation lists in `src/shell/navigation.ts`
- Floating compact module dock, contextual sidebar, header with theme, notifications, profile, and Real Estate OS workspace selector
- Compact Real Estate OS toolbar in `src/reva-os/os-toolbar.tsx` showing Sandbox, Mock or Connected Test, store health, workspace selector, and demonstration perspective
- Redesigned Overview in `src/reva-os/os-overview.tsx` from existing `metrics()` and client-scoped records
- PurchRock light and dark tokens apply only when Real Estate OS is open and the selected workspace id is `purchrock`, via `html[data-workspace="purchrock"]`
- Command Center, Email Assistant, Settings, sign-in, Northline, and Cedar Demo keep the default REVA identity
- Text branding only. No authorized PurchRock logo file is in the repository. Dock shows `PR` when PurchRock Real Estate OS is active.

Verified without a signed-in session:

- Unsigned homepage rendered the Sign in page during this handoff pass
- Earlier Phase 1 CSS token checks on the unsigned page confirmed default REVA colors, then PurchRock light and dark tokens when `data-workspace="purchrock"` was applied, then restoration of REVA tokens after the attribute was removed. That was a stylesheet check, not a signed-in workspace walkthrough. This handoff pass did not repeat the CSS token walkthrough.

Unverified signed-in screens:

- Command Center
- Email Assistant
- Settings after sign-in
- Real Estate OS Overview, toolbar, dock, and sidebar
- PurchRock versus Northline versus Cedar Demo theme switching in a signed-in session
- Client / VA / CSM perspective switching
- Client Workspaces dashboard
- Task assignment form
- Task review queues
- Browser collaboration demonstration
- Persistence after signed-in browser refresh
- Notification timing walkthrough currently being done by the user

Do not claim Phase 1 signed-in UI is verified. Other operational modules were not redesigned.

## 11. Task assignment bug

Status: locally fixed in source and engine tests. Signed-in UI unverified. Not fully resolved.

Root cause, from the last committed `Sandbox` source versus current working tree:

- The committed task form assigned every new task to the first VA in the selected workspace: `people.find((row) => row.role === "va")`. There was no assignee selector.
- Description, priority, and deadline were hardcoded: `Created from the sandbox task form.`, `High`, `2026-12-23T21:00:00.000Z`.
- `TasksPanel` kept local `dealId` state and was not remounted by workspace. After a workspace switch, the form could keep a previous workspace deal id.
- The committed engine rejected a VA creating a task and rejected an assignee outside the selected workspace. It did not require the assignee to be a VA, did not require description / priority / deadline, and did not reject an identical duplicate submission.

Fix currently in source:

- `eligibleTaskAssignees()` returns VAs in the selected workspace only.
- The task form lists those VAs, lets Client or CSM choose assignee, deal, priority, deadline, title, and description, and keeps the linked deal inside the selected workspace.
- Current form defaults remain `Review fictional repair notes`, `Created from the sandbox task form.`, `High`, and `2026-12-23T21:00`. Those defaults are editable.
- `TasksPanel` remounts with `key={`${state.selectedClientId}:${state.perspective}`}`.
- `createTask` requires Client or CSM perspective, title, description, VA assignee, priority, and a valid deadline; rejects a cross-workspace deal or assignee; rejects a non-VA assignee; and rejects an identical unacknowledged duplicate.
- Assigned VA notifications still use existing in-app notification records.

Tests:

- `tests/reva-os-tasks.test.ts` covers eligible VAs, Client assignment, CSM assignment, VA visibility and notifications, JSON persistence round trip, Northline isolation, cross-workspace assignee rejection, stale deal rejection, required-field errors, duplicate identical submissions, VA assignment denial, and the existing collaboration scenario.
- After this fix, `npm test` passed 56 tests. Current suite is 139.
- In-memory checks on seed data and a clone of the store were recorded in `docs/PROJECT_STATUS.md`. Those are not signed-in browser checks.

Live store evidence, not signed-in verification by this pass:

- Later live tasks `T-7yw69s`, `T-dkz03v`, and `T-wjp05c` exist with the default form title, assigned to `pr-va-acq`. `T-7yw69s` and `T-wjp05c` were created by `pr-client`. `T-dkz03v` was created by `pr-csm`.

Still unverified:

- Signed-in Client and CSM assignment UI
- Signed-in VA view of newly assigned tasks
- Signed-in workspace switch while the task form is open

Do not mark task assignment fully resolved until a signed-in session is exercised. Do not invent credentials to complete that check.

## 12. Workspace switch leak

Status: locally fixed in source and engine tests. Signed-in switch unverified. Not fully resolved.

Root cause:

- Header and toolbar selectors call `setClient`, which updates `selectedClientId`.
- Client Workspaces kept a local `openId`. After opening PurchRock configuration, switching the selected workspace to Northline left `openId` on PurchRock, so the open dashboard continued to render PurchRock configuration.
- Deal drawer, documents, and approvals also needed to drop stale local state after a switch.

Fix currently in source:

- `src/reva-os/workspaces.tsx` tracks `seenSelectedClientId`. When `selectedClientId` changes and a dashboard is open, `openId` is set to the new selected workspace.
- `WorkspaceDashboard` remounts with `key={open.id}`.
- `src/reva-os/reva-os.tsx` closes a stale deal drawer when `selectedClientId` changes.
- Tasks, approvals, and documents panels remount with `key={`${state.selectedClientId}:${state.perspective}`}`.
- Header selector in `src/shell/workspace.tsx` and toolbar selector in `src/reva-os/os-toolbar.tsx` both call `setClient`.

Tests:

- `tests/reva-os.test.ts` includes `setClient switches scoped records from PurchRock to Northline`. It checks `selectedClientId`, Northline deals, Northline workspace configuration, and restoration of PurchRock scope.
- After this fix, `npm test` passed 57 tests. This handoff reconfirmed 139 passed.

Still unverified:

- Signed-in header selector switch from PurchRock to Northline or Cedar Demo
- Signed-in toolbar selector switch
- Signed-in Client Workspaces dashboard following the newly selected workspace
- Signed-in PurchRock theme removal after switching away from PurchRock

Do not mark the workspace-switch leak fully resolved until a signed-in session is exercised. CW-UAT-06 was later repaired in the sandbox engine. A crafted `action.clientId` is now rejected. That sandbox bind is not production authorization.

## 12a. Task review handoff

Status: locally fixed in source and engine tests. Signed-in UI unverified by this handoff. Not fully resolved.

Root cause, still the historical defect:

- VA `submitTask` persisted `Submitted for Review` and created a linked approval, but always assigned the first workspace Client as approver and notified only that Client.
- `decideApproval` and Approval Center actions allowed only the Client perspective. CSM could not approve or request revisions.
- CSM Overview attention ignored pending task reviews. Approval Center cards omitted the task id and title, so a submitted task was hard to identify as a review item.
- Existing submitted records such as the earlier `T-v6m5z8` snapshot were stored, but reviewer queues were not derived from those persisted task and approval records.

Fix currently in source, verified by reading `src/reva-os/engine.ts`, `src/reva-os/reva-os.tsx`, and `src/reva-os/os-overview.tsx`:

- `resolveTaskReviewer()` prefers the Client or CSM creator, then a persisted pending approval, then the workspace approval matrix, then the workspace Client. If no reviewer can be determined, the submission is blocked instead of opening approval to everyone.
- Client-assigned submissions appear for the Client reviewer. CSM-assigned submissions appear for the CSM reviewer.
- Tasks, Approval Center, and Overview derive pending reviews from persisted submitted tasks and linked approvals through `pendingTaskReviews()` and `visibleTaskReviews()`.
- Authorized reviewers can approve or request revisions with feedback. Duplicate, unauthorized, Northline, VA, and self-approval decisions are rejected.
- A submitted task with no pending approval can still be decided through a derived id `derived:<taskId>`.
- Later CSM-routed visibility: Client Overview and Approval Center can see CSM-routed submissions such as `T-dkz03v` as read-only workspace collaboration. `actorCanDecideReview()` still requires the designated reviewer.

Tests in `tests/reva-os-review.test.ts` and later `tests/reva-os-feedback.test.ts`:

- VA submission persists review records for client-assigned and CSM-assigned tasks
- Authorized client and CSM reviewers see the correct submissions
- Unrelated reviewers cannot approve another reviewer's submission
- Approval Center eligibility, Overview counters, and notifications follow the reviewer
- Reviewer requests revision, VA resubmits, and reviewer approves
- Duplicate submissions and duplicate decisions are rejected
- Workspace switching and Northline isolation hide PurchRock submissions
- Submitted tasks remain visible after a persistence round trip
- Existing submitted tasks without a new VA submit remain discoverable from persisted records
- Client Overview and Approval Center can see a CSM-routed submission without deciding it
- CSM and VA still see the CSM-routed submission in their review queues
- Northline cannot see a PurchRock CSM-routed submission
- Live `T-dkz03v` remains a visible CSM submission on a cloned store

The earlier review-handoff pass ran `npm test` and got 66 passed, 0 failed. This handoff pass ran `npm test` and got 139 passed, 0 failed.

Live read-only evidence on 22 December 2026, this handoff pass. This is current. It replaces the earlier `T-v6m5z8` Submitted for Review snapshot and the earlier `T-7yw69s` Submitted for Review snapshot:

- `T-v6m5z8` is `Completed`. Client `pr-client` requested revision on `AP-t62jgk`, then later approved `AP-fzzbrb`.
- `T-7yw69s` is now `Completed`. Client `pr-client` requested revision on `AP-xrg0wi` with comment `needs more revision`, the VA later resubmitted with evidence `updated evidence`, and Client later approved `AP-zkvh9b` with comment `Reviewed in sandbox.` The earlier revision comment remains in history after approval.
- Current pending review: `T-dkz03v` is `Submitted for Review`, created by `pr-csm`, assigned to `pr-va-acq`, waiting on CSM, evidence `Synthetic completed work`, pending approval `AP-tk363x` for `pr-csm`.
- Current assigned work: `T-wjp05c` is `Assigned` to `pr-va-acq`, created by `pr-client`.
- The live store was not rewritten by this handoff pass.

Still unverified by this handoff:

- Signed-in Client review of a Client-assigned submission
- Signed-in CSM review of `T-dkz03v` or another CSM-assigned submission
- Signed-in Client read-only view of `T-dkz03v`
- Signed-in revision, resubmit, and approval
- Whether the 4:32:38 PM store write was a signed-in browser session. The records show Cedar Demo creation and a later workspace selection change to `cd`. This pass did not identify the writer and did not exercise a signed-in session.

Do not mark task review fully resolved until a signed-in session is exercised. Do not invent credentials to complete that check. Do not describe `T-v6m5z8` or `T-7yw69s` as still `Submitted for Review`.

## 12b. Collaboration feedback

Status: locally fixed in source and engine tests. Signed-in UI unverified. Not fully resolved.

Earlier revision-feedback root cause:

- Reviewer feedback was persisted on the approval record and copied into VA notifications.
- The VA task card showed only generic text: `Revision requested. Update the evidence and resubmit.`
- Task details, Overview, and Approval Center history did not read `approval.comments`.
- Activity history recorded the decision without the comment.

Later Overview root cause, confirmed on 22 December 2026 after the user reported that Overview did not show the VA comment:

- `submitTask` already persisted the VA comment as `task.evidence` and `approval.submission`. Live `T-7yw69s` still stores `updated evidence`.
- Overview Client, CSM, and VA queues rendered submitted tasks with status and deal only. They did not read `task.evidence` or `approval.submission`.
- Clicking an Overview card opened the deal drawer, which showed reviewer revision text when present and still omitted the VA submission comment.
- Collaboration selectors treated pending approvals as comment-only records and ignored `approval.submission`.

Later CSM-routed visibility root cause:

- `T-dkz03v` is routed to the CSM reviewer. Client Overview queues, Client Approval Center decide-queue, and Client notifications hid that submission. Client `My Work Today` also omitted it because the due date is 24 December and the earlier sandbox date was 21 December. Tasks and Collaboration still listed the task card. CSM and VA review selectors already returned the task.

Fix currently in source:

- `src/reva-os/collaboration.ts` derives VA submissions and reviewer decisions from the same task and approval records.
- Overview, Tasks, Approval Center, and the deal drawer read those shared selectors.
- Client and CSM Overview review queues show the VA submission comment, task, and deal.
- VA Overview shows reviewer revision feedback when the task is `Revision Required`, and the VA submission comment after submit or resubmit.
- Client Overview now shows CSM-routed submissions in Outstanding requests, Waiting on CSM, and Attention.
- Approval Center shows other workspace pending reviews as read-only. Designated-reviewer decide buttons remain reviewer-only.
- Existing records, including live `T-7yw69s`, `T-dkz03v`, and `T-wjp05c`, are discoverable without another submit and without rewriting `.data/reva-os.json`.
- Missing historical comments are labeled as missing. They are not invented.
- Reading a notification does not remove the original comment.

Live store at the current 4:32:38 PM write:

- `T-7yw69s` is no longer a pending Client review. It is `Completed`. The stored VA comment `updated evidence`, the earlier revision comment `needs more revision`, and the later approval comment `Reviewed in sandbox.` remain on the task and approval records.
- `T-dkz03v` remains a pending CSM review with evidence `Synthetic completed work`.
- `T-wjp05c` remains `Assigned` with no VA submission yet.
- `selectedClientId` is now `cd`. PurchRock task records are unchanged.

Still unverified:

- Signed-in Overview showing `Synthetic completed work` for `T-dkz03v`
- Signed-in Client read-only view of `T-dkz03v`
- Signed-in Overview or task history showing completed `T-7yw69s` with `updated evidence`, `needs more revision`, and `Reviewed in sandbox.`
- Signed-in VA view of assigned `T-wjp05c`
- Signed-in VA view of reviewer revision feedback
- Signed-in Client or CSM revision request and later VA resubmit

Do not mark collaboration feedback fully resolved until a signed-in session is exercised.

## 12c. Workspace isolation, permission enforcement, and over-ceiling save

Status: locally fixed in source and engine tests. Signed-in Client Workspaces UI unverified. Not production authorization. Overall UAT remains FAIL.

Isolation:

- Workspace writes bind to `selectedClientId` and sandbox membership.
- Crafted `action.clientId` values are rejected by `applyAction`, `applyWorkspaceAction`, and `POST /api/reva-os/action`.
- Client sandbox permissions are limited to the selected authorized workspace. CSM sandbox permissions are limited to assigned workspaces and authorized functions.

Permissions:

- `src/reva-os/permissions.ts` evaluates the active matrix.
- Current permissions apply when the workspace is Published or has never been published. Otherwise the latest Published snapshot is used.
- Live PurchRock is Draft with `publishedVersion` 1. Draft `va.configuration` is true. Latest Published snapshot `va.configuration` is false. The draft grant does not authorize VA configuration.
- Unknown permissions are denied.
- Role ceilings cannot be exceeded by a crafted save.
- VAs cannot modify restricted workspace settings, assign tasks, or approve their own submissions. VAs can work assigned tasks and authorized documents. Approval decisions require the designated reviewer.

Over-ceiling save:

- Live PurchRock draft already stored grants above the ceilings.
- Saving that matrix previously failed with `Permission configuration cannot grant authority beyond the role limit.`
- The Team editor now clamps stored over-ceiling grants for display and save, and disables checkboxes above the role limit.
- Crafted over-ceiling saves are still rejected by the engine.
- A failed action no longer marks the sandbox store unavailable, and a stale action error no longer follows the user onto Client Configuration.
- `tests/reva-os-permissions.test.ts` includes `existing over-ceiling draft grants can be saved after clamping`.

These sandbox membership and permission checks are local demonstration controls. They are not production-grade multi-tenant authorization. Production still requires authenticated identity-to-workspace membership and backend-enforced reads and writes.

## 12d. Published workflow enforcement for CW-UAT-20 and CW-UAT-50

Status: locally fixed in source and engine tests. Signed-in Pipeline, Overview, and deal-detail UI unverified. Overall UAT remains FAIL.

Root cause:

- `changeStage` used hardcoded blocked-deal and closing checks. It did not read workspace stage requirements.
- Pipeline and Overview read legacy `configs.stages`.
- `workflowStagesForDeal` could select a non-published snapshot that shared the deal's version number.

Fix currently in source:

- `src/reva-os/workflow.ts` resolves the published snapshot for the deal's `workflowVersion`.
- `changeStage` calls `evaluateStageTransition()` and rejects missing required fields, documents, tasks, approvals, invalid transitions, and unauthorized roles.
- Pipeline, Overview, and deal details read that same published workflow.
- Draft workflow edits do not apply to existing operational deals.
- Live PurchRock deals stay on published version 1.
- Live Northline has no published workflow, so operational transitions are blocked. Northline legacy `configs.stages` still lists the PurchRock stage names. That legacy list is not the published workflow.
- Live Cedar Demo has no published workflow and no deals.

Tests:

- `tests/reva-os-workflow.test.ts` covers unpublished workspaces, complete published requirements, missing fields/documents/tasks/approvals, unauthorized transitions, draft edits not overriding published workflows, PurchRock and Northline using their own configuration, repeated blocked validation, blocked-deal and closing protections, and a live-store clone that keeps PurchRock on published version 1 and Northline unpublished.
- After this phase, `npm test` passed 120 tests. This handoff reconfirmed 139 passed.

Still unverified:

- Signed-in Pipeline stage movement
- Signed-in Overview and deal-detail missing-requirement display
- Signed-in Northline blocked operational transitions

Do not mark CW-UAT-20 or CW-UAT-50 fully resolved in signed-in UI. Engine and action-handler tests passed. Overall UAT remains FAIL.

## 12e. Notification timing for CW-UAT-33 and CW-UAT-34

Status: locally fixed in source and engine tests. Signed-in UI unverified. Overall UAT remains FAIL. There is no production scheduler. The user is currently doing a manual signed-in walkthrough of six notification checks. This pass did not observe that walkthrough and does not claim it was completed.

Root cause:

- `notifyRule()` used recipients and priority only.
- `advanceTime` ran only `processEscalations()`, which uses legacy `configs.escalationHours`.
- Workspace `businessHoursOnly`, `reminderIntervalHours`, and `escalationRule` were stored and not executed.

Fix currently in source:

- `src/reva-os/notifications.ts` evaluates applicable published notification rules.
- `applicableNotificationConfig()` uses the current config when status is Published. Otherwise it uses the latest Published snapshot. Never-published workspaces return no published snapshot, so draft operational reminders do not execute.
- Workspace lifecycle notices such as `workspace.created` and `config.review` can still use the current unpublished config through `allowUnpublished`.
- Supported triggers: `config.published`, `config.review`, `workspace.created`, `sop.proposal`, `task.assigned`, `task.deadline`, `task.overdue`, `approval.pending`, `task.revision`, `document.outstanding`, `deal.blocked`, `escalation`.
- Unsupported triggers are stored and labeled `Trigger ... is stored and not executed.`
- Delivery honors business hours, timezone, operating days, holidays, and daylight saving.
- After-hours `businessHoursOnly` notices are deferred until the next open window.
- Reminders use `reminderIntervalHours`. If `businessHoursOnly` is true, elapsed hours count only open business time. Reminders stop when the underlying item is resolved, cancelled, or completed.
- Supported escalation text that notifies CSM is executed. `Notify CSM if unpublished changes remain` requires a previously published workspace whose current status is not Published. `Notify CSM if review is overdue` applies to `approval.pending` and `config.review`. Other `Notify CSM` text notifies CSM while the related item remains outstanding after the reminder interval. Unsupported escalation text is labeled and not executed.
- Draft rules do not override a published snapshot.
- `advanceTime` adds the requested number of clock hours to the shared `simulatedNow`, then runs legacy `processEscalations()` and `evaluateWorkspaceNotifications()`. The Sandbox buttons are labeled `Advance two business hours`, `Advance four business hours`, and `Advance one business day`, but the engine adds clock hours, not business-only hours.
- `evaluateNotifications` runs the same evaluation without moving the clock.
- `resetClock` restores seed `simulatedNow`.
- The simulated clock is shared by every workspace. Advancing time or evaluating reminders can create records for PurchRock, Northline, and any later workspace, not only the selected workspace.
- Legacy approval escalations still use `configs.escalationHours`. That path is separate from workspace-rule execution.
- There is no continuously running production scheduler. Evaluation happens when an action calls it, including `advanceTime` and `evaluateNotifications`.

Tests:

- `tests/reva-os-notifications.test.ts` covers initial generation, reminder interval, business hours, after-hours deferral, timezone, weekends, holidays, daylight saving, CSM escalation recipients, duplicate prevention, resolution, reading without resolving, draft override, PurchRock versus Northline intervals, unauthorized actions, operational outstanding events, unsupported escalation text, and the legacy approval path.
- After this phase, `npm test` passed 139 tests. This handoff reconfirmed 139 passed.

Still unverified:

- Signed-in Overview actionable notifications
- Signed-in Notifications panel states
- Signed-in Sandbox evaluate and advance-time controls
- Signed-in task, approval, and deal reminder display
- The user's current six-check notification walkthrough

Do not mark CW-UAT-33 or CW-UAT-34 fully resolved in signed-in UI. Do not present sandbox evaluation as a production scheduler.

## 12f. What the user is doing right now

The user is manually validating signed-in notification timing. This is the current work, not a completed UAT pass.

Known from the user's own session, not observed by this agent:

- The user started a signed-in notification UAT walkthrough.
- A user screenshot showed the error `At least one approval rule is required.` with `Back to directory`.
- Source previously confirmed that message was the first remaining `validateWorkspaceConfig()` error when a newly created workspace had an empty approval matrix. `submitConfigReview` then returned `errors[0]` only. The later readiness phase now returns every remaining error and shows them in Workspace Readiness.
- A newly created workspace is built by `workspaceConfigFor(client, "new")` with empty `approvalMatrix`, `notificationRules`, `templates`, and `sops`.
- The user was advised to add an Approval Matrix rule, a notification rule, and a master template, then Submit for review again.
- This pass did not claim the user completed that walkthrough.

Current live-store facts after that advice, read-only:

- Cedar Demo `cd` now exists and is selected.
- Cedar Demo now has 2 approval rules, so `At least one approval rule is required.` is no longer the current Cedar Demo submit blocker.
- Cedar Demo is now Published version 1, with 2 approval rules, 2 notification rules, 1 master template, and 0 SOPs. Submit for review is unavailable until a saved change creates Draft version 2.
- Cedar Demo company profile still has empty `businessModel` and empty `primaryContact`. Those fields affect configuration completion. They are not in the current `validateWorkspaceConfig()` required list.
- The simulated clock is now `2026-12-22T00:00:00.000Z`. PurchRock unpublished-change reminders and a CSM escalation are present. Those records are store evidence of later clock or evaluate actions. They are not signed-in UI verification by this pass.

Do not reset Cedar Demo, PurchRock, or Northline to make the walkthrough easier. Do not invent that the six notification checks passed.

## 13. n8n / Five9 / Dead Lead / Acquisitions blockers

Connecting the first n8n workflow is still blocked. This handoff pass did not call n8n.

Pre-existing, last recorded live notes from 21 December 2026 unless stated otherwise:

- Dead Lead Header Auth currently fails. Last authenticated POST historically returned 403 `Authorization data is wrong!`. Credential must match `N8N_REACTIVATION_KEY`. Do not print that value.
- Dead Lead production webhook GET on 21 December 2026 indicated the POST route is registered. A successful Dead Lead report has not been received.
- Dead Lead V1.2 OpenRouter node has no model and no credential in the export.
- Acquisitions V2 export is inactive. GET of transcript and test-event paths on 21 December 2026 returned 404 because the workflow is not active.
- Acquisitions required header is `X-REVA-ANALYSIS-KEY`. On 21 December 2026 n8n accepted `N8N_ANALYSIS_KEY` only when sent as `X-REVA-REACTIVATION-KEY`.
- Five9 is not connected. No administrator access. Live event schemas unverified.
- Hosted n8n cannot reach `http://localhost:1234`.
- Relay URL in the V2 export is still `https://your-backend.invalid/api/integrations/five9/events`.
- Prepared remote receiver `five9-events` is not deployed. On 21 December 2026 the function probe returned 404 and table `five9_call_events` was not in the live schema cache.
- Local Edge Functions must not be deployed until live column names are verified.
- A local synthetic Five9 event POST with the configured relay key was historically durable. That does not mean Five9 is connected.
- Current Five9 relay unauthenticated rejection was reconfirmed on 22 December 2026: missing key 401, wrong key 401.
- `.data/five9-events-synthetic.json` exists. `.data/five9-events-genuine.json` was not present during this handoff pass.

Client Workspaces, if n8n would consume config:

- Unpublished, unisolated, or unvalidated workspace config must not drive automation.
- Live PurchRock configuration is currently Draft, version 2, with `publishedVersion` 1. That is not a freshly verified Published package for automation consumption.
- Live Northline configuration is currently Under Review, `publishedVersion` null.
- Live Cedar Demo configuration is currently Draft, `publishedVersion` null, and incomplete.
- Isolation, permission, stage-requirement, and sandbox notification-timing checks now exist. There is still no production scheduler.
- Signed-in UI has not confirmed what an operator would actually publish.

Dead Lead, Acquisitions, and Email Assistant tests must not send messages, place calls, or update CRM records.

## 14. File map

Important source:

- `AGENTS.md`, `AGENT.md`
- `package.json`, `vite.config.ts`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`
- `src/main.tsx`, `src/App.tsx`, `src/session.tsx`, `src/theme.tsx`, `src/index.css`
- `src/shell/workspace.tsx`, `src/shell/app-frame.tsx`, `src/shell/navigation.ts`
- `src/command/` Command Center, Dead Lead, Acquisitions
- `src/shell/use-desk.ts`, `src/shell/use-sync.ts` Email Assistant
- `src/reva-os/reva-os.tsx`, `workspaces.tsx`, `os-overview.tsx`, `os-toolbar.tsx`, `engine.ts`, `collaboration.ts`, `permissions.ts`, `workspace-config.ts`, `workspace-defaults.ts`, `workflow.ts`, `notifications.ts`, `migrate.ts`, `seed.ts`, `types.ts`
- `server/dead-lead-plugin.ts`, `acquisitions-plugin.ts`, `five9-events.ts`, `reva-os-plugin.ts`, `reva-os-store.ts`, `xlsx-read.ts`
- `tests/integration.test.ts`, `dead-lead.test.ts`, `acquisitions.test.ts`, `reva-os.test.ts`, `reva-os-workspaces.test.ts`, `reva-os-tasks.test.ts`, `reva-os-review.test.ts`, `reva-os-feedback.test.ts`, `reva-os-permissions.test.ts`, `reva-os-workflow.test.ts`, `reva-os-notifications.test.ts`
- `supabase/functions/` local Edge Function code, not assumed deployed
- `supabase/migrations/` local SQL, not assumed applied
- `.data/reva-os.json` live sandbox store. Read-only unless the user asks to change sandbox data

Important docs:

- `docs/PROJECT_STATUS.md`
- `docs/ARCHITECTURE.md`
- `docs/TESTING.md`
- `docs/IMPLEMENTATION_PROGRESS.md`
- `docs/REAL_ESTATE_OS_ARCHITECTURE.md`
- `docs/REAL_ESTATE_OS_TEST_SCENARIOS.md`
- `docs/REAL_ESTATE_OS_IMPLEMENTATION_PLAN.md`
- `docs/CLIENT_ONBOARDING_REQUIREMENTS.md`
- `docs/CLIENT_WORKSPACES_UAT.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/CHANGELOG.md`
- `docs/CHATGPT_HANDOFF.md`
- `docs/AUTOMATION_REGISTRY.md`
- `docs/AUTOMATION_INTEGRATION_GUIDE.md`
- `docs/EFFICIENCY_N8N_INTEGRATION.md`
- `docs/REQUIREMENTS_TRACEABILITY.md` stale historical snapshot
- `docs/n8n/` workflow exports. Do not overwrite working versions

Current verified test count is 159. Some other docs still mention earlier 45, 56, 57, 66, 79, 89, 103, 104, 108, 120, 139, or 149 counts as historical checkpoints. Those historical counts are not the current suite. Some other docs still describe earlier live task snapshots. Those historical snapshots are not the current live store.

## 15. Known limitations and unverified items

Unverified:

- Signed-in Command Center, Email Assistant, Dead Lead, Acquisitions, Real Estate OS, Client Workspaces, task assignment, task review, VA revision feedback, VA submission comments on Overview, Client read-only view of CSM-routed `T-dkz03v`, workspace switching, PurchRock theme UI, over-ceiling permissions save UI, Pipeline / Overview workflow enforcement, and notification timing UI
- Signed-in persistence after browser refresh
- Successful live Dead Lead or Acquisitions dashboard report
- Current live Supabase column names
- Live Email Assistant function responses in this handoff
- Genuine Five9 events
- Whether the 4:32:38 PM store write was made by a signed-in browser session. This handoff did not identify the writer.
- Current live n8n webhook status. This handoff did not call n8n. The 21 December 2026 live notes remain historical.
- Whether the user's six notification checks passed. This handoff did not observe that walkthrough.

What the user manually validated, distinct from agent browser verification:

- Client–VA–CSM collaboration lifecycle: assignment, submission, revision, approval, feedback, and notifications
- A screenshot of the role-limit error on Client Configuration, recorded in `docs/TESTING.md`. The agent did not re-open that signed-in screen.
- A screenshot of `At least one approval rule is required.` with `Back to directory` during the current notification walkthrough. The agent did not re-open that signed-in screen.
- Earlier user reports of viewing Overview in their own session. This handoff could not observe that session.

Partial or not implemented:

- Production Real Estate OS authorization and Supabase RLS
- Authenticated identity-to-workspace membership and backend-scoped reads. `GET /api/reva-os/state` still returns the full local file after sign-in.
- Production SOP document storage beyond local untrusted text upload
- Production notification scheduler and production authorization
- Backend-scoped `GET /api/reva-os/state` reads
- Documentation upload/preview/download
- Workflow-version upload on the project page
- Eight of ten Command Center projects have no imported workflow export
- Genuine Five9 integration and transcript worker
- Operational modules other than Pipeline, Overview, and deal details still do not consume full published workspace configuration

Engine tests, lint, build, homepage 200, and unauthenticated 401s are not signed-in UI verification. Live store records showing later task review, assignment, workspace creation, clock movement, and reminder generation are also not signed-in UI verification by this handoff.

## 16. What not to do next unless asked

- Do not start the next Real Estate OS module
- Do not redesign Client Workspaces UI as leftover UAT work
- Do not connect n8n, Five9, Podio, Smarter Contact, or Google Drive
- Do not deploy, commit, push, merge, run live SQL, or trigger Sync Inbox
- Do not mutate, archive, or reset PurchRock, Northline, or Cedar Demo
- Do not reset the sandbox unless the user asks
- Do not invent a signed-in session or credentials
- Do not treat mock integration labels as live connections
- Do not mark UAT as passed
- Do not mark task assignment, workspace switching, task review, collaboration feedback, isolation, permission enforcement, CSM-routed visibility, workflow stage-requirement enforcement, or notification timing fully resolved without signed-in UI evidence
- Do not treat the stale 45-test, 103-test, 104-test, 108-test, or 120-test handoff, the UAT store snapshot, the earlier `T-v6m5z8` Submitted for Review snapshot, the earlier `T-7yw69s` Revision Required snapshot, the earlier `T-7yw69s` Submitted for Review snapshot, the earlier perspective `client` snapshot, the earlier `selectedClientId` `purchrock` snapshot, the earlier `selectedClientId` `northline` snapshot, the earlier hash `90A1FC8D...`, or older docs as current
- Do not work in `C:\Users\Admin\efficiency`
- Do not start feature work from a launch-only request
- Do not claim the user's current notification walkthrough is complete

CW-UAT-06, CW-UAT-15, CW-UAT-17, CW-UAT-20, CW-UAT-27, CW-UAT-29, CW-UAT-33, CW-UAT-34, and CW-UAT-50 were repaired or implemented in the sandbox. Overall UAT remains FAIL because signed-in UI is blocked and production isolation is not implemented. Do not treat sandbox membership checks as production authorization. Signed-in Pipeline, Overview, Client Workspaces, and notification timing UI remains unverified. There is no production scheduler.

If the user later asks to finish the recent bugfixes, the remaining work is signed-in verification of task assignment, PurchRock ↔ Northline ↔ Cedar Demo switching, Client / CSM task review, VA revision feedback, Overview visibility of VA submission comments, Client read-only visibility of CSM-routed `T-dkz03v`, the over-ceiling permissions save screen, Pipeline / Overview workflow enforcement, and the six notification timing checks. The current pending review is CSM task `T-dkz03v` with evidence `Synthetic completed work`. Completed Client task `T-7yw69s` still stores evidence `updated evidence`, earlier revision comment `needs more revision`, and later approval comment `Reviewed in sandbox.` Assigned Client task `T-wjp05c` is waiting on the VA. The live store is currently selected on Cedar Demo. Do not invent a session to do that. Do not resubmit or decide live tasks unless the user asks. Do not describe `T-7yw69s` as still `Revision Required` or still `Submitted for Review`.

Suggested next work, without starting it:

1. Let the user finish the signed-in notification walkthrough. If Cedar Demo is still the test workspace, the remaining submit blockers in source are a notification rule and a master template.
2. Record the user's six notification-check results as user-reported evidence, still distinct from agent signed-in verification.
3. After the walkthrough, remaining UAT work is signed-in verification of Client Workspaces, including SOP upload, Draft resubmit, and deal migration. Do not rewrite live records unless the user asks.
4. Production gaps remain: identity-to-workspace authorization, backend-scoped reads, and a real notification scheduler.

Thank you for using a complete handoff. Keep this pack updated from source and verified tests, not from memory.
