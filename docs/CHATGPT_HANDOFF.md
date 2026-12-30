# ChatGPT handoff pack

Copy everything below this line into a new ChatGPT session. It contains no secret values and no passwords.

---

You are continuing work on the Efficiency Tool / REVA Real Estate OS project. Read this entire handoff before proposing changes. Do not invent APIs, tables, credentials, webhook results, or test outcomes. If a fact is marked unverified, keep it unverified. If a document conflicts with current source code or a verified test, the source code and verified test win.

This pack was updated on 30 December 2026 after Lead Generation V4 stabilization. Previous packs are stale where they said HEAD was `2563c6f`, where they said the working tree still held uncommitted Lead Generation V2 work, where they said the suite was 335 passed, where they said Lead Generation V4 was absent, or where they said the suite was 327 passed and 3 failed, where they said `npm test` called the live server on port 1234, where they said `loadOsState()` wrote seed data over a corrupt live store, where they said the suite was 322 passed, where they said Document Center used a narrow details drawer with nine tabs, where they said the suite was 311 or 312 tests, where they said live AI extraction was only an empty Document Center extension point, or where they said `D-6kdt66` was still present in `.data/reva-os.json`. Earlier stale notes below still apply. Previous packs are stale where they said the suite was 296, 284, 275, 268, 260, 249, 248 or 246 tests, where they said Document Center used only a textarea upload, where they said Lead Generation used only synthetic discovery, where they said workspace business rules were unused by qualification, where they said HEAD was `c5fca5c` or `f29efa6`, where they said the Real Estate OS hash was `C40EAB8E226D74D1E1D700287C3998E0471BF9AF059AF7E351D1EBF4D1643711`, where they said Lead Management had no create or search controls, where they said enrichment handoff skipped an existing address, where they said tasks and notifications still used only sandbox role personas, where they said the Real Estate OS hash was `5CDFE4F6EAAE76CAD0DE2749E15637D6454E55063F21779CB00F59C606E87F5A` or `CCFF6B5C2BB3F26864238696CB3E81BE4A77306A22508B9488FC171DFE7FBB6D`, where they said notifications were 37 or 45, where they said Lead Enrichment Mock treated Contact Permission Unknown as ambiguous DNC, where they said re-submitting a lead list had no confirmation control, where they said Lead Enrichment was not registered, where they said the suite was 244 tests, where they said approved handoff only prepared flags, where they said `N8N_LEAD_ENRICHMENT_KEY` was missing, where they said the live directory had 10 accounts and 4 linked Auth users, where they said only one Super Admin existed, where they said the suite was 232 tests or fewer, where they said local recovery could change a designated test-account password from a typed email, where they said `POST /api/accounts/local-recovery-password` was an authorized local reset, where they said recovery was only a stub, where they said signed-in test logins were unconfirmed by the owner, where they said clients could open AI Automation Center, or where they said `GET /api/reva-os/state` always returns the full local file after any sign-in.

Current facts:

