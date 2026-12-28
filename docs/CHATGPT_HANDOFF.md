# ChatGPT handoff pack

Copy everything below this line into a new ChatGPT session. It contains no secret values and no passwords.

---

You are continuing work on the Efficiency Tool / REVA Real Estate OS project. Read this entire handoff before proposing changes. Do not invent APIs, tables, credentials, webhook results, or test outcomes. If a fact is marked unverified, keep it unverified. If a document conflicts with current source code or a verified test, the source code and verified test win.

This pack was updated on 28 December 2026 after Lead List Enrichment local integration. Previous packs are stale where they said Lead Enrichment was not registered, where they said the suite was 235 tests, where they said the live directory had 10 accounts and 4 linked Auth users, where they said only one Super Admin existed, where they said the suite was 232 tests or fewer, where they said local recovery could change a designated test-account password from a typed email, where they said `POST /api/accounts/local-recovery-password` was an authorized local reset, where they said recovery was only a stub, where they said signed-in test logins were unconfirmed by the owner, where they said clients could open AI Automation Center, or where they said `GET /api/reva-os/state` always returns the full local file after any sign-in.

Current facts:

- Automated suite: 244 tests after Lead List Enrichment
- Lead List Enrichment Mock mode is local. Connected Test and live n8n are unverified. V2.1 was not imported or activated.
- `npm run lint` completed with existing warnings
- `npm run build` succeeded on this handoff pass
- Local account store: `.data/reva-accounts.json`
- Super Admin bootstrap: complete
- Live directory: 11 accounts, 5 linked Auth users, 6 unlinked synthetic accounts
- Owner approved the live Supabase project for three designated test accounts, then later approved one additional Super Admin Auth user
- Those three test Auth users were created and linked
- Super Admin `super-admin-robert-mendoza` / `robert.mendoza@revaglobal.com` was created and linked on 28 December 2026. First sign-in must change the temporary password. The password is not stored
- Passwords are not stored in this pack, docs, or the account JSON
- Original Super Admin `owner-super-admin` was not changed
- The owner confirmed that CSM, VA, and Client test accounts can sign in
- Audit records show a later local recovery password update for CSM Test Account `sim-csm` at `2026-12-23T22:38:54.166Z`. The previous CSM password should be treated as stale. The new password is not stored and must not be invented
- VA and Client test-account passwords were not changed by that local recovery event
- Signed-in role menus were not independently verified in the agent browser
- Real Estate OS hash: `6989521223FD021DB8009804F25908C15441996220EA0E1FD57825A00A897272`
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
- Local Account Administration, My Profile, Test Accounts, Forgot Password, and recovery simulation.

What it is not:

- Not a production multi-tenant Real Estate OS.
- Not a live n8n, Five9, Podio, Smarter Contact, or Google Drive operations system.
- Not an email sender. The app must never send email. Drafts remain unsent.
- Client Workspaces is a local sandbox configuration center, not production authorization.
- Command Center data is browser `localStorage`, not Supabase.
- Real Estate OS sandbox data is `.data/reva-os.json`, not Supabase.
- Account records are `.data/reva-accounts.json`, not Supabase tables.
- Client / VA / CSM switching is a demonstration perspective. It does not replace sign-in. In account mode, perspective switching is disabled.
- Local recovery password apply is a localhost-only owner-approved test path. It is not production self-service recovery.

## 2. Mandatory folders, URL, and branch

- Work only in `C:\Users\Admin\Desktop\AI Project`.
- Do not start, edit, or deploy from `C:\Users\Admin\efficiency`.
- App URL: `http://127.0.0.1:1234/`
- Vite: host `127.0.0.1`, port `1234`, `strictPort: true`
- Git branch: `Sandbox`
- HEAD commit: `f29efa6` Save Client Workspaces sandbox work so review can continue on Sandbox.
- Working tree is dirty and uncommitted. Do not commit, push, merge, or deploy unless the user explicitly asks.

Verified on 23 December 2026, this handoff pass:

- Port 1234 owner: Vite from `C:\Users\Admin\Desktop\AI Project`
- Homepage returned HTTP 200
- Unauthenticated `/api/accounts/me`, `/api/accounts/directory`, and `/api/reva-os/state` returned 401
- Agent browser last showed Sign in / recovery screens. No credentials were invented.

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
- Reset `.data/reva-os.json` or `.data/reva-accounts.json`
- Undo Super Admin bootstrap
- Change hosted Supabase Site URL, redirect allowlist, recovery template, SMTP, or Auth password policy
- Send a live recovery email
- Change VA or Client test-account passwords unless the owner asks

Secrets stay in server-side environment files. Never print secret values. Never put the service-role key in a `VITE_` variable.

## 4. Tech stack and versions

Verified from `package.json` and `npm ls --depth=0` on 23 December 2026:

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

This handoff pass: `npm test` 232 passed, `npm run lint` completed with existing warnings, `npm run build` succeeded.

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
- Workspaces: PurchRock, Northline, Cedar Demo
- Linked: yes
- Do not change id, Auth user id, email, password, role, permissions, memberships, or status

Additional Super Admin created on 28 December 2026 after owner approval:

- Account id: `super-admin-robert-mendoza`
- Email: `robert.mendoza@revaglobal.com`
- Role: Super Admin
- Status: Active
- Linked: yes
- First sign-in must change the temporary password
- Password was not stored

Designated test accounts, live snapshot 23 December 2026:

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

Account-to-person mapping is still role/workspace based. Real Estate OS tasks and notifications use sandbox people such as `pr-client` Maya Chen, `pr-va-acq` Jordan Hale, and `pr-csm` Alex Rivera. They are not yet keyed to the new Auth account ids. Signed-in collaboration across the three test logins is unverified.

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

