# Authentication and authorization test scenarios

Automated coverage is in `tests/accounts.test.ts`, `tests/accounts-phase2.test.ts`, `tests/accounts-test-logins.test.ts`, and `tests/recovery.test.ts`. Those tests use synthetic fixtures and a mocked Auth provider. They do not sign in, send invitations, or call live recovery.

| Scenario | Expected result | Current evidence |
| --- | --- | --- |
| Unauthenticated API access | 401 | Unauthenticated probes returned 401 |
| Unmapped signed-in user after bootstrap | Denied | Engine test |
| Suspended account | Denied | Engine test |
| Super Admin security actions | Allowed | Phase 2 engine test |
| Client, CSM, or VA security changes | Denied | Phase 2 engine test |
| Self-granted workspace | Denied | Phase 2 engine test |
| Workspace `savePermissions` by a client | Denied in account mode | Phase 2 authorization test |
| Team request lifecycle | CSM review does not provision | Phase 2 engine test |
| Temporary password persistence | Password absent from directory and audit | Phase 2 mock-provider test |
| Temporary access expiry | Denied | Phase 2 engine test |
| First-login password change | Protected actions blocked | Phase 2 engine test |
| Provider provisioning failure | Account stays unlinked | Phase 2 mock-provider test |
| Last Super Admin protection | Suspend denied | Engine test |
| Signed-in browser account mode | Not verified in the agent browser | Agent browser remains on Sign in unless a session is available |
| Actual Supabase provisioning | Three designated Auth users created and linked | Live project approved for those three accounts only. Signed-in login remains unverified in the agent browser |
| Forgot Password generic response | Same confirmation for registered and unknown emails | Mock recovery inbox test |
| Invalid or expired recovery link | Dedicated expired or invalid screen | Arrival parser test and agent browser check. No recovery email was sent |
| Recovery preserves authorization | Role, memberships, status, and Super Admin identity unchanged | Recovery engine test |
| Suspended account after recovery audit | Still denied | Recovery engine test |
| Untrusted recovery redirect | Denied | Recovery helper test |
| Live recovery email delivery | Not verified | Designated test emails are fictional `example.test` addresses. Hosted SMTP was not inspected |
| Signed-in recovery completion | Not verified | Agent browser stayed signed out. No recovery email was requested |
| Unauthenticated local password reset | Denied | Direct `POST /api/accounts/local-recovery-password` returned 401. No Auth user was changed |
| Recovery simulation | Screens only | Agent browser completed the labeled simulation. No email was sent and no password was changed |
| Recovery session private data | Denied in source and unit tests | Live recovery-session API denial was not exercised because no recovery email was sent |

Existing Real Estate OS regression tests remain in the suite.