- Automated suite after Lead Generation V4 stabilization: 349 passed. Lint completed with existing warnings. Build succeeded.
- Lead Generation V4 local demonstration is on `Sandbox` at starting commit `c7e1677`, with later uncommitted stabilization edits. Live providers remain disabled. Signed-in V4 UI remains unverified.
- `loadOsState()` fails closed if an existing `.data/reva-os.json` cannot be read, parsed, migrated, or recognized as sandbox data. It does not write seed data over that file. Seeding is allowed only when the file is missing on first local bootstrap. The API error is `The Real Estate OS store could not be loaded. The existing file was left unchanged.`
- `npm test` does not call `http://127.0.0.1:1234` and does not mutate the live `.data` stores. Recovery denial checks use an isolated temporary accounts file.
- Document Center V2 local file handling is implemented. The page now uses a compact split view, independent document rows, and Preview, AI Analysis, Review, and History tabs. Architecture: `docs/DOCUMENT_CENTER_ARCHITECTURE.md`. Manual UAT: `docs/DOCUMENT_CENTER_UAT.md`. Malware scanning and production storage are not implemented.
- Contract Intelligence V1 local mock analysis is implemented. Manual UAT: `docs/CONTRACT_INTELLIGENCE_UAT.md`. Live AI and n8n are not connected. No contract-intelligence webhook URL exists.
- Live tracker: `docs/PRODUCT_DEVELOPMENT_ROADMAP.md`. Phase 0 is MANUAL UAT PENDING. Lead Generation Center V1, Lead Generation V2 local foundation, and the Lead Management foundation are AUTOMATED TESTED / MANUAL UAT PENDING.
- Lead Generation V2 consumes applicable published workspace business rules, imports authorized CSV/XLSX datasets, and keeps live providers disabled. Provider comparison: `docs/PROPERTY_DATA_PROVIDERS.md`.
- Lead Management now supports create, search, filter, assignment, and a details drawer. Convert-to-deal is still unimplemented. Live leads remain `L-PR-001` through `L-PR-006` and `L-NL-001`.
- Enrichment handoff now keeps a new lead when the address already exists and flags a shared-address review. Records are not merged.
- Architecture: `docs/LEAD_GENERATION_ARCHITECTURE.md`. Manual UAT: `docs/LEAD_GENERATION_UAT.md`.
- `npm run lint` completed with existing warnings
- `npm run build` succeeded after Document Center V2
- Tasks and Collaboration now shows one compact row per workspace task ID. Review details, comments, and history live in a details drawer. The old duplicated Task Review list and expanded task cards were removed from that page.
- Full audit report: `docs/FULL_SYSTEM_FUNCTIONAL_AUDIT.md`. Overall signed-in product validation remains incomplete. The audit itself did not sign in.
- Lead List Enrichment Mock mode is local. On 28 December 2026 at about 1:11 PM ET, production GET and POST to `/webhook/reva-real-estate-leads/v2` still returned HTTP 404 because n8n reported the webhook is not registered. `.env.local` contains `N8N_LEAD_ENRICHMENT_KEY` and `N8N_LEAD_ENRICHMENT_WEBHOOK_MODE=production`. The key value is not in this pack. The owner still needs to paste that same key into the n8n Header Auth credential and activate the tested workflow. The remote workflow was not modified or activated by the agent.
- Local Mock classification no longer treats Contact Permission Unknown as ambiguous DNC. The local V2.1 n8n export still does. Do not overwrite V2 or V2.1.
- Re-submitting the same lead list is blocked until the user confirms reprocessing. The earlier result stays in Execution history.
- `.data/lead-enrichment/index.json` currently has 5 PurchRock runs. The latest run, `ler-1655d1a2-5d8f-408b-9029-b86fd69af528` at `2026-12-28T18:15:35.766Z`, is Mock Normalize Only, completed, `review_required`, 10 reviewed, 6 normalized, 2 possible duplicate-review, 2 restricted, 3 missing-contact rows, 2 unknown permission, `no_outreach_performed: true`. That store evidence matches the sample expectations. The agent did not independently watch the signed-in click path.
- Local account store: `.data/reva-accounts.json`
- Super Admin bootstrap: complete
- Live directory: 11 accounts, 5 linked Auth users, 6 unlinked synthetic accounts
- Owner approved the live Supabase project for three designated test accounts, then later approved one additional Super Admin Auth user
- Those three test Auth users were created and linked
- Super Admin `super-admin-robert-mendoza` / `robert.mendoza@revaglobal.com` was created and linked on 28 December 2026. Local `mustChangePassword` is now false. The password is not stored
- Passwords are not stored in this pack, docs, or the account JSON
- Original Super Admin `owner-super-admin` was not changed
- The owner confirmed that CSM, VA, and Client test accounts can sign in
- Audit records show a later local recovery password update for CSM Test Account `sim-csm` at `2026-12-23T22:38:54.166Z`. The previous CSM password should be treated as stale. The new password is not stored and must not be invented
- VA and Client test-account passwords were not changed by that local recovery event
- Signed-in role menus were not independently verified in the agent browser
- Real Estate OS hash at this handoff: `072BBFA3A5CCCA20D080E8E5874E63FB7475DDF02AF4CEC4A425364329FA0F2F`. The file was found rewritten at 3:03:34 PM to seed records. Documents are `D-1`, `D-2`, and `D-NL-1`. `D-6kdt66` is missing from the JSON store. Cedar Demo is absent. PurchRock is Draft with `publishedVersion` null. Original leads `L-PR-001` through `L-PR-006` and `L-NL-001` remain. Stored PDF bytes remain under `.data/reva-documents/`. No backup was found. This pass did not restore, reset, rewrite, or delete the store or those leftover PDFs.
- Account store hash at this handoff: `1711E6CB7788B9F45BAD98650A94D11FC400E5007A0357D212F5EB1BF5035F18`. Super Admin records remain present. Passwords and Auth ids were not changed by this pass. `npm test` did not append `recovery.denied`.
- Live `T-nhnra6` “UAT — Account Collaboration.” was earlier observed as Revision Required. After the 3:03:34 PM store rewrite, that task id is no longer in `.data/reva-os.json`. This pass did not recreate it.
- CSM revision of that Client-designated task is denied. The CSM can revise a CSM-created submitted task. Shared review UI now shows the submission and names the designated reviewer.
- Account-mode collaboration now maps authenticated accounts to workspace people. `sim-client-pr` → `pr-client`, `sim-va-pr` → `pr-va-acq`, `sim-csm` → `pr-csm` and `nl-csm`. `sim-multi` on PurchRock is ambiguous and was not guessed. `sim-team-pr` is unmapped because no `client_user` person exists.
- The OS hash changed after the audit hash `5CDFE4F6EAAE76CAD0DE2749E15637D6454E55063F21779CB00F59C606E87F5A`. Current snapshot still has the original 7 leads. Notifications are now 3 because the live file currently contains seed records. The agent did not reset the store in this pass.
- Client Workspaces UAT remains **FAIL**
- Nothing in this work was committed, pushed, or deployed

## 1. What this product is

Local Vite + React + TypeScript app named Efficiency (`package.json` name `efficiency`, version `0.0.0`). Signed-in operations tool with:

- Supabase email/password sign-in. No public sign-up.
- Command Center for automation projects.
- Dead Lead Reactivation V1.2 testing console.
- Acquisitions Call Analyst V2.0 testing console.
- Email Assistant for mailbox review and unsent drafts.
- Real Estate OS sandbox, including Client Workspaces.
- Lead List Enrichment under Lead Management and, for authorized roles, AI Automation Center / AI Tools.
- Local Account Administration, My Profile, Test Accounts, Forgot Password, and recovery simulation.

What it is not:

