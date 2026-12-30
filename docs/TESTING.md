# Testing

## Required commands

From `C:\Users\Admin\Desktop\AI Project`:

```powershell
$env:Path = "C:\Program Files\nodejs;" + $env:Path
npm test
npm run lint
npm run build
```

Current automated tests:

- `tests/integration.test.ts`
- `tests/dead-lead.test.ts`
- `tests/acquisitions.test.ts`
- `tests/accounts.test.ts`
- `tests/accounts-phase2.test.ts`
- `tests/accounts-test-logins.test.ts`
- `tests/account-identity.test.ts`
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
- `tests/lead-generation-v4.test.ts`

On 22 December 2026, after the Client Workspaces UAT audit, `npm test` passed 45 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded.

Later the same day, after the task-assignment fix, `npm test` passed 56 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Signed-in task assignment UI was not verified because the browser session showed Sign in.

Later the same day, after the workspace-switch fix, `npm test` passed 57 tests. After the task-review handoff fix, `npm test` passed 66 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Signed-in review UI was not verified because the browser session showed Sign in.

Later the same day, after the collaboration feedback fix, `npm test` passed 79 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Signed-in VA revision-feedback UI was not verified because the browser session showed Sign in.

Later the same day, after the VA submission comment Overview fix, `npm test` passed 89 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Signed-in Overview UI was not verified because the available browser session showed Sign in.

Later the same day, after the workspace isolation and permission enforcement phase, `npm test` passed 103 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Signed-in Client Workspaces UI was not verified because the available browser session showed Sign in. The user manually validated the Client–VA–CSM collaboration lifecycle. That is distinct from independently automated browser testing.

Later the same day, after the over-ceiling permissions save fix, `npm test` passed 104 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. The user screenshot showed the role-limit error on Client Configuration. The agent browser session was not used to re-verify that signed-in screen.

Later the same day, after the CSM-routed collaboration visibility fix, `npm test` passed 108 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Signed-in Overview, Tasks, and Approval Center were not verified because the agent browser session showed Sign in.

Later the same day, after the published workflow enforcement phase, `npm test` passed 120 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Signed-in Pipeline, Overview, and deal-detail workflow UI were not verified because the agent browser session showed Sign in.

Later the same day, after the notification timing phase, `npm test` passed 139 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Signed-in Overview, Notifications, Sandbox clock, task, approval, and deal reminder UI were not verified because the agent browser session showed Sign in.

Later the same day, a ChatGPT handoff verification pass again ran `npm test` and got 139 passed, `npm run lint` with existing warnings, and `npm run build` succeeded. The live store hash was `EDCB7A64E7092978FC1E1642AE0A2F3CDF5CFE41F3146AABE5B8030E9B378683` and stayed unchanged during that pass. Signed-in UI remained unverified because the agent browser session showed Sign in. The user was doing a manual notification walkthrough; that walkthrough was not recorded as completed.

Later the same day, after the workspace readiness and onboarding validation phase, `npm test` passed 149 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Signed-in Client Workspaces readiness UI was not verified because the agent browser session showed Sign in.

Later the same day, a Client Workspaces re-audit first ran `npm test` and got 149 passed. After SOP file upload, submit-from-Published versioning, and deal-migrate UI fixes, `npm test` passed 159 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. The live store hash stayed `7EAF12B9C6503B9A4007ED719C11D68B461632004DBF316AB65A96DFE0EF51AF`. Signed-in Client Workspaces UI was not verified because the agent browser session showed Sign in.

On 23 December 2026, after the local account and access-management work, `npm test` passed 178 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Account tests used synthetic fixtures. Live invitation, recovery email, RLS, and signed-in account UI were not verified.

Later the same day, after the account-linking and Super Admin setup UI work, `npm test` passed 186 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Live bootstrap was not activated. Signed-in account UI was not verified.

Later the same day, after Account Ecosystem Phase 2, `npm test` passed 201 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Mock provisioning was tested. Actual Supabase provisioning was not executed. Signed-in Phase 2 UI was not verified in the agent browser.

