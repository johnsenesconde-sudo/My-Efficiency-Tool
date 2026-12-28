# Account architecture

Last updated: 28 December 2026, owner-approved Super Admin provisioning.

This document describes the local account, authentication, and access-management work. Live Supabase Auth settings were not changed. The proposed SQL in `supabase/migrations/20261223160000_account_access.sql` was not applied.

## Current authentication

- Browser sign-in uses Supabase email and password through `src/lib/supabase.ts` and `src/App.tsx`.
- There is no public sign-up.
- Local Vite APIs verify the access token with Supabase Auth `/auth/v1/user` and use the returned user id.
- Email is a sign-in identifier. It is not the authoritative account key.
- Super Admin bootstrap is complete. Demonstration mode is no longer the live access path.
- Forgot Password uses Supabase Auth recovery. Trusted redirects are `http://127.0.0.1:1234/` and `http://localhost:1234/`. A recovery session cannot open the private workspace. After a successful reset, the app signs out and requires a fresh sign-in. This app does not claim immediate global token revocation unless the provider does so.
- `POST /api/accounts/recovery-request` is unauthenticated, rate-limited, and returns a generic confirmation. `POST /api/accounts/recovery-completed` records a safe audit event after a verified recovery session updates the password. Neither route stores a password or recovery token.
- Recovery simulation is labeled as simulation. It does not send email and does not change Auth passwords.
- `POST /api/accounts/local-recovery-password` denies unauthenticated password changes. Localhost and a typed email are not authorization.
- Designated test-account password resets stay in Test Accounts. They require a verified Super Admin session, recent authentication, confirmation, and one of the three designated account ids. Super Admin is refused.
- Recovery sessions whose verified token methods are recovery, OTP, or magic link, and not password, cannot read private account or Real Estate OS data.

## Local account store

Account records live in `.data/reva-accounts.json`. That file is separate from the Real Estate OS sandbox store. Synthetic sandbox personas were not migrated into authenticated accounts.

The directory stores profiles, platform roles, workspace memberships, invitations, permission overrides, team-member requests, audit events, `personMappings`, and `bootstrapComplete`.

Account-mode Real Estate OS actions use the authenticated account id, then the mapped workspace person id. Unique legacy matches can be stored. Ambiguous matches are reported and are not guessed. Existing sandbox person ids on tasks, comments, and notifications are preserved. Demonstration perspective switching still uses role personas.

Live snapshot on 28 December 2026 after owner-approved Super Admin provisioning: 11 accounts, 5 linked Auth users, 6 unlinked synthetic accounts, `bootstrapComplete: true`. The linked accounts are `owner-super-admin`, `super-admin-robert-mendoza`, and the three designated test accounts. The existing owner Super Admin was not changed.

## Access modes

| Mode | When it applies | Behavior |
| --- | --- | --- |
| Demonstration | Signed-in user id is not bound to an account, and bootstrap is incomplete | Existing Efficiency modules and Real Estate OS sandbox remain available. |
| Account | Signed-in user id matches `authUserId` on an active account | Roles, memberships, and product permissions come from the account directory. |
| Denied | Suspended, invitation pending, revoked temporary access, expired temporary access, or unmapped after bootstrap | The app shows an access-denied screen. APIs return 403. |
| Password change required | Temporary password is still pending | `/api/accounts/me` can resolve the session, but protected product APIs return 403 until the password change is verified. |

## Authorization boundary

1. The browser presents the Supabase access token.
2. The backend verifies the token and reads the user id.
3. `resolveAccess()` loads the account directory.
4. Only a Super Admin can create, link, provision, suspend, or change platform roles, memberships, and permission overrides.
5. Client Administrators and assigned CSMs can request team members. Review does not grant access.
6. Workspace `savePermissions` is denied in account mode unless the platform role is Super Admin.
7. Real Estate OS responses are projected to authorized workspaces in account mode.
8. Frontend hiding is not authorization.
9. `src/accounts/navigation.ts` is the canonical module and page registry. Restricted hash routes, dashboard data, and notification links follow the same deny-by-default rules.

## Test Account Center

Settings → Account Administration → **Test Accounts**.

The owner approved the existing live Supabase project for these three designated test accounts only:

- CSM Test Account, `sim-csm`, `csm@example.test`
- VA Test Account, `sim-va-pr`, `purchrock.va@example.test`
- Client Test Account, `sim-client-pr`, `purchrock.admin@example.test`

The three designated Auth users were created on the approved live project and linked by Auth user id. Super Admin was not changed. Passwords are not stored in `.data/reva-accounts.json`, localStorage, audit entries, or docs.

Audit records show a Super Admin assigned reusable passwords to all three designated test accounts on 23 December 2026. Passwords were not stored. Signed-in test-account login has not been verified in the agent browser.

Required server-only names for later password resets:

- `SUPABASE_SERVICE_ROLE_KEY`
- `ACCOUNT_PROVISIONING_APPROVED=true`
- `ACCOUNT_LIVE_PROJECT_TEST_ACCOUNTS_APPROVED=true` for the live-project path

A separate sandbox project can still use `SUPABASE_TEST_URL` when that URL differs from the live project. The original Super Admin identity `owner-super-admin` / `johnsen.esconde@revaglobal.com` must not be changed.

On 28 December 2026 the owner approved one additional live Auth user and Super Admin account:

- Display name: Robert Mendoza
- Email: `robert.mendoza@revaglobal.com`
- Local account id: `super-admin-robert-mendoza`
- Role: Super Admin
- Status: Active
- Workspaces: PurchRock, Northline, Cedar Demo
- Linked: yes
- Password status: temporary; first sign-in must change the password

That approval applied to this one account. Broader live provisioning remains unapproved. The temporary password was not stored.


Application access enforcement can deny expired, revoked, suspended, or password-change-pending accounts. That is not the same as verified provider session revocation.

## What is not production-ready

- Broader live account provisioning beyond the three designated test accounts and the one owner-approved Super Admin added on 28 December 2026
- Applied RLS policies
- Administrator MFA enforcement
- Signed-in end-to-end account testing in the agent browser
- Hosted Supabase recovery Site URL, redirect allowlist, email template, SMTP delivery, and provider password policy
- Signed-in password recovery and real recovery-email delivery