- Not a production multi-tenant Real Estate OS.
- Not a live n8n, Five9, Podio, Smarter Contact, or Google Drive operations system.
- Not an email sender. The app must never send email. Drafts remain unsent.
- Client Workspaces is a local sandbox configuration center, not production authorization.
- Command Center data is browser `localStorage`, not Supabase.
- Real Estate OS sandbox data is `.data/reva-os.json`, not Supabase.
- Account records are `.data/reva-accounts.json`, not Supabase tables.
- Lead Enrichment runs are `.data/lead-enrichment/`, not Supabase.
- Client / VA / CSM switching is a demonstration perspective. It does not replace sign-in. In account mode, perspective switching is disabled.
- Local recovery password apply is a localhost-only owner-approved test path. It is not production self-service recovery.

## 2. Mandatory folders, URL, and branch

- Work only in `C:\Users\Admin\Desktop\AI Project`.
- Do not start, edit, or deploy from `C:\Users\Admin\efficiency`.
- App URL: `http://127.0.0.1:1234/`
- Vite: host `127.0.0.1`, port `1234`, `strictPort: true`
- Git branch: `Sandbox`
- HEAD commit at the start of the 30 December 2026 pass: `c7e1677` on `Sandbox`. Local `Sandbox` matched `origin/Sandbox`.
- Working tree is dirty with uncommitted Lead Generation V4 stabilization edits. Do not commit, push, merge, or deploy unless the user explicitly asks.

Verified on 28 December 2026, this handoff pass:

- Port 1234 owner during this layout pass: PID 21784, Vite from `C:\Users\Admin\Desktop\AI Project\node_modules\vite\bin\vite.js --host 127.0.0.1 --port 1234 --strictPort`
- Homepage returned HTTP 200
- Agent browser last showed Sign in. No credentials were invented.

## 3. Local-only and approval rules

Permanent rules: `AGENTS.md`. Current status: `docs/`.

Do not do any of the following without explicit user approval:

- Push, merge, or publish to GitHub
- Deploy the app, Edge Functions, or n8n workflows
- Activate or overwrite a live n8n workflow
- Run SQL that changes a live database
- Delete data
- Trigger a live inbox scan or other live automation
- Send communications, initiate calls, or modify CRM records
- Apply `supabase/migrations/20261223160000_account_access.sql`
- Create any live Auth user other than the three designated test accounts, unless the owner explicitly approves another named account
- Modify the Super Admin account `owner-super-admin` / `johnsen.esconde@revaglobal.com`
- Reset `.data/reva-os.json`, `.data/reva-accounts.json`, or `.data/lead-enrichment/`
- Undo Super Admin bootstrap
- Change hosted Supabase Site URL, redirect allowlist, recovery template, SMTP, or Auth password policy
- Send a live recovery email
- Change VA or Client test-account passwords unless the owner asks
- Trigger paid Lead Enrichment / Firecrawl research
- Run Lead Enrichment Connected Test until the owner approves a synthetic Normalize Only request after the webhook is active

Secrets stay in server-side environment files. Never print secret values. Never put the service-role key in a `VITE_` variable.

## 4. Tech stack and versions

Verified from `package.json` and `npm ls --depth=0` on 28 December 2026:

- Node.js v26.15.0
- npm 11.21.3
- Vite 8.4.4
- React 19.3.1
- react-dom 19.3.1
- TypeScript 7.0.2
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
- oxlint 1.98.0
- `@types/node` 26.6.12
- `@types/react` 19.3.4
- `@types/react-dom` 19.3.0

App shape:

- `"type": "module"`
- Path alias `@` -> `./src`
- Entry: `src/main.tsx` -> `src/App.tsx` -> signed-in `src/shell/workspace.tsx`
- Tests: Node test runner with `--experimental-strip-types`
- Local backend: Vite middleware plugins, not Express
- TypeScript target: ES2023, `jsx: react-jsx`, `noEmit: true`

Vite plugins in `vite.config.ts`:

- `@vitejs/plugin-react`
- `@tailwindcss/vite`
- `deadLeadPlugin`
- `acquisitionsPlugin`
- `leadEnrichmentPlugin`
- `revaOsPlugin`
- `accountPlugin`

Commands:

```powershell
$env:Path = "C:\Program Files\nodejs;" + $env:Path
Set-Location "C:\Users\Admin\Desktop\AI Project"
npm run dev -- --host 127.0.0.1 --port 1234 --strictPort
npm test
npm run lint
npm run build
```

Latest verified commands on 28 December 2026: `npm test` 249 passed, `npm run lint` completed with existing warnings, `npm run build` succeeded.

## 5. Environment variable names only

Present and set in `.env.local` on this pass. Values are omitted:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `N8N_BASE_URL`
- `N8N_DEAD_LEAD_WEBHOOK_MODE`
- `N8N_REACTIVATION_KEY`
- `N8N_ANALYSIS_KEY`
- `N8N_FIVE9_RELAY_KEY`
- `ACCOUNT_PROVISIONING_APPROVED`
- `ACCOUNT_LIVE_PROJECT_TEST_ACCOUNTS_APPROVED`
- `SUPABASE_SERVICE_ROLE_KEY`
- `N8N_LEAD_ENRICHMENT_KEY`
- `N8N_LEAD_ENRICHMENT_WEBHOOK_MODE`

Also named in `.env.example`, not necessarily set:

- `N8N_WEBHOOK_URL`
- `N8N_TRIGGER_SECRET`
- `EFFICIENCY_INGESTION_SECRET`
- `EFFICIENCY_APP_URL`
- `SUPABASE_TEST_URL`

