# Super Admin bootstrap

Do not treat any email address as automatically entitled to Super Admin access.

Live bootstrap is complete. `.data/reva-accounts.json` currently has `bootstrapComplete: true`. The first linked Super Admin remains `owner-super-admin`. A second Super Admin, `super-admin-robert-mendoza`, was added later after explicit owner approval. Do not treat an email address as Super Admin proof.

## Where setup lives

Settings → Account Administration → **First Super Admin setup**.

The setup screen is available only while bootstrap is incomplete. Signing in is not enough to become Super Admin.

## Required proof

1. A verified Supabase session. The server reads the Auth user id from the access token.
2. The local owner setup token from `.data/account-bootstrap.token`, or `ACCOUNT_BOOTSTRAP_TOKEN` if that server environment name is set.
3. Explicit confirmation on the setup screen.

A typed email or arbitrary user id is not proof of identity.

## Current live result

The owner completed first Super Admin setup on 23 December 2026. Synthetic personas were not migrated. Do not reset the account store or undo that setup unless the owner asks for rollback.

On 28 December 2026 the owner approved a second Super Admin for `robert.mendoza@revaglobal.com`. That account is linked by Auth user id and must change its temporary password on first sign-in. The original Super Admin was not modified.

## Rollback

1. Restore a `.data/reva-accounts.json` backup.
2. Or set `bootstrapComplete` back to `false` and remove `owner-super-admin`.
3. Sign out and sign in again.
4. Do not reset `.data/reva-os.json` as part of account rollback.

## Still not production-ready

- Applied RLS
- Administrator MFA enforcement
- Auth user directory lookup on the Account Administration screen. Linking used provider-returned Auth user ids.
- Signed-in verification of the three designated test logins. See the Test Account Center notes in `docs/ACCOUNT_ARCHITECTURE.md`.