## 8. Real Estate OS current state

Local store: `.data/reva-os.json`

This handoff read the file and did not write it.

- Hash: `6989521223FD021DB8009804F25908C15441996220EA0E1FD57825A00A897272`
- `selectedClientId`: `purchrock`
- Store perspective field: `csm`
- `simulatedNow`: `2026-12-22T00:00:00.000Z`
- Clients: PurchRock Demo, Northline Demo, Cedar Demo
- Tasks: 8
- Notifications: 33

Implemented locally and engine-tested, signed-in UI still unverified:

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

Five9:

- Local relay `POST /api/integrations/five9/events`
- Prepared Edge Function `five9-events` is not deployed

Do not trigger live automations, inbox scans, or n8n from a context-only request.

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
- `tests/reva-os-review.test.ts`
- `tests/reva-os-feedback.test.ts`
- `tests/reva-os-permissions.test.ts`
- `tests/reva-os-workflow.test.ts`
- `tests/reva-os-notifications.test.ts`
- `tests/reva-os-readiness.test.ts`
- `tests/reva-os-uat.test.ts`

Account and recovery tests are fixture/mocked tests. They are not signed-in proof that the three test logins work, and they are not proof of real recovery-email delivery.

## 11. Current dirty tree

Modified:

- `.env.example`, `AGENTS.md`, `package.json`, `vite.config.ts`
- `docs/ARCHITECTURE.md`, `docs/CHANGELOG.md`, `docs/CHATGPT_HANDOFF.md`, `docs/CLIENT_WORKSPACES_UAT.md`, `docs/DESIGN_SYSTEM.md`, `docs/IMPLEMENTATION_PROGRESS.md`, `docs/PROJECT_STATUS.md`, `docs/REAL_ESTATE_OS_ARCHITECTURE.md`, `docs/TESTING.md`
- `server/acquisitions-plugin.ts`, `server/dead-lead-plugin.ts`, `server/reva-os-plugin.ts`, `server/reva-os-store.ts`
- `src/App.tsx`
- `src/reva-os/engine.ts`, `src/reva-os/os-overview.tsx`, `src/reva-os/os-toolbar.tsx`, `src/reva-os/permissions.ts`, `src/reva-os/reva-os.tsx`, `src/reva-os/types.ts`, `src/reva-os/workspaces.tsx`
- `src/shell/app-frame.tsx`, `src/shell/navigation.ts`, `src/shell/use-desk.ts`, `src/shell/use-sync.ts`, `src/shell/workspace.tsx`

Untracked:

- `.cursor/skills/in-your-own-words/`
- `docs/ACCOUNT_ARCHITECTURE.md`, `docs/ACCOUNT_BOOTSTRAP.md`, `docs/ACCOUNT_LIFECYCLE.md`, `docs/ACCOUNT_PERMISSIONS.md`, `docs/ACCOUNT_SECURITY_CHECKLIST.md`, `docs/ACCOUNT_TEST_SCENARIOS.md`
- `server/account-plugin.ts`, `server/account-store.ts`, `server/auth-provisioning.ts`, `server/auth.ts`, `server/product-access.ts`
- `src/accounts/`
- `supabase/.temp/`
- `supabase/migrations/20261223160000_account_access.sql`
- `tests/accounts.test.ts`, `tests/accounts-phase2.test.ts`, `tests/accounts-test-logins.test.ts`, `tests/navigation.test.ts`, `tests/recovery.test.ts`

`.data/` and `.env.local` are gitignored.

## 12. What to do next

The owner confirmed the three designated test accounts can sign in. Forgot Password is implemented locally. Recovery simulation does not change passwords. The next unfinished objectives are:

1. Sign in as CSM Test Account with the current password. The previous CSM password is stale after the local recovery update. Confirm Assigned Client Workspaces, AI Automation Center monitoring, PurchRock and Northline, and no Command Center / Email Assistant / Account Administration.
2. Sign in as VA Test Account and confirm My Tasks, My Submissions, AI Tools, PurchRock-only scope, and no Transaction Coordination or testing consoles.
3. Sign in as Client Test Account and confirm Company Profile, no AI Automation Center, and denial of `#/reva/automations`.
4. Exercise Client assign -> VA submit -> reviewer revision -> VA sees comments -> notifications, using existing PurchRock records. Do not reset the store.
5. Confirm Super Admin still signs in and still has Account Administration.
6. After approval, configure hosted Supabase recovery redirects for the local Efficiency URL. Do not use `example.test` addresses for real mail. Do not send recovery mail until an owner-approved mailbox is named.
7. After that mailbox test, confirm the recovered account still has the same role and workspaces, and that Super Admin was not changed.

Do not invent credentials. Do not print passwords. Do not create more Auth users. Do not modify Super Admin.

## 13. Remaining blockers and unverified items

- The owner confirmed the three test accounts can sign in. Signed-in role menus were not independently verified in the agent browser
- CSM Test Account password was updated by local recovery. The new password is not in this pack
- Signed-in Client Workspaces UAT remains FAIL
- Account-to-person mapping still uses sandbox role personas
- Applied RLS, MFA, and production multi-tenant authorization are not done
- Proposed account SQL was not applied
- Live n8n Dead Lead / Acquisitions passes remain unverified
- Five9 Edge Function is not deployed
- Invitation email sending is not enabled. Recovery mail, if later approved, must come from Supabase Auth. This app and the Email Assistant still must not send email
- Hosted Supabase recovery Site URL, redirect allowlist, template, SMTP, and provider password policy are unverified
- Signed-in live recovery completion and real recovery-email delivery are unverified
- Hosted recovery configuration and a live recovery-session walkthrough remain unverified. Recovery simulation is not a password change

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
- `docs/CHATGPT_HANDOFF.md`
