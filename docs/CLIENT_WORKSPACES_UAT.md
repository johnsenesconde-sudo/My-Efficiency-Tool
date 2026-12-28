# Client Workspaces UAT report

Date: 22 December 2026, rechecked 28 December 2026 after CSM revision diagnosis  
Auditor role: senior full-stack engineer, SaaS product architect, security engineer, and QA lead  
Project: `C:\Users\Admin\Desktop\AI Project`  
App: `http://127.0.0.1:1234/`  
Branch: `Sandbox`  
Classification: **FAIL**

This re-audit used synthetic records and in-memory clones of `.data/reva-os.json`. It did not mutate the live PurchRock, Northline, or Cedar Demo store, did not sign in, did not send communications, and did not start Lead Management or another module.

A UI control existing is not evidence that the requirement works. Results below distinguish mock behavior, locally implemented behavior, engine-tested behavior, signed-in UI verification, and production-verified behavior.

## Classification

**FAIL**

The local sandbox can create, configure, submit, approve, publish, upload SOP text files, version a published configuration, and migrate a deal workflow in the engine. Isolation, permission, published-workflow, notification-timing, readiness, collaboration, SOP upload, submit-from-Published, and migrate-engine checks passed automated tests. That is not enough for an overall pass.

Overall UAT remains **FAIL** because:

- Signed-in Client Workspaces UI was not verified. The agent browser showed the Sign in page. No credentials were invented.
- Signed-in existing Efficiency modules were not verified.
- The 22 December finding that `GET /api/reva-os/state` returns the full local sandbox file after sign-in is stale relative to current source. Account-mode responses are now projected to authorized workspaces. Signed-in verification of that projection is still outstanding. This is not production data isolation.
- There is no production notification scheduler, production identity-to-workspace authorization, or Supabase RLS for Real Estate OS.
- Lead Management and several other operational modules still do not consume published business rules.
- 28 December 2026 full-system audit: signed-in Client Workspaces UI was still blocked because the agent browser showed Sign in. Engine tests continued to pass. Overall UAT remains **FAIL**. See `docs/FULL_SYSTEM_FUNCTIONAL_AUDIT.md`.
- 28 December 2026 account-identity remediation: engine tests now map authenticated accounts to workspace people and route the Client → VA → revision → approval lifecycle by those person ids. Signed-in UAT remains unverified. Overall UAT remains **FAIL**.

CONDITIONAL PASS was considered for a usable local configuration sandbox. Signed-in UAT remains blocked, so the overall result stays FAIL.

## Evidence summary

| Check | Result |
| --- | --- |
| Port 1234 owner | PID 12232, Vite from `C:\Users\Admin\Desktop\AI Project\node_modules\vite\bin\vite.js --host 127.0.0.1 --port 1234 --strictPort` |
| Homepage | HTTP 200 before and after tests, lint, and build |
| Browser | Sign in page. Signed-in UI Blocked |
| Pre-audit `npm test` | 149 passed, 0 failed, `TEST_EXIT=0` |
| Post-audit `npm test` | 159 passed, 0 failed, `TEST_EXIT=0` |
| `npm run lint` | `LINT_EXIT=0` with existing warnings |
| `npm run build` | `BUILD_EXIT=0`. Chunk-size warning for `dist/assets/index-DQXV0_2Z.js` at 830.09 kB |
| Live store hash before | `7EAF12B9C6503B9A4007ED719C11D68B461632004DBF316AB65A96DFE0EF51AF` |
| Live store hash after | `7EAF12B9C6503B9A4007ED719C11D68B461632004DBF316AB65A96DFE0EF51AF` |
| Live store | Unchanged. Length 382568 bytes. Last write 22 December 2026, 4:53:40 PM. `selectedClientId` `cd`. Perspective `csm`. Clock `2026-12-22T00:00:00.000Z` |
| Unauthenticated APIs | `GET /api/reva-os/state`, `POST /api/reva-os/action`, and `POST /api/reva-os/isolate` returned 401 |
| Communications | No email, SMS, call, inbox scan, or n8n request was sent |

The live hash at the start of this pass was already different from the earlier handoff hash `EDCB7A64E7092978FC1E1642AE0A2F3CDF5CFE41F3146AABE5B8030E9B378683`. This pass read the new file and did not write it. The writer of the 4:53:40 PM change was not identified.

## Live store snapshot, read-only

