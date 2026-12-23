# Account lifecycle

## States

- `invitation_pending`: invited, not active, cannot open the product
- `active`: can use assigned products and workspaces
- `suspended`: denied immediately on the next access check

## Invitation

Account Administration records an invitation in the local sandbox directory. The invitation is marked simulated. No email is sent. No password is stored or displayed.

Live invitation delivery requires an approved Supabase Auth configuration and is not enabled in this local build.

## Activation

Sandbox simulation can mark a pending invitation active. That does not create a live Supabase user.

## Suspension and reactivation

A Super Admin, or the demonstration operator in sandbox simulation, can suspend or reactivate an account. An account cannot suspend itself. The last active Super Admin cannot be suspended or demoted.

## Team member requests

Requested → CSM Review → Super Admin Review → Approved or Rejected → Provisioned.

A Client Administrator request starts at CSM Review. A CSM request starts at Super Admin Review. Review does not create a login. Provisioning creates a local invitation-pending account. No email is sent.

## Test accounts

The three designated test accounts now have linked Auth users on the approved live project. Audit records show a Super Admin assigned reusable passwords to all three accounts. Those passwords must meet the existing policy and are shown once. The accounts do not expire after 24 hours. Signed-in test login remains unverified in the agent browser.

## Linking

Account Administration links the current verified Auth user id after confirmation. A typed email or arbitrary user id is not accepted from the browser. Listing other Auth users is blocked until a privileged server credential is approved.

## Recovery

Forgot Password is a self-service authentication flow. It uses Supabase Auth `resetPasswordForEmail`, recovery-session handling, and `updateUser`. It does not create a custom reset-token store, and it does not use the Email Assistant or n8n.

1. The user opens Forgot password from Sign in and enters an email.
2. The app accepts only the trusted local redirects `http://127.0.0.1:1234/` and `http://localhost:1234/`.
3. The browser asks Supabase to send recovery mail. The confirmation is generic and does not say whether the email is registered.
4. A valid recovery link opens Reset password. The private workspace stays closed until recovery finishes.
5. The new password must meet the existing policy and match the confirmation.
6. After a successful update, the app records a safe audit event, signs out, and requires a fresh sign-in.

Expired, invalid, or already-used links open a dedicated recovery-link screen. Recovery does not change account id, Auth user id, role, memberships, permissions, or status. Suspended accounts stay denied. Automated tests use a local mock inbox and do not send mail. This app still does not send email. Hosted Supabase Site URL, redirect allowlist, recovery template, SMTP, and provider password policy remain unverified until the owner inspects them.

On the local Efficiency address, Forgot password also offers **Start recovery simulation**. That path uses a simulation inbox and a simulation link. It does not send email and does not change any password. `POST /api/accounts/local-recovery-password` denies unauthenticated password changes. A typed email is not authorization. Localhost is not authorization.

Designated test-account passwords can be changed only in Test Accounts by a signed-in Super Admin after recent authentication and confirmation. Super Admin cannot be changed. Actual Forgot Password still requires a verified Supabase recovery session.

Authenticated Change password in My Profile is a separate flow. It requires the current password, then updates only the signed-in account.

## Audit

Account actions record actor, target account, workspace, timestamp, action, and outcome. Passwords, tokens, and secrets are not written to the audit log.