The service-role key is server-only. Do not ask the user to paste it into chat.

## 6. Authentication and accounts

Browser sign-in uses Supabase email/password through `src/lib/supabase.ts`. Local APIs verify the Bearer token with Supabase Auth `/auth/v1/user` and use `user.id`. Email is not the identity key.

Access modes:

- Demonstration: only while bootstrap is incomplete
- Account: signed-in user id matches `authUserId`
- Denied: suspended, invitation pending, revoked/expired temporary access, or unmapped after bootstrap
- Password change required: temporary password still pending

Bootstrap is complete. Demonstration mode is no longer the live path. Unmapped signed-in users are denied.

Protected Super Admin:

- Account id: `owner-super-admin`
- Email: `johnsen.esconde@revaglobal.com`
- Role: Super Admin
- Status: Active
- Linked: yes
- Do not change id, Auth user id, email, password, role, permissions, memberships, or status

Additional Super Admin created on 28 December 2026 after owner approval:

- Account id: `super-admin-robert-mendoza`
- Email: `robert.mendoza@revaglobal.com`
- Role: Super Admin
- Status: Active
- Linked: yes
- Local `mustChangePassword` is now false
- Password was not stored

Designated test accounts:

| Account | Local id | Email | Role | Workspaces | Status | Auth | Password status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CSM Test Account | `sim-csm` | `csm@example.test` | CSM | PurchRock, Northline | Active | Linked | changed; later updated by local recovery |
| VA Test Account | `sim-va-pr` | `purchrock.va@example.test` | VA | PurchRock | Active | Linked | changed |
| Client Test Account | `sim-client-pr` | `purchrock.admin@example.test` | Client Administrator | PurchRock | Active | Linked | changed |

PurchRock staff assignment: CSM `sim-csm`; VAs `sim-va-pr`, `sim-multi`. Northline staff assignment: CSM `sim-csm`; VA `sim-multi`.

Other synthetic accounts remain unlinked: `sim-super-admin`, `sim-client-nl`, `sim-team-pr`, `sim-multi`, `sim-pending`, `sim-suspended`. Do not create live Auth users for them.

Password policy in `src/accounts/passwords.ts`:

- At least 12 characters
- Uppercase, lowercase, number, and symbol
- Recent auth window: 15 minutes
- Designated test accounts are reusable and do not expire after 24 hours
- `mustChangePassword` is false for the three designated accounts

### Live Forgot Password

Forgot Password uses Supabase Auth `resetPasswordForEmail`, recovery-session handling, and `updateUser`. The confirmation is generic. Trusted redirects are `http://127.0.0.1:1234/` and `http://localhost:1234/`. A recovery session cannot open the private workspace or read private account and Real Estate OS APIs. After success, the app signs out and requires a fresh sign-in. This app does not claim immediate global token revocation unless the provider does so. Recovery does not change role, memberships, or Super Admin. Hosted Site URL, redirect allowlist, template, SMTP, and provider password policy remain unverified. Do not click **Send recovery link** during routine testing.

### Recovery simulation

On the local Efficiency address, **Start recovery simulation** walks Forgot password, simulation inbox, Reset password, and success without sending email and without changing any password. `POST /api/accounts/local-recovery-password` now denies unauthenticated password changes. A typed email is not authorization. Localhost is not authorization.

Designated test-account passwords can be changed only in Super Admin Test Accounts after recent authentication and confirmation. Super Admin cannot be changed. Actual Forgot Password still requires a verified Supabase recovery session.

My Profile Change password is a separate signed-in flow and requires the current password.

Account APIs:

- `POST /api/accounts/recovery-request` is unauthenticated, rate-limited, and returns a generic confirmation
- `POST /api/accounts/local-recovery-password` denies unauthenticated password changes and does not call Auth admin methods
- `GET /api/accounts/me`
- `GET|POST /api/accounts/profile`
- `POST /api/accounts/password-changed`
- `POST /api/accounts/recovery-completed`
- `GET /api/accounts/team`
- `GET|POST /api/accounts/requests`
- `GET /api/accounts/setup`
- `GET /api/accounts/directory`
- `POST /api/accounts/action`
- `POST /api/accounts/test-action`

Test-account actions are Super Admin only, limited to the three designated ids, and refuse the Super Admin account. Live provisioning uses the approved live project URL and the server-only service-role key. Invitation emails are not sent. Live recovery email sending was not exercised.

Role ceilings:

- Super Admin: Command Center, Email Assistant, Real Estate OS, Account Administration, Integrations
- CSM, Client Administrator, Client Team Member, VA: Real Estate OS only

Account-mode Real Estate OS maps roles to perspectives: VA -> va, CSM/Super Admin -> csm, Client roles -> client. The browser cannot switch perspective in account mode.

Account-mode collaboration maps authenticated accounts to workspace people. `sim-client-pr` acts as `pr-client`, `sim-va-pr` as `pr-va-acq`, and `sim-csm` as `pr-csm`. A Client-created task stays a Client review. A CSM-created task stays a CSM review. Signed-in collaboration across the three test logins is unverified in the agent browser. The owner is currently running that UAT and reported a CSM revision failure on Client-created `T-nhnra6`.

Important files:

- `src/App.tsx`
- `src/accounts/`
- `src/accounts/recovery.ts`
- `src/accounts/recovery-screens.tsx`
- `src/accounts/password-fields.tsx`
- `src/accounts/my-profile.tsx`
- `src/accounts/navigation.ts`
- `src/accounts/test-accounts.ts`
- `src/accounts/test-account-center.tsx`
- `src/accounts/account-admin.tsx`
- `src/accounts/authorize.ts`
- `src/accounts/engine.ts`
- `server/account-plugin.ts`
- `server/account-store.ts`
- `server/auth.ts`
- `server/auth-provisioning.ts`
- `server/product-access.ts`
- `tests/accounts.test.ts`
- `tests/accounts-phase2.test.ts`
- `tests/accounts-test-logins.test.ts`
- `tests/navigation.test.ts`
- `tests/recovery.test.ts`

## 7. Recent account work, in order

1. Local account directory, Account Administration, authenticated `/api/accounts/` routes. Suite went from 159 to 178.
2. Account linking now uses the current verified session. Super Admin setup UI was added. Owner later completed bootstrap. Suite 186.
3. Account Ecosystem Phase 2: Super Admin-only security authority, view-only Team and Permissions for non-admins, team-member requests, Test Account Center, temporary passwords, My Profile. Suite 201. Provisioning was mocked.
4. Mock CSM sign-in failed because mock Auth ids cannot sign in to live Supabase. Mock link was removed. Mock passwords are no longer presented as working Sign in credentials. Suite 202.
5. Owner approved the live project for the three designated test accounts only. Local records were renamed. Suite 212.
6. Service-role key was configured locally. The three live Auth users were created with confirmed email and linked by Auth user id. Super Admin Auth identity was rechecked and left unchanged.
7. Audit records show Super Admin assigned reusable passwords to all three test accounts. Passwords were not stored.
8. Role-based navigation and module access. Suite 221.
9. Forgot Password and account recovery using Supabase Auth. Suite 230. Mocked tests did not send mail.
10. Local recovery test path so the screens can be walked without sending mail. Suite 231.
11. Owner approved applying a typed local-recovery password to the three designated test accounts only. Super Admin stays protected. Suite 232.
12. Audit now shows one local recovery password update for `sim-csm`. The agent did not perform that live password change. The new CSM password is unknown to this pack.
13. Password recovery security hardening removed unauthenticated password changes. Recovery simulation no longer changes Auth passwords. Suite 235. Direct unauthenticated requests to the old local reset endpoint returned 401.
14. Additional Super Admin `super-admin-robert-mendoza` was created after owner approval. Original Super Admin was not changed.

## 7c. Recent Lead List Enrichment work

1. Original n8n export preserved at `docs/n8n/REVA_Real_Estate_Lead_List_Enrichment_V2.json`.
2. Local V2.1 candidate written beside it at `docs/n8n/REVA_Real_Estate_Lead_List_Enrichment_V2_1.json`. It was not imported or activated by the agent.
3. Local module added under Lead Management and AI Automation Center, sharing `/api/lead-enrichment/` routes.
4. Mock path, CSV/XLSX preview, Normalize Only, Business Enrichment, Process Lead List, results dashboard, review queue, CSV download, and execution history were added.
5. Approved handoff now appends Lead Management records without overwrite or outreach.
6. Super Admin, CSM, VA, and Client permission checks were added and covered by automated tests. Suite 246.
7. A local `N8N_LEAD_ENRICHMENT_KEY` was generated and stored in `.env.local`. The value is not in this pack.
8. Live Connected Test is still blocked because n8n reports the production webhook is not registered.
9. Full system functional audit found that Contact Permission `Unknown` was treated as ambiguous DNC. Local Mock classification was fixed. Sample fixture: `tests/fixtures/REVA_Lead_Enrichment_Sample_10_Leads.csv`. Suite 248.
10. First Name and Last Name now appear in default header mapping.
11. Re-submitting the same list was blocked with “Confirm reprocessing,” but the UI had no confirmation control. The screen now shows **I confirm reprocessing this previously submitted lead list** and **Reprocess Lead List**, and sends `reprocess_authorized`. Suite 249.
12. Latest local Mock Normalize Only run of 10 rows completed with the expected sample counts and no outreach.

## 7d. Full system functional audit, 28 December 2026

Report: `docs/FULL_SYSTEM_FUNCTIONAL_AUDIT.md`.

Audit inventory: 122 functions. 108 tested. 69 PASS. 7 FAIL. 3 FIXED. 14 BLOCKED. 14 NOT IMPLEMENTED. 15 UNVERIFIED.

The application is not fully functioning as intended. Strongest local evidence: public auth gates, unauthenticated 401s, engine-tested Client Workspaces / collaboration / workflow / notifications, and Mock Lead Enrichment.

Confirmed remaining gaps:

- Signed-in UI was blocked in the agent browser
- Lead Management does not consume published business rules
- Lead Management has no create, search, assign, qualify, or convert-to-deal controls
- Underwriting shows asking price only; no ROI calculation
- Document Center V2 now accepts local fictional PDF, DOCX, and image uploads. Signed-in Document Center UI remains unverified. Production storage is not implemented.
- Deal creation / Universal Deal ID generator is not implemented
- Engine mapping now binds authenticated accounts to workspace people. Signed-in confirmation of that mapping is still outstanding
- Lead Enrichment production webhook is not registered
- V2.1 n8n export still treats unknown consent as ambiguous DNC
- No production scheduler, RLS, or production multi-tenant authorization
- Follow-Up Assistant is not implemented
- Ten placeholder automations remain Not Implemented

A controlled demonstration is possible only as a labeled local sandbox walkthrough with the owner signing in. The product is not production-ready.