- Clients: PurchRock Demo, Northline Demo, Cedar Demo
- PurchRock: Draft, version 2, `publishedVersion` 1, hours 09:00-17:00, timezone America/New_York. Deals remain `workflowVersion` 1
- Northline: Under Review, version 1, `publishedVersion` null, hours 10:00-18:00, timezone America/Chicago
- Cedar Demo: Published, version 1, `publishedVersion` 1, onboarding Complete, timezone America/Denver, market Denver, 0 SOPs, 1 master template, 2 approval rules, 2 `config.published` notification rules. Business model and primary contact are still empty. Those fields are optional for submit
- Tasks: `T-7yw69s` Completed, `T-dkz03v` Submitted for Review, `T-wjp05c` Assigned, `T-1003` Blocked, `T-NL-1` Assigned
- Notifications: 33, all unread. 1 deferred

Do not reset these records to make later testing easier.

## Mock vs implemented vs production-verified

| Area | Status |
| --- | --- |
| Client Workspaces directory and nine config sections | Implemented in source. Engine-tested. Signed-in UI unverified |
| SOP file upload | Implemented for local `.txt` / `.md` text. Stored as untrusted content. Signed-in UI unverified |
| SOP assistant | Local mock. Writes draft proposals only |
| Integrations screen | Mock / disconnected / authorized_test labels only. Does not call vendors |
| In-app notifications | Implemented for supported triggers. Not email or SMS |
| Workspace reminder and escalation fields | Executed in the sandbox engine from published rules and the simulated clock. Signed-in UI unverified. No production scheduler |
| Deal workflow migration | Engine and deal-drawer CSM control implemented. Signed-in UI unverified |
| `.data/reva-os.json` persistence | Local file. Hash survived this pass. Not Supabase |
| Production authorization / RLS | Not implemented |
| `GET /api/reva-os/state` | Still returns the full local file after sign-in |
| n8n, Five9, Podio, Smarter Contact, Google Drive from Client Workspaces | Not connected |
| Signed-in Command Center, Email Assistant, Real Estate OS | Unverified in this audit |

## Defects found, fixed, and retested

### CW-UAT-17 SOP file upload

- Expected: user can upload an SOP file.
- Actual before fix: SOP UI was a textarea. Filename hardcoded `synthetic-sop.txt`. No `type="file"`.
- Root cause: Client Workspaces never added a file picker, and `saveSop` accepted any filename the UI sent.
- Fix: SOP Library now has a `.txt` / `.md` file input. The browser reads the file as text. `saveSop` sanitizes the filename, stores untrusted content, and rejects empty, oversized, binary, and non-text uploads.
- Retest: `tests/reva-os-uat.test.ts` passed. Signed-in upload remains unverified.

### CW-UAT-27 Submit from Published

- Expected: a Published config cannot re-enter review without a new version.
- Actual before fix: in-memory submit of seed PurchRock and live Cedar Demo clones succeeded. Status became Under Review. Version stayed 1.
- Root cause: `submitConfigReview` set status to Under Review and did not require Draft. `lifecycleActionReasons` also allowed submit while Published.
- Fix: submit now requires Draft. Saving a change on a Published config still calls `markDraft`, which increments the version. The Submit button is disabled with the same reason.
- Retest: published seed PurchRock and live Cedar Demo clone both reject resubmit. After a profile save, version 2 Draft can be submitted. Existing deals keep `workflowVersion` 1.

### CW-UAT-29 Deal workflow migration UI

- Expected: CSM can migrate a deal to a published version, and the UI exposes the action.
- Actual before fix: `migrateDealWorkflow` existed in the engine. No control existed in `workspaces.tsx` or `reva-os.tsx`. Seed PurchRock had no Published snapshot, so a same-version migrate also failed.
- Root cause: the engine action was never wired into the deal drawer.
- Fix: the deal drawer now shows a CSM-only migrate control listing published versions. The engine records activity, rejects a no-op migrate to the current version, and rejects a target version that does not contain the deal's current stage.
- Retest: CSM migrate from published version 1 to 2 succeeded on seed data. VA and Northline attempts were rejected. Signed-in migrate UI remains unverified.

## Section-by-section coverage