Later the same day, after the mock test-login honesty repair, `npm test` passed 202 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. The live Synthetic CSM mock link was removed. Actual Supabase provisioning was not executed. Signed-in Test Accounts UI was not verified in the agent browser.

Later the same day, after the owner approved the live project for the three designated test accounts, `npm test` passed 212 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Actual Auth users were not created because the server-only service-role key is still missing. Signed-in test-account UI was not verified.

Later the same day, the three designated Auth users were created on the approved live project and linked locally. Super Admin remained unchanged. Passwords were not stored. Audit records later showed password assignment for all three test accounts. Signed-in test-account login was not verified in the agent browser.

Later the same day, after role-based navigation and module access, `npm test` passed 221 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. The owner reported that the three designated test accounts can sign in. The agent browser still showed Sign in, so signed-in role menus were not independently verified.

Later the same day, after Forgot Password and account recovery, `npm test` passed 230 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Recovery tests used a mock inbox and did not send mail. The agent browser opened Forgot password, rejected an invalid email locally, and showed the expired and invalid recovery-link screens. Start recovery was not submitted. Signed-in recovery and real email delivery were not verified.

Later the same day, a local recovery test path was added so the recovery screens can be walked without sending mail. `npm test` passed 231 tests. The agent browser completed Start local recovery test, Open local recovery link, password-policy rejection, and Local recovery test successful. No recovery email was sent and no password was changed.

Later the same day, local recovery was allowed to apply a new password to the three designated test accounts only. `npm test` passed 232 tests. Super Admin remains protected. The agent did not submit a live designated-account password change.

Later the same day, password recovery security hardening removed unauthenticated password changes. `npm test` passed 235 tests. Direct unauthenticated requests to `POST /api/accounts/local-recovery-password` returned 401. The agent browser completed the labeled recovery simulation. No recovery email was sent and no password was changed.

On 28 December 2026, Lead List Enrichment tests were added. `npm test` passed 244 tests. Mock normalize, DNC, Excel provenance, permission, and report-validation checks passed. Live n8n was not called for a paid enrichment run.

Later the same day, after Lead List Enrichment V2.1 app-integration work, `npm test` passed 246 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Production and test webhook probes returned HTTP 404. Signed-in Lead Enrichment UI was not verified because the agent browser session was not signed in.

On 28 December 2026, after owner approval, a live Super Admin Auth user was created for `robert.mendoza@revaglobal.com` and linked locally. Password sign-in succeeded. `/api/accounts/me` returned Super Admin with `passwordChangeRequired: true`. The agent browser showed **Change your temporary password**. The password was not changed and was not stored. `owner-super-admin` remained unchanged. Signed-in Super Admin workspace UI was not verified because the temporary password must be changed first. No code change was made, so `npm test` was not rerun for this provisioning pass.

Later the same day, a full system functional audit ran. Pre-audit `npm test` passed 246 tests. After the Unknown-permission DNC fix and sample CSV regression tests, `npm test` passed 248 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Public Sign in, invalid sign-in, recovery simulation, and unauthenticated API denial were verified. Signed-in UI remained blocked because the agent browser showed Sign in. Live Lead Enrichment POST returned HTTP 404. Full report: `docs/FULL_SYSTEM_FUNCTIONAL_AUDIT.md`.

Later the same day, Lead List Enrichment gained a visible reprocess confirmation after a duplicate submission. `npm test` passed 249 tests, `npm run lint` completed with existing warnings, and `npm run build` succeeded. Signed-in reprocess UI was not independently exercised in the agent browser.

### Recovery simulation, no email sent

1. Open `http://127.0.0.1:1234/` and click **Forgot password**.
2. Enter any well-formed email, including a fictional `example.test` address.
3. Click **Start recovery simulation**. Do not click **Send recovery link**.
4. Confirm **Check your inbox** and **Simulation inbox**.
5. Click **Open simulation link**.
6. Enter a short password and confirm the policy error.
7. Enter a matching policy-compliant password and click **Finish simulation**.
8. Confirm **Recovery simulation complete**. No password was changed.
9. Confirm Super Admin and the current designated test-account passwords were not changed, and confirm no recovery email was sent.