## 7a. Role-based navigation

Canonical registry: `src/accounts/navigation.ts`. Unknown modules and pages are denied. Account mode uses the authenticated platform role, not a browser perspective.

- Super Admin keeps Command Center, Email Assistant, Settings, Account Administration, and the full Real Estate OS operations menu.
- CSM sees Real Estate OS only, limited to assigned workspaces, including AI Automation Center monitoring and Authorized Client Configuration.
- Client Administrator sees Company Profile for the own workspace and does not see AI Automation Center, Command Center, Email Assistant, or Account Administration.
- Client Team Member uses the narrower `client_user` workspace grants and does not automatically receive Client Admin pages such as Reports or Company Profile.
- VA sees My Tasks, My Submissions, My Performance, and responsibility-based operational modules. The PurchRock VA test account currently maps to the acquisitions VA persona, so it also sees Lead Management, Acquisitions, Deal Pipeline, Underwriting, and AI Tools.
- Direct hash routes such as `#/reva/automations` are denied when the role cannot open that page.
- Account-mode state projection removes unauthorized automation cards, integration records, internal notes, and notification links.
- Production RLS remains unverified.

## 7b. Recovery screens and security

Screens:

- Sign in
- Forgot password
- Check your inbox
- Reset password
- Recovery link expired / invalid
- Password reset successful
- Local recovery test successful

Security rules already implemented:

- Generic confirmation; no account enumeration
- Trusted local redirects only
- Recovery session cannot open the private dashboard
- No client-submitted recovery-completed flag
- Password confirmation, show/hide, and live policy checklist
- 60-second resend cooldown and provider rate-limit handling
- Safe audit events without passwords or tokens
- Super Admin protection
- Suspended accounts stay denied after a recovery audit event
- Email Assistant and n8n are not used for recovery mail

Public audit checks on 28 December 2026:

- Invalid sign-in showed a generic failure
- Direct hashes `#/command/overview`, `#/reva/leads`, and `#/email/overview` stayed on Sign in
- Recovery simulation opened without sending mail
- A short recovery password was rejected
- Unauthenticated private APIs returned 401

## 8. Real Estate OS current state

Local store: `.data/reva-os.json`

This handoff read the file and did not write it.

- Hash: `072BBFA3A5CCCA20D080E8E5874E63FB7475DDF02AF4CEC4A425364329FA0F2F`
- `selectedClientId`: `purchrock`
- Store perspective field: `client`
- `simulatedNow`: `2026-12-21T14:00:00.000Z`
- Clients: PurchRock Demo, Northline Demo
- Tasks: 4
- Leads: 7 (`L-PR-001` through `L-PR-006`, `L-NL-001`)
- Deals: 7
- Notifications: 3
- Automations: 13, including `lead-list-enrichment`
- Documents: `D-1`, `D-2`, `D-NL-1`
- Cedar Demo, `D-6kdt66`, and earlier live UAT tasks are absent after the 3:03:34 PM rewrite. This pass did not restore the store.

Implemented locally and engine-tested, signed-in UI still unverified in the agent browser:

- Workspace isolation and permissions matrix
- Task assignment, VA submission, reviewer revision, approval
- VA and reviewer comments on Overview, Tasks, Approval Center, deal drawer
- Published workflow enforcement and deal migration
- Notification timing from published rules and the simulated clock
- Workspace readiness listing every missing item
- SOP `.txt` / `.md` upload as untrusted text
- Submit from Published requires a new Draft

Account-mode `GET /api/reva-os/state` is projected through `projectOsState()`. Demonstration mode can still return sandbox records only while bootstrap is incomplete. Production RLS is not applied.

Client Workspaces UAT remains FAIL because signed-in UI was not verified and production isolation is not implemented.

Do not reset this store.

## 9. Other product surfaces

Command Center:

- Browser `localStorage` key `efficiency-command-center:${email}`
- Closed to CSM, Client, and VA accounts

Email Assistant:

- Mailbox review and unsent drafts
- Closed unless the account has `email_assistant`
- App must never send email

Dead Lead and Acquisitions:

- Authenticated local `/api/dead-lead/` and `/api/acquisitions/` routes
- Browser never receives n8n secrets
- HTTP success is not a passed automation test
- Live n8n passes remain unverified in current status docs

Lead List Enrichment:

- Shared module under Lead Management and, for Super Admin, CSM, and the PurchRock acquisition VA, AI Automation Center / AI Tools
- Authenticated local `/api/lead-enrichment/` routes: status, preview, run, runs, download, review, handoff
- Mock mode is the safe local path
- Connected Test POSTs JSON `sheets` to `/webhook/reva-real-estate-leads/v2` with server-only `X-REVA-KEY`
- On 28 December 2026 the production webhook still returned HTTP 404, not registered
- `N8N_LEAD_ENRICHMENT_KEY` is set in `.env.local`. Do not print the value
- Owner still needs to put the same key in the n8n Header Auth credential as `X-REVA-KEY` and activate the tested workflow
- Duplicate fingerprint protection remains. Completed or in-flight runs of the same workspace + mode + sheet content require `reprocess_authorized: true`
- Approved handoff appends Lead Management records and does not overwrite existing leads or send outreach
- Sample CSV expectations after local Mock Normalize Only: 10 total, 6 normalized, 2 duplicate-review, 2 restricted, 3 missing or invalid contact, 2 shared-property records, 2 unknown permission, no outreach
- Beginner UAT steps are in `docs/TESTING.md`
- Files: `src/reva-os/lead-enrichment.tsx`, `src/reva-os/lead-enrichment-core.ts`, `src/reva-os/lead-enrichment-access.ts`, `server/lead-enrichment-plugin.ts`, `server/lead-enrichment-store.ts`, `tests/lead-enrichment.test.ts`, `tests/fixtures/REVA_Lead_Enrichment_Sample_10_Leads.csv`
- Local workflow exports: `docs/n8n/REVA_Real_Estate_Lead_List_Enrichment_V2.json` and `docs/n8n/REVA_Real_Estate_Lead_List_Enrichment_V2_1.json`
- Limits: 200 Normalize Only rows, 10 Business Enrichment rows, 2 MB
- Modes: `normalize_only` and `enrich`
- Enrich requires `public_business_research_authorized: true`