| Section | Engine / source result | Signed-in UI | Notes |
| --- | --- | --- | --- |
| Company Profile | Save, required-field checks, draft versioning, and isolation passed | NOT VERIFIED | Cancel now restores the last saved profile in source |
| Team and Permissions | Matrix save, role ceilings, over-ceiling clamp, VA denial passed | NOT VERIFIED | Perspective switching is not authorization |
| Business Rules | Save and isolation passed | NOT VERIFIED | Lead Management does not consume published business rules |
| Workflow Builder | Add, edit, reorder, archive, and published-stage enforcement passed | NOT VERIFIED | Draft workflow edits do not change existing deals |
| SOP Library | Text save, file upload, untrusted rendering, assistant draft proposal passed | NOT VERIFIED | Upload is local text only |
| Document Templates | Named master required. Locked master versions without changing the original | NOT VERIFIED | Template body is still a synthetic default in the add form |
| Approval Matrix | Valid rule required. Reviewer fallback uses the matrix | NOT VERIFIED | Operational approve / reject / revise still run in Approval Center |
| Notifications | Rule save, published execution, hours, reminders, escalations passed | NOT VERIFIED | Simulated clock only |
| Integrations | Mock labels stored. No credentials | NOT VERIFIED | `authorized_test` is not a live vendor connection |
| Workspace Readiness and Onboarding | Every missing required item listed. Starter kit does not overwrite or publish | NOT VERIFIED | Live Cedar Demo is already Published |

## Three client scenarios

### Cedar Demo — new client onboarding

Engine result on an isolated `UAT Cedar` / `UC` workspace, not the live Cedar Demo record:

- Create starts Draft and unpublished.
- Incomplete submit returns every missing required item together: approval rule, notification rule, and master template.
- Starter kit fills only empty required records and does not publish.
- A second starter apply is rejected and leaves existing records unchanged.
- Profile, rules, SOP, submit, approve, and publish completed in memory.
- Live Cedar Demo was already Published at version 1. This pass did not resubmit or rewrite it.

Classification: **PARTIAL**. Engine lifecycle passed. Signed-in onboarding UI was not verified.

### PurchRock Demo — existing client operations

In-memory clone of the live store:

- Six PurchRock deals remain on published `workflowVersion` 1.
- Published workflow is available while current config is Draft version 2.
- A draft hours edit did not change the published operational workflow.
- Live `T-dkz03v` remains Submitted for Review with evidence `Synthetic completed work`.
- CSM and VA can see that submission. Client decide queue does not include it. Client Overview and Approval Center can still show it as read-only workspace collaboration through `workspaceVisiblePendingReviews`.
- Client cannot decide the CSM-routed review.
- Draft configuration changes do not move existing deals.

Classification: **PARTIAL**. Engine operations passed. Signed-in Pipeline, Tasks, and Approval Center were not verified.

### Northline Demo — independent workspace

In-memory clone of the live store:

- Northline scoped deals, tasks, and people are independent.
- PurchRock operational records are not in Northline scope.
- Northline hours and timezone remain distinct.
- `NL-2026-001` stage change is blocked because no published workflow exists.
- A crafted PurchRock profile write while Northline is selected is rejected.

Classification: **PARTIAL**. Engine isolation passed. Signed-in workspace switching was not verified.

## Collaboration and notification timing

Collaboration lifecycle on seed data, in memory:

- Client assigned a VA task.
- VA submitted evidence.
- Client requested revision with `Need clearer notes`.
- VA resubmitted `Updated audit evidence`.
- Client approved with `Looks good`.
- Both comments remained on separate approval records.
- Existing automated collaboration tests also passed, including live `T-dkz03v` visibility on a clone.

Classification: **PARTIAL**. Engine and existing tests passed. The user previously validated the signed-in collaboration lifecycle. On 28 December 2026 the owner reported that a signed-in CSM could not submit a revision comment. Diagnosis found live `T-nhnra6` is Client-designated, so the CSM is not the authorized reviewer. Shared review UI now shows that submission and names Maya Chen. Signed-in confirmation of the repaired UI is still outstanding.

Notification timing:

- Existing `tests/reva-os-notifications.test.ts` still covers initial notices, reminder intervals, business hours, after-hours deferral, timezone, weekends, holidays, daylight saving, CSM escalation, duplicate prevention, resolution, and read-without-resolve.
- After-hours seed publish at `2026-12-22T03:00:00.000Z` deferred PurchRock `Configuration published` notices.
- Live clone `evaluateNotifications` and `advanceTime` ran without writing the live file. Northline has no published notification snapshot, so draft operational reminders do not execute there.
- This is simulated sandbox evaluation. There is no continuously running production scheduler.