### Recovery checks that still need an owner-approved mailbox

Do not use the fictional `example.test` accounts for real email delivery. Do not send recovery mail during automated testing.

1. After approval, set the hosted Supabase Site URL and redirect allowlist to the local Efficiency address.
2. Use one owner-approved real mailbox that already belongs to a non-Super-Admin test identity, or create no new Auth user until that approval exists.
3. Open Forgot password, request one recovery email, and confirm the generic Check your inbox message.
4. Open the provider link, set a policy-compliant password, and confirm the app returns to Sign in.
5. Sign in with the new password and confirm role and workspace access are unchanged.
6. Confirm Super Admin and the three designated test accounts were not modified unless that approved mailbox test explicitly targeted one designated account.

### Signed-in manual checks for the three test accounts

Use the existing passwords. Do not paste them into chat or docs.

1. Sign in as CSM Test Account. Confirm the dock shows only Real Estate OS. Confirm the sidebar shows Assigned Client Workspaces, AI Automation Center, and Authorized Client Configuration. Confirm Northline can be selected and Cedar Demo cannot. Open `#/reva/sandbox` and `#/command/overview` and confirm both are denied.
2. Sign in as VA Test Account. Confirm My Tasks, My Submissions, My Performance, and AI Tools. Confirm Transaction Coordination, Reports, Client Configuration, Command Center, and Email Assistant are absent. Confirm AI Tools shows the approved acquisitions tool and Lead List Enrichment, with no Dead Lead or Acquisitions testing console.
3. Sign in as Client Test Account. Confirm Company Profile opens PurchRock only. Confirm AI Automation Center, Command Center, Email Assistant, Account Administration, and Sandbox are absent. Open `#/reva/automations` and confirm denial. Confirm Overview shows business outcomes and pending decisions, without automation KPIs.
4. On each account, refresh the browser and confirm the same role menu returns.
5. Using existing PurchRock records, confirm Client assign, VA submit, reviewer revision, and approval still work. Do not reset either local store.

### Lead List Enrichment beginner UAT

Use synthetic files only. Do not use a real lead list. Do not choose Connected Test until Super Admin confirms the n8n workflow is active and `N8N_LEAD_ENRICHMENT_KEY` is set in `.env.local`. Do not send outreach.

Create a local file named `synthetic-leads.csv` with this content:

```csv
Lead ID,Name,Email,Phone,Lead Type,Company,Property Address,Contact Permission,DNC
SYN-UAT-1,Synthetic Broker,desk@purchrockrealty.test,5550001111,broker,PurchRock Realty,88 Synthetic Ave Philadelphia,approved,
SYN-UAT-2,Blocked Contact,blocked@example.test,5550002222,seller,,12 Restricted Road,,yes
SYN-UAT-1,Duplicate Broker,desk@purchrockrealty.test,5550001111,broker,PurchRock Realty,88 Synthetic Ave Philadelphia,approved,
```

