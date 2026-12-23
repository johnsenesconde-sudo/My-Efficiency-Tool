# Security deployment preparation checklist

Do not deploy from this checklist without explicit approval.

- [ ] Review `supabase/migrations/20261223160000_account_access.sql`. Do not apply it until approved.
- [ ] Confirm live mailbox RLS still limits Email Assistant rows to the mailbox owner. Live column names remain unverified.
- [ ] Keep the Supabase service-role key off the browser and out of `VITE_` variables.
- [ ] Keep public sign-up disabled.
- [x] Bootstrap the first Super Admin by Auth user id, not by email. Live bootstrap is complete.
- [x] Set `bootstrapComplete` only after that bind is verified. Live `bootstrapComplete` is true.
- [x] Owner approved the live Supabase project for the three designated test accounts only.
- [x] Configure the server-only `SUPABASE_SERVICE_ROLE_KEY` before creating those Auth users.
- [x] Create and link only those three designated Auth users.
- [ ] Do not create any other live Auth users.
- [ ] Super Admin assigns policy-compliant passwords, then signed-in test login is verified.
- [ ] Keep `SUPABASE_SERVICE_ROLE_KEY` server-only. Do not add it to a `VITE_` variable.
- [ ] Do not treat application denial of expired temporary access as verified provider session revocation.
- [ ] Disable demonstration mode for production.
- [ ] Confirm `GET /api/reva-os/state` returns only authorized workspace records for every non-demonstration account.
- [ ] Confirm Command Center and Email Assistant APIs reject client, VA, and CSM accounts.
- [ ] Enable administrator MFA in Supabase Auth if required.
- [ ] Do not send invitations or recovery emails during testing.
- [x] Deny unauthenticated password changes on `POST /api/accounts/local-recovery-password`. Localhost is not authorization.
- [x] Keep recovery simulation from changing Auth passwords or sending email.
- [x] Keep designated test-account password resets on Super Admin Test Accounts with recent authentication and confirmation.
- [ ] Confirm hosted Supabase Site URL is `http://127.0.0.1:1234` for local recovery, or the approved production URL later.
- [ ] Add `http://127.0.0.1:1234/` and `http://localhost:1234/` to the Supabase recovery redirect allowlist. Do not change hosted settings without approval.
- [ ] Confirm the recovery email template uses the provider recovery link and does not send through the Email Assistant or n8n.
- [ ] Confirm SMTP or the default Supabase mailer can deliver to an owner-approved test mailbox. The designated `example.test` accounts cannot receive real mail.
- [ ] Confirm the hosted Auth password policy is compatible with the application rule: at least 12 characters, uppercase, lowercase, number, and symbol.
- [ ] Do not claim immediate global session revocation after password recovery unless the provider is verified to do so.
- [ ] Do not migrate synthetic sandbox personas into live accounts automatically.
- [ ] Re-run signed-in browser checks after bootstrap. Engine tests are not signed-in verification.