Five9:

- Local relay `POST /api/integrations/five9/events`
- Prepared Edge Function `five9-events` is not deployed

Do not trigger live automations, inbox scans, paid enrichment, or n8n from a context-only request.

## 10. Tests

Current suite files:

- `tests/integration.test.ts`
- `tests/dead-lead.test.ts`
- `tests/acquisitions.test.ts`
- `tests/accounts.test.ts`
- `tests/accounts-phase2.test.ts`
- `tests/accounts-test-logins.test.ts`
- `tests/navigation.test.ts`
- `tests/recovery.test.ts`
- `tests/reva-os.test.ts`
- `tests/reva-os-workspaces.test.ts`
- `tests/reva-os-tasks.test.ts`
- `tests/reva-os-task-workspace.test.ts`
- `tests/reva-os-review.test.ts`
- `tests/reva-os-csm-revision.test.ts`
- `tests/reva-os-feedback.test.ts`
- `tests/reva-os-permissions.test.ts`
- `tests/reva-os-workflow.test.ts`
- `tests/reva-os-notifications.test.ts`
- `tests/reva-os-readiness.test.ts`
- `tests/reva-os-uat.test.ts`
- `tests/lead-enrichment.test.ts`
- `tests/lead-generation.test.ts`
- `tests/lead-generation-v2.test.ts`
- `tests/document-center-v2.test.ts`
- `tests/contract-intelligence-v1.test.ts`
- `tests/reva-os-store.test.ts`

Account and recovery tests are fixture/mocked tests. They are not signed-in proof that the three test logins work, and they are not proof of real recovery-email delivery. Passing automated tests is not proof that the signed-in UI works.

## 11. Current dirty tree

Current uncommitted changes on top of `2563c6f`. Confirm with `git status` before committing. Do not commit unless asked.

Lead Generation V2 added or changed at least:

- `src/reva-os/lead-generation-v2.ts`, `src/reva-os/property-data-adapter.ts`
- `src/reva-os/lead-generation.tsx`, `src/reva-os/lead-generation-core.ts`, `src/reva-os/lead-actions.ts`, `src/reva-os/lead-model.ts`
- `src/reva-os/types.ts`, `src/reva-os/engine.ts`, `src/reva-os/seed.ts`, `src/reva-os/workspace-config.ts`, `src/reva-os/workspace-defaults.ts`, `src/reva-os/workspaces.tsx`, `src/reva-os/reva-os.tsx`
- `src/accounts/authorize.ts`, `server/reva-os-plugin.ts`, `package.json`
- `tests/lead-generation-v2.test.ts`, `tests/fixtures/REVA_Lead_Generation_V2_Sample.csv`
- docs listed in this handoff, plus `docs/LEAD_GENERATION_ARCHITECTURE.md`, `docs/LEAD_GENERATION_UAT.md`, and `docs/PROPERTY_DATA_PROVIDERS.md`

`supabase/.temp/` remains untracked. `.data/` and `.env.local` are gitignored.

`.data/` and `.env.local` are gitignored.

## 12. What to do next

The owner confirmed the three designated test accounts can sign in. Forgot Password is implemented locally. Recovery simulation does not change passwords. The next unfinished objectives are:

1. Sign in as CSM Test Account with the current password. The previous CSM password is stale after the local recovery update. Confirm Assigned Client Workspaces, AI Automation Center monitoring, PurchRock and Northline, and no Command Center / Email Assistant / Account Administration.
2. Sign in as VA Test Account and confirm My Tasks, My Submissions, AI Tools, PurchRock-only scope, and no Transaction Coordination or testing consoles.
3. Sign in as Client Test Account and confirm Company Profile, no AI Automation Center, and denial of `#/reva/automations`.
4. Exercise Client assign -> VA submit -> Client revision -> VA sees comments -> notifications. For the CSM path, use a CSM-assigned task. On Client-created `T-nhnra6`, the CSM should see Maya Chen named as the designated reviewer. Do not reset the store. Do not mark signed-in collaboration UAT passed until the owner completes the manual test.
5. Confirm Super Admin still signs in and still has Account Administration.
6. Continue Lead List Enrichment signed-in UAT with Mock and Normalize Only. If the same list was already processed, confirm reprocessing. Do not run paid enrichment.
7. After approval, paste the existing `N8N_LEAD_ENRICHMENT_KEY` from `.env.local` into the n8n Header Auth credential as `X-REVA-KEY`, activate the already tested Lead List Enrichment workflow without overwriting it, then run one synthetic Normalize Only Connected Test. Align a new local n8n export with the Unknown-permission DNC fix; do not overwrite V2 or V2.1.
8. After approval, configure hosted Supabase recovery redirects for the local Efficiency URL. Do not use `example.test` addresses for real mail. Do not send recovery mail until an owner-approved mailbox is named.
9. After that mailbox test, confirm the recovered account still has the same role and workspaces, and that Super Admin was not changed.
10. Complete the signed-in account-identity checklist in `docs/FULL_SYSTEM_FUNCTIONAL_AUDIT.md`. Engine mapping is in place. Do not mark signed-in UAT passed without evidence.
11. Complete signed-in Lead Generation V1, V2, and V4 UAT in `docs/LEAD_GENERATION_UAT.md`. Do not mark ACCEPTED without that evidence.
12. Do not enable any live property provider until the owner approves the access list in section 12a.
13. Complete Phase 0 signed-in UAT. Do not close findings without evidence.
14. Re-run Document Center UAT with the fictional files in `tests/fixtures/document-center-uat`. Follow `docs/FICTIONAL_UAT_FILES.md`. Sign in as VA Test Account, open Real Estate OS → Document Center, stay in PurchRock, and upload `FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek.pdf` to deal `PR-2026-005`. Do not restore `.data/reva-os.json`. Do not mark UAT passed until the signed-in checklist is actually completed.