1. Super Admin `johnsen.esconde@revaglobal.com`: sign in, open Real Estate OS, choose PurchRock, open **Lead Management**. Confirm the existing PurchRock leads are still listed. In Lead List Enrichment, choose `synthetic-leads.csv`. Confirm the preview table shows sheet, row, and sample values. Leave Mode on **Normalize Only**. Leave Execution on **Mock**. Check **I authorize processing of this lead list**. Click **Process Lead List**. Confirm Execution status becomes completed or review required, the results dashboard shows row counts, duplicate and restricted messages appear, and **Download CSV** saves a file. Open **AI Automation Center** and confirm the same Lead List Enrichment module is present.
2. On that same Super Admin run, type a review comment only when rejecting or requesting revision. Click **Approve** on `SYN-UAT-1` only if permission is approved and the row is not restricted. Click **Add approved leads to Lead Management**. Confirm a new lead appears and `L-PR-001` is unchanged. Confirm no outreach was sent. Open **Notifications** and confirm a Lead Enrichment notice. Open Execution history and reopen the run.
3. CSM Test Account `csm@example.test`: sign in, open **Lead Management**, upload the same synthetic CSV, keep **Mock**, click **Process Lead List**, review rows, and confirm Connected Test is visible. Open **AI Automation Center** and confirm Lead List Enrichment is present. Switch to Northline and confirm PurchRock run history is not shown.
4. VA Test Account `purchrock.va@example.test`: sign in, open **Lead Management**, upload the synthetic CSV, click **Process Lead List**, and confirm **Submit for review** is available. Confirm **Approve**, **Reject**, and **Add approved leads to Lead Management** are absent. Open **AI Tools** and confirm Lead List Enrichment is present. Confirm Dead Lead and Acquisitions testing consoles are absent.
5. Client Test Account `purchrock.admin@example.test`: sign in, open **Lead Management**, upload the synthetic CSV, click **Process Lead List**, approve or reject rows, and download CSV. Confirm **AI Automation Center** is absent. Open `#/reva/automations` and confirm denial. Confirm Northline cannot be selected.
6. On every account, try a `.txt` file and confirm an error. Try **Process Lead List** without the authorization checkbox and confirm the button stays disabled. Do not reset `.data/reva-os.json` or `.data/reva-accounts.json`.


### Document Center beginner UAT with fictional files

Use existing designated test accounts. Do not paste passwords into chat or docs. Use only the fictional files in `tests/fixtures/document-center-uat`. Do not restore `.data/reva-os.json`. Do not mark UAT passed from automated tests.

1. Confirm `http://127.0.0.1:1234/` is served from `C:\Users\Admin\Desktop\AI Project`.
2. Sign in as VA Test Account `purchrock.va@example.test`.
3. Open Real Estate OS, choose PurchRock, then open **Document Center**.
4. Confirm seeded `D-1` is still listed. `D-6kdt66` is not in the current live store.
5. Click **Upload document**, choose deal `PR-2026-005`, choose **Purchase Contracts**, and upload `FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek.pdf`.
6. Continue the remaining checklist in `docs/DOCUMENT_CENTER_UAT.md` and `docs/FICTIONAL_UAT_FILES.md`.

## Pass rules

- HTTP success alone is not a passed automation test.
- Validate request ID, report type, required fields, and expected counts where a regression fixture exists.
- `partial_review_required` is partial.
- A missing webhook, 403 credential rejection, timeout, or malformed body is a failed or not-configured run.
- Historical notes in the project seed are not dashboard runs.
- A visible UI control is not evidence that a requirement works.
- Engine tests are not signed-in browser verification.

## Dead Lead checks

Local tests already cover:

- Sample CSV normalization without inventing permission or opt-out values
- Sample ranking counts as of `2026-12-18`: 24 reviewed, 8 eligible, 16 excluded, 4 high, 3 medium, 1 low
- Empty list, opted-out lead, and no-eligible lead rules
- Missing follow-up column and unknown boolean handling
- Report validation and request ID mismatch
- Frontend sources do not contain the server secret variable

Live checks still required after n8n credential match:

- Built-in demo run
- Uploaded sample CSV run with reference date `2026-12-18`
- Invalid webhook authentication
- Partial AI result
- AI timeout or failure

Do not mark those live checks passed until a real n8n report has been received and validated.

## Acquisitions checks

Local tests cover:

- Empty transcript, incomplete transcript, and missing authorization
- Sample fact validation, ID mismatch, and invalid AI bodies
- Relocation timing treated as a confirmed deadline
- Unsupported evidence
- Explicit opt-out evidence
- Duplicate synthetic event delivery and separate genuine storage
- Persistence failure
- Synthetic envelope validation and rejection of a genuine event marked as synthetic
- Frontend sources do not contain the analysis or relay secrets
- The V1 export remains present

Live checks still required after the V2 workflow is imported, credentialed, and activated:

- Valid synthetic transcript
- Incorrect authentication
- Invalid AI response from n8n
- Synthetic CTI event relay through n8n

These live checks are Pending or Blocked until a real n8n response is received:

- Incorrect authentication: Pending, webhook not active
- Invalid webhook URL from the browser: local backend rejects a supplied URL; live n8n not required
- Synthetic CTI event relay: Blocked. n8n currently returns `event_relay_not_configured` because the relay URL is still the `.invalid` placeholder. The prepared Supabase function is not deployed.
- Genuine Five9 event and completed transcript: Blocked, administrator access unavailable

Do not mark those live checks passed until a real n8n report has been received and validated. A synthetic event pass does not mean Five9 is connected.

## Real Estate OS task assignment checks

Local automated tests cover:

- Client assignment of a PurchRock task to a workspace VA
- CSM assignment of a PurchRock task to a second workspace VA
- VA-scoped visibility of both tasks and assignment notifications
- JSON persistence round trip of the created tasks
- Northline isolation from PurchRock tasks
- Rejection of a cross-workspace assignee
- Rejection of a stale deal from another workspace
- Required-field errors
- Duplicate identical submissions
- VA assignment denial and the existing collaboration scenario

Those tests are engine and in-memory checks. They are not signed-in browser verification.

## Real Estate OS task review checks

Local automated tests cover:

- Client-assigned and CSM-assigned VA submissions persist Submitted for Review plus a linked approval
- Client and CSM reviewers see only the submissions routed to them
- Unrelated reviewers, including the other workspace role and the VA, cannot approve those submissions
- Approval Center eligibility, Overview pending-review counts, and reviewer notifications
- Revision feedback, VA resubmission, and later approval
- Duplicate submit and duplicate decision rejection
- Workspace switching and Northline isolation from PurchRock submissions
- Persistence round trip of submitted tasks
- Discoverability of an already submitted task from persisted records without a new VA submit

Those tests are engine and in-memory checks. They are not signed-in browser verification. Live task `T-v6m5z8` was later completed in the sandbox store. That later store change is not signed-in verification by the review-handoff pass.

## Real Estate OS collaboration feedback checks

Local automated tests cover:

- Client and CSM revision comments visible to the assigned VA from the persisted approval record
- Existing revision records, including a `T-7yw69s` / `AP-xrg0wi` fixture, discoverable without another revision request
- Empty or whitespace-only revision comments rejected
- Multiple revision cycles preserving separate historical comments
- Resubmission and later approval preserving previous reviewer feedback
- Notification content referencing the correct task, and reading a notification leaving task feedback in place
- Overview pending-approval counters dropping after a revision, with the VA revision queue still showing the task
- Unauthorized Northline and VA access to PurchRock feedback rejected
- Persistence round trip and workspace switching preserving the correct feedback visibility
- Duplicate revision decisions and repeated acknowledgements not creating extra notifications or history
- Existing assignment and review behavior remaining functional
- Missing legacy revision comments identified instead of invented

Those tests are engine and in-memory checks. They are not signed-in browser verification. Live task `T-7yw69s` was later resubmitted in the sandbox store and is now `Submitted for Review` with evidence `updated evidence`. That later store change is not signed-in verification by the earlier revision-feedback pass.

## Real Estate OS VA submission comment checks

Local automated tests cover:

- VA submission comments persist on `task.evidence` and `approval.submission`
- Client Overview review and task rows show the VA submission comment for a Client-assigned task
- CSM Overview review rows show the VA submission comment for a CSM-assigned task
- VA Overview still shows reviewer revision feedback
- After resubmit, reviewer Overview shows the new VA comment and history keeps the earlier revision comment
- Existing submitted records, including a `T-7yw69s` / `AP-zkvh9b` fixture with `updated evidence`, are discoverable without another submit
- Persistence round trip of VA submission comments
- Northline isolation from PurchRock VA comments
- Reading a submission notification does not hide the VA comment
- Missing VA submission comments identified instead of invented

Those tests are engine and in-memory checks. They are not signed-in browser verification.

## Real Estate OS workspace switch checks

Local automated tests cover:

- `setClient` from PurchRock to Northline updates `selectedClientId`
- Scoped Northline deals, and Northline workspace configuration, after that switch
- Switching back to PurchRock excludes Northline deals