Classification: **PARTIAL**. Engine timing passed. Signed-in notification UI was not verified.

## Security and isolation

- Crafted `action.clientId` writes are rejected.
- VA cannot publish. Client cannot publish. VA cannot migrate.
- Draft grants after publish do not authorize extra authority.
- Role ceilings remain in force.
- Perspective switching is not authorization.
- Unauthenticated `/api/reva-os/*` routes returned 401.
- `GET /api/reva-os/state` still returns `{ ok: true, state, scoped }` after a successful token check. The `state` object is the full local file. Frontend filtering is not production isolation.
- Production still needs authenticated identity-to-workspace membership and backend-scoped reads.

## UAT table

| Test ID | Feature tested | Expected result | Actual observed result | Status | Evidence | Severity | Remaining limitation |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CW-UAT-01 | Workspace creation | CSM or client can create a synthetic workspace with isolated people and config | Isolated `UAT Cedar` create succeeded. Seed test still creates Cedar Demo on seed data only | PASS | `tests/reva-os-workspaces.test.ts`; in-memory onboarding | Low | Signed-in UI unverified |
| CW-UAT-02 | Workspace editing | Name, code, timezone, markets, assignments, and onboarding status save on that workspace | Engine `updateWorkspace` remains implemented. Signed-in edit was not exercised | PASS | Source `updateWorkspace`; earlier in-memory UAT | Low | Signed-in UI unverified |
| CW-UAT-03 | Archive a newly created workspace | CSM can archive a non-seed workspace | Engine archive remains implemented. Seed PurchRock and Northline stay protected | PASS | Source `archiveWorkspace` | Low | Signed-in UI unverified |
| CW-UAT-04 | Seed workspace archive protection | PurchRock and Northline cannot be archived | Engine still returns the seed-archive protection error | PASS | Source `archiveWorkspace` | Medium | Keep this protection |
| CW-UAT-05 | Matching-id isolation | Saving PurchRock rules does not change Northline | Workspace tests passed | PASS | `tests/reva-os-workspaces.test.ts` | Medium | Keep |
| CW-UAT-06 | Cross-client config write rejection | Backend rejects a write whose `clientId` is not the selected workspace | Live Northline clone rejected a PurchRock profile write. Permissions tests passed | PASS | `tests/reva-os-permissions.test.ts`; live clone | Critical | Sandbox bind is not production authorization |
| CW-UAT-07 | Company profile save | Profile fields persist on the selected workspace | Engine save and draft versioning passed | PASS | UAT tests; workspace tests | Low | Signed-in UI unverified |
| CW-UAT-08 | Distinct workspace hours | PurchRock and Northline keep different business hours | Live clone: PurchRock 09:00-17:00 America/New_York. Northline 10:00-18:00 America/Chicago | PASS | Live store read; notification tests | Low | Signed-in UI unverified |
| CW-UAT-09 | Business rules configuration | Rules can be saved on one workspace | Engine save works when `clientId` matches | PASS | Workspace tests | Medium | Downstream Lead Management consumption is separate |
| CW-UAT-10 | Workflow stage configuration | Stages store required fields, documents, tasks, and approval flags | Stage editor and engine persist those fields | PASS | `workspaces.tsx`; workflow tests | Medium | Storage plus enforcement |
| CW-UAT-11 | VA create denied | VA perspective cannot create a workspace | Engine still denies VA create | PASS | Source `createWorkspace` | Medium | Demonstration rule, not production auth |
| CW-UAT-12 | VA publish denied | VA cannot publish | Error remains perspective / configuration denial | PASS | Workspace test | Medium | Same limitation |
| CW-UAT-13 | Client publish denied | Only CSM can publish | Error: `Only the CSM perspective can publish configuration.` | PASS | In-memory security check | Medium | Same limitation |
| CW-UAT-14 | VA approve denied | VA cannot approve configuration | Engine still denies VA approve | PASS | Source `approveConfig` | Medium | Same limitation |
| CW-UAT-15 | Permissions matrix enforcement | Turning off CSM `configuration` blocks later config saves | Permissions tests passed | PASS | `tests/reva-os-permissions.test.ts` | High | Signed-in UI unverified |
| CW-UAT-16 | SOP text save | SOP content is stored as untrusted text | Uploaded and typed content stored and rendered in `<pre>` | PASS | UAT tests; `workspaces.tsx` | Low | Signed-in UI unverified |
| CW-UAT-17 | SOP file upload | User can upload an SOP file | `.txt` / `.md` picker added. Engine stores sanitized filename and untrusted text. Binary and oversized files rejected | PASS | `tests/reva-os-uat.test.ts`; `workspaces.tsx`; `saveSop` | High | Signed-in file picker unverified. Not a production document store |
| CW-UAT-18 | Document template versioning | Saving a locked master creates a new version and leaves the original | Workspace test passed | PASS | `tests/reva-os-workspaces.test.ts` | Low | Signed-in UI unverified |
| CW-UAT-19 | Stage requirements stored | Mandatory fields, tasks, documents, and approval conditions can be configured | Stage editor persists those fields | PASS | `workspaces.tsx` | Medium | Enforcement is CW-UAT-20 |
| CW-UAT-20 | Stage requirements enforced | Incomplete published requirements block deal movement | Workflow tests passed | PASS | `tests/reva-os-workflow.test.ts` | High | Signed-in Pipeline unverified |
| CW-UAT-21 | Draft to Under Review | Valid draft can be submitted | Isolated onboarding submit succeeded | PASS | In-memory Cedar lifecycle | Low | Do not resubmit live records in UAT |
| CW-UAT-22 | Under Review to Approved | Client or CSM can approve a config under review | Isolated onboarding approve succeeded | PASS | In-memory Cedar lifecycle | Low | Signed-in UI unverified |
| CW-UAT-23 | Approved to Published | CSM publish after approval | Isolated onboarding publish succeeded | PASS | In-memory Cedar lifecycle | Low | Signed-in UI unverified |
| CW-UAT-24 | Publish from Draft denied | Draft cannot publish | Engine still requires Approved | PASS | Source `publishConfig` | Medium | Keep |
| CW-UAT-25 | Incomplete submit denied | Missing required records block submit and list every error | Isolated create returned approval, notification, and template errors together | PASS | Readiness tests; in-memory onboarding | Medium | Keep |
| CW-UAT-26 | Incomplete publish denied | Approved but incomplete config cannot publish | Publish still runs `validateWorkspaceConfig` | PASS | Source `publishConfig` | Medium | Keep |
| CW-UAT-27 | Submit from Published | Published config should not re-enter review without a new version | Before fix, seed and live Cedar clones moved to Under Review at version 1. After fix, submit is rejected until a Draft version exists | PASS | `tests/reva-os-uat.test.ts` | Medium | Signed-in UI unverified |
| CW-UAT-28 | Existing deals keep workflow version | Publishing does not silently migrate deals | After second publish, PR-2026-001 stayed version 1 until explicit migrate | PASS | UAT migrate test; live clone | Medium | Keep |
| CW-UAT-29 | Explicit deal workflow migration | CSM can migrate a deal; UI exposes the action | Engine migrate to version 2 passed. Deal drawer now has a CSM migrate control. VA and cross-workspace migrate rejected | PASS | `tests/reva-os-uat.test.ts`; `reva-os.tsx` | Medium | Signed-in migrate UI unverified |
| CW-UAT-30 | Notification generation | Publish creates an in-app notification | Notification tests passed | PASS | `tests/reva-os-notifications.test.ts` | Low | In-app only |
| CW-UAT-31 | Notification recipient assignment | Recipients follow the workspace rule | Existing notification tests passed | PASS | Notification tests | Low | Other triggers remain separately tested |
| CW-UAT-32 | Notification isolation | Northline does not receive PurchRock publish notices | Existing isolation tests passed | PASS | Workspace and notification tests | Medium | Keep |
| CW-UAT-33 | Reminder and escalation execution | Published reminder and escalation rules execute after the interval | Notification tests passed. Live clone evaluate created additional in-memory records only | PASS | Notification tests; in-memory live clone | High | No production scheduler. Signed-in UI unverified |
| CW-UAT-34 | Business-hours-only notifications | After-hours notices are deferred | After-hours seed publish deferred client and CSM notices | PASS | Notification tests; in-memory after-hours publish | Medium | Signed-in UI unverified |
| CW-UAT-35 | Persistence after page refresh | Homepage refresh does not rewrite the store | Homepage 200. Hash unchanged | PASS | Hash before/after. Signed-in reload Blocked | Medium | Signed-in refresh unverified |
| CW-UAT-36 | Persistence after application restart | Store survives restart of this Vite app | This pass did not restart Vite. Earlier 22 December 2026 restart evidence remains historical | NOT VERIFIED | This pass left the existing Vite server up | Medium | Restart was not repeated |
| CW-UAT-37 | Live record preservation | Audit does not mutate seed or live workspaces | Hash stayed `7EAF12B9C6503B9A4007ED719C11D68B461632004DBF316AB65A96DFE0EF51AF` | PASS | Hash before and after | High | Continue to avoid destructive tests |
| CW-UAT-38 | No real communications | Testing sends no email, SMS, calls, or production integration requests | Local probes and in-memory tests only | PASS | Source and probes | High | Keep mock-only notification behavior |
| CW-UAT-39 | Automated tests | Existing suite passes | Pre-audit 149 passed. Post-audit 159 passed | PASS | `npm test` | Low | Engine tests are not signed-in UI verification |
| CW-UAT-40 | Lint | Lint completes | `LINT_EXIT=0` with existing warnings | PASS | `npm run lint` | Low | Warnings are pre-existing |
| CW-UAT-41 | Build | Production build succeeds | `BUILD_EXIT=0`. Chunk size warning only | PASS | `npm run build` | Low | None for this audit |
| CW-UAT-42 | Unauthenticated protection | Private local APIs reject unsigned callers | `/api/reva-os/state`, `/action`, and `/isolate` returned 401 | PASS | Unauthenticated probes | High | Signed-in module UI remains unverified |
| CW-UAT-43 | Existing Efficiency modules remain functional | Command Center, Email Assistant, Dead Lead, Acquisitions, and sign-in still work | Homepage and Sign in rendered. Signed-in modules were not opened | BLOCKED | Browser snapshot showed Sign in | High | Re-run signed-in smoke when a session is available |
| CW-UAT-44 | Signed-in Client Workspaces UI | Directory, editor, lifecycle, upload, migrate, and persistence work in the browser | Browser showed Sign in. Signed-in UI was not exercised | BLOCKED | Browser snapshot at `http://127.0.0.1:1234/` | High | Verify after sign-in. Do not claim UI pass from source alone |
| CW-UAT-45 | SOP assistant | Assistant creates a draft proposal and does not publish rules | Workspace test passed. Local mock only | PASS | `tests/reva-os-workspaces.test.ts` | Low | Keep proposals unpublished |
| CW-UAT-46 | Integrations configuration | Workspace can store mock/disconnected/authorized_test without credentials | UI and engine store state and notes only | PASS | `IntegrationSection`; `saveIntegration` | Medium | `authorized_test` does not mean the vendor is connected |
| CW-UAT-47 | Unauthenticated Email Assistant local routes | Local app does not expose an unauthenticated mail-send API | Earlier 22 December 2026 probes returned 404. This pass did not call live `sync-start` | PASS | Historical local 404 probes; this pass did not scan inbox | Medium | Do not trigger a live inbox scan |
| CW-UAT-48 | Five9 relay without key | Relay rejects missing or wrong key | Earlier 22 December 2026 probes returned 401. This pass did not send a relay event | PASS | Historical unauthenticated probes | High | 401 does not mean Five9 is connected |
| CW-UAT-49 | Client can edit configuration | Client can save config and cannot publish | Permissions tests passed | PASS | `tests/reva-os-permissions.test.ts` | Medium | Signed-in UI unverified |
| CW-UAT-50 | Pipeline consumes workspace stage rules | Pipeline uses published workspace requirements | Workflow tests and live clone passed | PASS | `tests/reva-os-workflow.test.ts` | High | Signed-in Pipeline unverified |
| CW-UAT-51 | Business rules consumed by Lead Management | Published accepted markets and required lead fields drive lead operations | Rules save. Lead Management still lists seeded lead records and does not evaluate published business rules | PARTIAL | Source grep of `businessRules` / `acceptedMarkets` | Medium | Do not redesign Lead Management in this audit |
| CW-UAT-52 | Authenticated state payload isolation | Signed-in state read returns only authorized workspace records | Plugin still returns the full `loadOsState()` file plus a scoped view | FAIL | `server/reva-os-plugin.ts` | Critical | Production blocker. Not changed in this sandbox pass |