## 12a. External access required before any live property provider

Do not enable these until the owner approves each item. No credentials are stored in this pack.

- ATTOM: developer account, private API key, approved paid or trial plan, and confirmation that `apikey` header use is allowed for this product
- Regrid: account token, approved plan, usage-cap confirmation, and caching-policy acceptance
- Estated/ATTOM migration path: confirm whether existing Estated tokens or the replacement ATTOM portal will be used after the documented Q1 2027 portal change
- Philadelphia DOR / OPA or another named county source: written permission or confirmed public-license terms, a chosen download or API method, and a field-mapping review
- Server-side secret storage for any approved key. Do not put provider secrets in frontend code or `VITE_` variables
- A production scheduler, if automatic discovery is later required. Local V2 schedules are not that scheduler
- Explicit approval before any live call, paid usage, or public-dataset ingestion

Do not invent credentials. Do not print passwords. Do not create more Auth users. Do not modify Super Admin.

## 13. Remaining blockers and unverified items

- The owner confirmed the three test accounts can sign in. Signed-in role menus were not independently verified in the agent browser
- CSM Test Account password was updated by local recovery. The new password is not in this pack
- Signed-in Client Workspaces UAT remains FAIL
- Signed-in confirmation of account-to-person mapping is outstanding. Engine mapping is implemented. `sim-multi` on PurchRock remains ambiguous until a Super Admin records an explicit mapping
- Signed-in confirmation of the CSM revision UI repair is outstanding. Engine tests passed. The agent browser showed Sign in
- Signed-in confirmation of the redesigned Tasks and Collaboration page is outstanding. Automated workspace tests passed. The agent browser showed Sign in
- Lead Generation Center V1, the V2 local foundation, and the V4 local demonstration are implemented and waiting for signed-in UAT. Convert-to-deal remains unimplemented. Live property providers are not enabled. V4 SQL was not applied. The V4 webhook was not imported or activated.
- Applied RLS, MFA, and production multi-tenant authorization are not done
- Proposed account SQL was not applied
- Live n8n Dead Lead / Acquisitions passes remain unverified
- Lead List Enrichment production webhook is still not registered. The local key is set. Connected Test cannot succeed until the tested workflow is active and the same key is saved in n8n Header Auth
- Signed-in Lead Enrichment UI remains unverified in the agent browser. Local run history shows a later completed Mock Normalize Only sample run
- Full system functional audit on 28 December 2026 did not sign in. Public auth gates passed. Signed-in module UI remains unverified
- Five9 Edge Function is not deployed
- Invitation email sending is not enabled. Recovery mail, if later approved, must come from Supabase Auth. This app and the Email Assistant still must not send email
- Hosted Supabase recovery Site URL, redirect allowlist, template, SMTP, and provider password policy are unverified
- Signed-in live recovery completion and real recovery-email delivery are unverified
- Hosted recovery configuration and a live recovery-session walkthrough remain unverified. Recovery simulation is not a password change
- `.data/reva-os.json` currently contains seed sandbox records only. `D-6kdt66` is missing. Do not restore or rewrite that file unless the owner asks.
- Document Center UAT remains open. Re-run it with fictional files in `tests/fixtures/document-center-uat`. Do not mark it passed without signed-in evidence.
- Lead Management convert-to-deal, underwriting calculations, and deal creation are not implemented. Document Center V2 local fictional upload is implemented; production storage is not.

## 14. Documents to read

- `AGENTS.md`
- `docs/PROJECT_STATUS.md`
- `docs/ARCHITECTURE.md`
- `docs/ACCOUNT_ARCHITECTURE.md`
- `docs/ACCOUNT_PERMISSIONS.md`
- `docs/ACCOUNT_BOOTSTRAP.md`
- `docs/ACCOUNT_LIFECYCLE.md`
- `docs/TESTING.md`
- `docs/REAL_ESTATE_OS_ARCHITECTURE.md`
- `docs/CLIENT_WORKSPACES_UAT.md`
- `docs/AUTOMATION_REGISTRY.md`
- `docs/FULL_SYSTEM_FUNCTIONAL_AUDIT.md`
- `docs/CHATGPT_HANDOFF.md`
- `docs/CHANGELOG.md`