Those tests are engine checks. They are not signed-in browser verification of the header selector, toolbar selector, or Client Workspaces dashboard.

## Real Estate OS workspace checks

Local automated tests cover:

- Workspace creation and isolated synthetic people
- Configuration persistence that does not change the other workspace when `clientId` matches the intended workspace
- Workflow stage add and reorder
- Master template versioning that leaves the original locked template unchanged
- Approval rules scoped to one workspace
- Publish flow, in-app notification generation, and unchanged deal workflow versions
- VA perspective blocked from publishing
- SOP assistant draft proposals that do not publish rules
- Version 1 store migration

Later workspace isolation and permission tests cover crafted `clientId` rejection and permissions-matrix enforcement. Later workflow tests in `tests/reva-os-workflow.test.ts` cover:

- Complete published requirements allowing an authorized transition
- Missing required fields, documents, tasks, and pending or rejected approvals blocking a transition
- Unauthorized transitions and direct action-handler calls
- Draft workflow changes not overriding a published workflow
- Existing deals retaining `workflowVersion`
- PurchRock and Northline using their own configuration
- Pipeline and Overview stage lists following the published workflow
- Repeated blocked validation not creating duplicate tasks or notifications

Those tests are engine and in-memory checks. They are not signed-in browser verification.

Later notification tests in `tests/reva-os-notifications.test.ts` cover:

- Initial notification generation and after-hours deferral
- Reminder before and after the configured interval
- Business hours, timezone, weekends, holidays, and daylight saving
- Escalation recipients, duplicate prevention, and resolution stopping later reminders
- Reading a notification without resolving the underlying item
- Draft rules not overriding published rules
- PurchRock and Northline using separate intervals
- Unauthorized and cross-workspace notification actions
- Legacy `configs.escalationHours` approval escalations remaining on their own path

Later readiness tests in `tests/reva-os-readiness.test.ts` cover:

- Newly created incomplete workspaces listing every missing required item
- Readiness updates after a valid approval rule, notification rule, and master template
- Invalid records not counting as completed requirements
- Complete configurations submitting for review
- Unauthorized users unable to bypass validation
- Draft changes not overriding a published snapshot
- PurchRock and Northline remaining unchanged
- Optional starter configuration filling only empty records without publishing

Those tests are engine and in-memory checks. They are not signed-in browser verification.

UAT on 22 December 2026 still failed or found missing:

- SOP file upload
- Submit-from-Published versioning
- Deal workflow migration UI
- Signed-in Client Workspaces and operational workflow UI
- Signed-in notification timing UI

Signed-in browser checks for the Client Workspaces dashboard remain unverified until a session is available.

Persistence verified on 22 December 2026 without mutating PurchRock or Northline:

- Homepage refresh left `.data/reva-os.json` hash unchanged
- Restart of this Vite server left the same hash unchanged
- `loadOsState()` read version 2 and did not rewrite the file

Full UAT table: `docs/CLIENT_WORKSPACES_UAT.md`. Classification: FAIL.

## UI checks

- Confirm the app is served from this folder on port 1234.
- Sign-in is required for Command Center and Email Assistant.
- Dead Lead Run Lead Analysis must go through `/api/dead-lead/run`.
- Acquisitions Sample Conversation Test and Run Analysis must go through `/api/acquisitions/analyze`.
- If the signed-in session is unavailable, record the UI as unverified.
- On 22 December 2026 the browser showed the Sign in page. Signed-in module smoke remains Blocked.

## Unauthenticated API checks recorded on 22 December 2026

- `GET /` returned 200
- Real Estate OS, Dead Lead, and Acquisitions private routes returned 401 without a token
- `POST /api/integrations/five9/events` without a key, and with a wrong key, returned 401
- Local `POST /api/email` and `POST /functions/v1/sync-start` returned 404 because Email Assistant uses Supabase functions, not a Vite mail API

## Email Assistant checks

- Do not click Sync Inbox unless the user asks for a live scan.
- A non-terminal sync row must not leave the desk stuck without a truthful status.
- Do not deploy local write-back functions until the live schema is verified.
- The 22 December 2026 UAT did not call live `sync-start`.