## Readiness verdicts

| Area | Verdict | Why |
| --- | --- | --- |
| New-client onboarding | PARTIAL | Engine create, readiness, starter kit, submit, approve, and publish passed. Signed-in onboarding was not verified. Live Cedar Demo is already Published |
| Existing-client operations | PARTIAL | PurchRock published workflow, draft non-override, and Northline unpublished block passed on clones. Signed-in Pipeline was not verified |
| Client–VA–CSM collaboration | PARTIAL | Engine lifecycle and revision tests passed. The owner is still completing signed-in UAT. CSM cannot decide Client-created `T-nhnra6`. This pass did not observe a signed-in session |
| Sandbox configuration enforcement | PARTIAL | Isolation, permissions, published workflow, notification timing, readiness, SOP upload, submit versioning, and migrate engine checks passed. Signed-in enforcement UI was not verified |
| Production deployment readiness | FAIL | No production authorization, no backend-scoped state reads, no production scheduler, no live vendor connections, and signed-in UAT is blocked |

## Remaining manual signed-in checklist

Do not invent credentials. After the user signs in:

Account identity checks:

1. Sign in as Client Test Account. Confirm the toolbar shows workspace person Maya Chen. Assign a synthetic task to Jordan Hale, not Priya Shah.
2. Sign out. Sign in as VA Test Account. Confirm the toolbar shows Jordan Hale. Confirm the new task and its notification appear. Confirm Priya Shah's blocked task `T-1003` is not in the VA queue.
3. Submit the task. Sign in as Client and request a revision with an exact comment. Sign in as VA and confirm that exact comment. Resubmit. Approve as Client. Refresh, sign out, and sign in again. Confirm history remains.
4. Sign in as CSM Test Account. Open live Client-created `T-nhnra6`. Confirm the submission is visible and the screen says only Maya Chen can approve or request a revision. Do not expect the CSM to decide that task.
5. Stay signed in as CSM. Assign a new synthetic task to Jordan Hale. Sign in as VA, submit it, then sign in as CSM. Open Tasks or Approval Center, enter a revision comment of at least 8 characters, and click Request Revision. Confirm the success message, Revision Required status, and the comment in activity history.
6. Sign in as VA. Confirm the revision notification, the exact CSM comment, and that Alex Rivera requested it. Revise and resubmit. Sign in as CSM and approve. Refresh, sign out, and sign in again. Confirm the comment and status remain.
7. Sign in as CSM Test Account. Switch between PurchRock and Northline. Confirm the mapped CSM person changes with the workspace and Northline records stay isolated.
8. Confirm Client and VA accounts still cannot change workspace security permissions or open the other workspace.