## Account identity checks recorded on 28 December 2026

- `tests/account-identity.test.ts` covers designated mappings, ambiguous `sim-multi` PurchRock reporting, VA person-scoped tasks and notices, the Client → VA → revision → resubmit → approve lifecycle, cross-workspace denial, permission-escalation denial, CSM multi-workspace mapping, and demonstration persona backward compatibility.
- `npm test` passed 260 tests. `npm run lint` completed with existing warnings. `npm run build` succeeded.
- Signed-in browser UAT remains unverified. The agent browser showed Sign in.

## CSM revision checks recorded on 28 December 2026

- `tests/reva-os-csm-revision.test.ts` covers authorized CSM and Client revision with a comment, Super Admin revision of a CSM-designated submission, empty-comment rejection, CSM denial on a Client-designated task, VA and cross-workspace denial, VA notification, comment persistence, VA resubmit, and approval after resubmit.
- Existing assignment, submission, revision, and approval tests remained in the suite.
- `npm test` passed 268 tests. `npm run lint` completed with existing warnings. `npm run build` succeeded.
- Signed-in revision UI remains unverified. The agent browser showed Sign in.

## Tasks workspace checks recorded on 28 December 2026

- `tests/reva-os-task-workspace.test.ts` covers unique workspace task records, shared titles and Deal IDs, filters and search, revision-comment isolation, VA assignment scoping, Northline isolation, and notification task resolution.
- `npm test` passed 275 tests. `npm run lint` completed with existing warnings. `npm run build` succeeded.
- Signed-in Tasks UI remains unverified. The agent browser showed Sign in.

## Roadmap audit recorded on 28 December 2026

- `npm test` still passed 275 tests. This documentation pass did not re-run lint or build.
- Passing tests are not signed-in UAT and do not accept any roadmap phase.
- Phase 1 Lead Management tests do not exist yet because Phase 1 is not implemented.

## Lead Generation Center V1 checks recorded on 28 December 2026

- `tests/lead-generation.test.ts` covers additive lead migration, manual create and assignment, demo discovery outcomes, explainable scoring, duplicate independence, restricted and unknown-permission gates, idempotent transfer, Dead Lead surfacing, CSV mock discovery, unconfigured-source denial, and workspace isolation.
- Enrichment handoff now adds a new lead when the address already exists and flags `shared_address_review`.
- `npm test` passed 284 tests. `npm run lint` completed with existing warnings. `npm run build` succeeded.
- Signed-in Lead Generation and Lead Management UI remains unverified. The agent browser showed Sign in.

## Lead Generation V2 checks recorded on 29 December 2026

- `tests/lead-generation-v2.test.ts` covers published-rule consumption, draft-versus-snapshot isolation, different client criteria, CSV/XLSX-style import and provenance, missing-information review, duplicate independence, restricted and unknown permission gates, idempotent Lead Management handoff, crafted `clientId` rejection, mock adapter zero external calls, and local schedule duplicate prevention.
- Existing V1 demo discovery tests remained in the suite.
- `npm test` passed 296 tests. `npm run lint` completed with existing warnings. `npm run build` succeeded.
- Signed-in Lead Generation V2 UI remains unverified. The agent browser showed Sign in.
- Dataset import mapping is covered in the engine and preview helper. The current UI uses suggested aliases and does not yet expose a full column-mapping editor.

## Document Center V2 checks recorded on 29 December 2026