Earlier Client Workspaces checks:

1. Open Real Estate OS and confirm PurchRock, Northline, and Cedar Demo directory cards.
2. Create is optional. Do not archive or reset live workspaces.
3. Open Cedar Demo and confirm Published version 1, readiness, and that Submit for review is unavailable until a change creates Draft version 2.
4. Upload a synthetic `.txt` SOP and confirm the original filename and untrusted `<pre>` content after refresh.
5. Switch to PurchRock, open PR-2026-001, and confirm the CSM migrate control. Do not migrate a live deal unless the user asks.
6. Confirm Northline Pipeline still blocks stage changes.
7. Confirm Client / VA / CSM queues for `T-dkz03v`, `T-wjp05c`, and completed `T-7yw69s` feedback.
8. Advance simulated time or evaluate notifications and confirm reminder display. Do not treat that as a production scheduler.
9. Refresh the signed-in page and confirm the same records remain.
10. Smoke Command Center and Email Assistant. Do not click Sync Inbox unless asked.

## Unresolved blockers

- Signed-in UI session unavailable in the agent browser
- Signed-in verification that account-mode `GET /api/reva-os/state` is projected to authorized workspaces
- Production identity-to-workspace authorization and Supabase RLS
- Production notification scheduler
- Lead Management does not consume published business rules
- Live n8n, Five9, Podio, Smarter Contact, and Google Drive connections
- Dead Lead and Acquisitions live webhook blockers recorded in earlier docs

## Safety confirmation

- Existing PurchRock, Northline, and Cedar Demo records were preserved.
- 22 December 2026 live hash before and after that re-audit: `7EAF12B9C6503B9A4007ED719C11D68B461632004DBF316AB65A96DFE0EF51AF`
- 28 December 2026 full-system audit live hash: `5CDFE4F6EAAE76CAD0DE2749E15637D6454E55063F21779CB00F59C606E87F5A`. This audit did not reset the store.
- No communications were sent.
- No live inbox scan, n8n activation, SQL, deploy, commit, or push was performed.
- Lead Management was not started.
- Overall UAT remains FAIL.