- `tests/document-center-v2.test.ts` covers valid and invalid uploads, path-safe storage identifiers, preservation of `D-1` / `D-2` / `D-NL-1`, duplicate filenames, independent document IDs, version history, VA submission, designated Client review, revision comments, rejection of revision comments shorter than 8 characters, missing historical comments, notifications, workspace isolation, search, and untrusted comment storage.
- `npm test` passed 311 tests. `npm run lint` completed with existing warnings. `npm run build` succeeded.
- Unauthenticated `/api/reva-os/documents/upload` and `/api/reva-os/documents/file` returned 401.
- Signed-in Document Center UI remains unverified. The agent browser showed Sign in.
- Manual checklist: `docs/DOCUMENT_CENTER_UAT.md`.
- Later on 29 December 2026, Document Center now explains that Request revision needs a reviewer comment of at least 8 characters. `npm test` passed 312 tests. Lint completed with existing warnings. Build succeeded. Signed-in review UI remains unverified.
- Later the same day, Document Center gained a split-view layout, four detail tabs, and previous-version file requests. New checks cover independent display titles, amber waiting statuses, previous-version storage lookup, document-id activity history, and analysis bound to document and version. `npm test` reported 327 passed and 3 failed. The failures remain the live-store checks for `D-6kdt66`, Cedar Demo, and PurchRock published version 1. Lint completed with existing warnings. Build succeeded. Signed-in Document Center UI remains unverified.
- Later the same day, `loadOsState()` was changed to fail closed on an unreadable existing store, and automated tests were isolated from the live server and live `.data` files. `tests/reva-os-store.test.ts` covers missing-file bootstrap in a temp directory and confirms a corrupt existing store is not overwritten. Recovery denial checks use an isolated temporary accounts file and a random local port. `npm test` passed 335 tests. Lint completed with existing warnings. Build succeeded. Live hashes stayed `072BBFA3A5CCCA20D080E8E5874E63FB7475DDF02AF4CEC4A425364329FA0F2F` for the OS store and `1711E6CB7788B9F45BAD98650A94D11FC400E5007A0357D212F5EB1BF5035F18` for accounts. Document Center UAT remains open.

## Contract Intelligence V1 checks recorded on 29 December 2026

- `tests/contract-intelligence-v1.test.ts` covers PDF/DOCX/hex text extraction, OCR flags, field-to-document-version binding, missing information, conflicting dates, unsupported documents, ignored document instructions, no legal-validity determination, VA finding review, VA denial of proposed-task approval, Client approval creating a task, cross-workspace rejection, version re-review, persistence, zero paid or external calls, and analysis of existing `D-1`.
- After Mock V1 implementation, `npm test` first passed 325 tests while the live store still contained `D-6kdt66`. `npm run lint` completed with existing warnings. `npm run build` succeeded.
- Unauthenticated `POST /api/reva-os/documents/analyze` returned 401.
- A later read found `.data/reva-os.json` rewritten at 3:03:34 PM to seed records only. `D-6kdt66` and Cedar Demo were absent. Stored PDF bytes remained under `.data/reva-documents/`. No backup of the previous store was found. This pass did not restore or reset the store.
- After that rewrite, `npm test` reported 322 passed and 3 failed. The failures are live-store checks for `D-6kdt66`, Cedar Demo, and PurchRock published version 1.
- Later the same day, those live-store checks were moved to isolated fixtures. The live store was not restored. `D-6kdt66` remains missing from `.data/reva-os.json`.
- Signed-in Contract Intelligence UI remains unverified. The agent browser showed Sign in.
- Manual checklist: `docs/CONTRACT_INTELLIGENCE_UAT.md`.

## Lead Generation V4 checks recorded on 30 December 2026

- Baseline before stabilization: `npm test` passed 343 tests. `npm run lint` completed with existing warnings. `npm run build` succeeded.
- Unauthenticated `/api/lead-generation/status`, `/registry`, `/jobs`, `/locations`, and POST `/run` returned 401.
- After stabilization repairs, `tests/lead-generation-v4.test.ts` covers 50-state validation, ZIP lookup, invalid ZIP and request ID rejection, disabled-source isolation, empty mismatched searches, CSV `isDemo` export, demo and unknown-permission handoff blocks, VA and client-team review denial, fail-closed corrupt store loading, and unauthenticated handler rejection.
- `npm test` passed 349 tests. Lint completed with existing warnings. Build succeeded.
- Live `.data/reva-os.json` and `.data/reva-accounts.json` hashes stayed unchanged. `.data/lead-generation/` was not created by the isolated tests.
- Signed-in V4 UI remains unverified. The agent browser showed Sign in.
- Manual checklist: `docs/LEAD_GENERATION_UAT.md`.
