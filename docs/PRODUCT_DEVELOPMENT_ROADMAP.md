# REVA Real Estate OS product development roadmap

Last updated: 30 December 2026  
Project: `C:\Users\Admin\Desktop\AI Project`  
App: `http://127.0.0.1:1234/`  
Branch: `Sandbox`

This is the live tracker. Source code and verified tests win if a document disagrees. Passing automated tests is not signed-in UAT. Local sandbox acceptance is not production readiness.

Statuses: `NOT STARTED`, `IN DEVELOPMENT`, `AUTOMATED TESTED`, `MANUAL UAT PENDING`, `BLOCKED`, `ACCEPTED`, `PRODUCTION READY`.

Current verified suite after Lead Generation V4 stabilization: **349 passed**, 0 failed. Lint completed with existing warnings. Build succeeded. The agent browser showed Sign in. No phase is `ACCEPTED` or `PRODUCTION READY`.

The 29 December 2026 note that the suite was 327 passed and 3 failed remains historical for that earlier Document Center layout pass.

Priority on 30 December 2026: Lead Generation V4 local demonstration is the current Lead Generation work. V1 and V2 remain in place. Document Center V2 local file handling is also implemented. Live providers remain disabled. See `docs/LEAD_GENERATION_V4.md`, `docs/LEAD_GENERATION_ARCHITECTURE.md`, `docs/LEAD_GENERATION_UAT.md`, `docs/PROPERTY_DATA_PROVIDERS.md`, and `docs/DOCUMENT_CENTER_ARCHITECTURE.md`.

## Product direction

REVA is an AI-managed real estate operations platform for investment and wholesaling companies. It is not a generic CRM or a GoHighLevel clone.

Target lifecycle:

Lead intake → Lead validation → Lead qualification → Acquisitions → Property and Deal Workspace → Underwriting → Contract → Transaction Coordination → Closing → Reporting.

Shared rules:

- One workspace identity and stable contact, lead, property, and deal IDs
- No duplicate lead or deal stores per automation
- Published client rules, audit history, authenticated permissions
- Evidence-backed AI output and human approval for sensitive actions
- No automatic outreach or destructive merge

## Current foundation

Already present and preserved:

- Supabase sign-in, both Super Admin accounts, CSM / VA / Client test accounts
- Role navigation, account-to-person mapping, workspace isolation
- Client Workspaces configuration and published rules
- Task assignment, submission, revision, approval, notifications
- Redesigned Tasks and Collaboration workspace with independent task IDs and a details drawer
- Lead List Enrichment Mock, Dead Lead Reactivation console, Acquisitions Call Analyst console
- Command Center and Email Assistant

Current Lead Management is a workspace table plus enrichment. Live `.data/reva-os.json` still has the original 7 leads: `L-PR-001` through `L-PR-006` and `L-NL-001`. There is no `createLead` action.

Lead Enrichment Connected Test was last live-probed on 28 December 2026 and returned HTTP 404 because POST `reva-real-estate-leads/v2` was not registered. This roadmap pass did not send another live request. `.env.local` contains `N8N_LEAD_ENRICHMENT_KEY` and `N8N_LEAD_ENRICHMENT_WEBHOOK_MODE`. Secret values are not recorded here.

## Phase 0 — Foundation stabilization

**Objective.** Finish signed-in acceptance of the current local product without expanding scope.

**Scope.** Super Admin, CSM, VA, and Client sign-in; account-to-person mapping; workspace isolation; redesigned Tasks workspace; independent task IDs; notification-to-drawer navigation; revision comments; designated-reviewer rules; approval lifecycle; persistence.

**Dependencies.** Existing accounts, mappings, and stores. No store reset.

**Development status.** `MANUAL UAT PENDING`

**Features implemented.** Account mapping, collaboration lifecycle, shared revision form, designated-reviewer denial, Tasks redesign. Engine and UI source tests passed.

**Acceptance criteria.** Owner completes the signed-in checklist and records evidence. Confirmed defects are fixed without new product scope.

**Test evidence.** `npm test` 275 passed. Signed-in UI unverified in the agent browser.

**Known blockers.**

- Signed-in role menus, mapping, Tasks drawer, and collaboration lifecycle are not independently verified
- Client Workspaces UAT remains FAIL
- Client-created reviews stay Client reviews. CSM cannot decide `T-nhnra6`
- Live `T-nhnra6` was later observed as Revision Required and waiting on VA after owner UAT
- `sim-multi` on PurchRock remains ambiguous until an explicit mapping is saved
- Production RLS and backend-scoped multi-tenant storage are not implemented

**Manual UAT requirements.** Use existing accounts. Do not paste passwords. Follow the checklist in `docs/FULL_SYSTEM_FUNCTIONAL_AUDIT.md` and `docs/CLIENT_WORKSPACES_UAT.md`.

**Next action.** Owner completes Phase 0 signed-in UAT. Do not close findings without evidence.

## Phase 1 — Lead Management V2

**Objective.** Make Lead Management the central lead record for intake, review, assignment, and qualification.

**Scope.** Manual create/edit, enrichment intake, search/filter/sort/pagination, assignment, status, permission tracking, history, seller facts, duplicate review, published-rule qualification, AI history, next action, follow-up task, approved automation handoff. Distinct contact, lead, and property identities. No outreach or destructive merge.

**Dependencies.** Phase 0 mapping and isolation. Existing enrichment runs and handoff. Published `businessRules`. Tasks workspace UI pattern.

**Development status.** `MANUAL UAT PENDING`

**Features implemented.** Canonical lead, contact, and property identities. Manual create and edit. Search, filters, sorting, and pagination. VA assignment. Permission and restriction tracking. Activity history. Lead Generation Center with campaign criteria, mock sources, synthetic discovery, explainable scoring, review, approval, and idempotent handoff. V2 adds published business-rule qualification, dataset import, source metadata, mock adapters, and local schedules. V4 adds nationwide mock search, a source registry, staging review, and CSV download. Enrichment address matches are flagged for review instead of skipped. Convert-to-deal remains unimplemented.

**Acceptance criteria.** An uploaded synthetic lead can be normalized, reviewed, approved, transferred into Lead Management, assigned to an authorized VA, and updated without duplicate records or cross-workspace exposure. Lead Generation V1 acceptance is listed in the owner request and `docs/LEAD_GENERATION_UAT.md`.

**Test evidence.** `tests/lead-generation.test.ts`, `tests/lead-generation-v2.test.ts`, `tests/lead-generation-v4.test.ts`, and the enrichment handoff test passed. After V4 stabilization on 30 December 2026, `npm test` passed 349 tests. Signed-in UI unverified.

**Known blockers.** Signed-in UAT is outstanding. Connected enrichment webhook was not re-probed in this pass. Lead Generation V2 discovery consumes published workspace business rules. Lead Management itself still does not independently qualify existing leads. Convert-to-deal is Phase 2. Live property providers are not enabled. V4 SQL was not applied. The V4 webhook was not imported or activated.

**Manual UAT requirements.** Follow `docs/LEAD_GENERATION_UAT.md`.

**Next action.** Owner completes signed-in Lead Generation, Lead Management, and V4 UAT. Do not mark ACCEPTED without that evidence. Do not start Phase 2 until Phase 1 is accepted.

## Lead Generation V4 current work

**Development status.** `MANUAL UAT PENDING`

**Features implemented.** Nationwide mock search for the 50 states, local ZIP resolution, source registry, staging review, CSV download, and Lead Management handoff blocked for demo and unknown-permission rows. Firecrawl, RentCast, live n8n, and paid calls stay disabled.

**Known blockers.** Signed-in V4 UI was not verified on 30 December 2026 because the agent browser showed Sign in. Proposed SQL `supabase/migrations/20261230010000_lead_generation_v4.sql` was not applied. Export `docs/n8n/REVA_Lead_Generation_Center_V4.json` was not imported or activated.

**Next action.** Owner completes the V4 signed-in checklist. Keep live integrations off.

## Phase 2 — Universal Property and Deal Workspace

**Objective.** Dedicated property and deal records with controlled lead-to-deal conversion.

**Scope.** Workspace-scoped Universal Deal IDs, property workspace, linked leads and contacts, conversion that preserves related information.

**Dependencies.** Phase 1 identities.

**Development status.** `NOT STARTED`

**Features implemented.** Existing deals such as `PR-2026-001`, deal drawer, published workflow stage changes. No create-deal or convert-lead action.

**Acceptance criteria.** A qualified lead becomes a uniquely identified deal with related information preserved.

**Test evidence.** Workflow and deal-drawer engine tests. Conversion unimplemented.

**Known blockers.** Lead records currently store `dealId` as a string and are not a full property model.

**Manual UAT requirements.** Convert one synthetic qualified lead and confirm the original lead remains.

**Next action.** Start only after Phase 1 is accepted.

## Phase 3 — Acquisitions Intelligence

**Objective.** Extend call analysis and seller qualification with evidence and human review.

**Development status.** `NOT STARTED`

**Features implemented.** Acquisitions Call Analyst local console. Dead Lead console. Motivated Seller Qualification card is Not Implemented. Five9 is not connected.

**Known blockers.** Live Acquisitions webhook, Five9 access, paid AI.

**Next action.** After Phase 2. Keep synthetic transcripts for local work.

## Phase 4 — Underwriting Engine

**Objective.** Deterministic, client-approved underwriting with sourced inputs.

**Development status.** `NOT STARTED`

**Features implemented.** Underwriting screen shows asking price only. No MAO or profit calculation.

**Next action.** After Phase 2 deal records exist.

## Phase 5 — Document and Contract Intelligence

**Objective.** Secure file handling and human-confirmed extraction.

**Development status.** `MANUAL UAT PENDING`

**Features implemented.** Document Center V2 accepts local PDF, DOCX, and approved image uploads, stores them privately in the sandbox, and supports preview, download, search, categories, versions, comments, submission, designated review, and notifications. The workspace uses a split view with Preview, AI Analysis, Review, and History tabs. Contract Intelligence V1 adds local mock analysis, OCR flags, evidence-backed findings, a review queue, human confirmation, and proposed follow-up tasks that require Client or CSM approval. SOP `.txt` / `.md` upload remains in Client Workspaces. Live AI extraction is not implemented.

**Acceptance criteria.** An authorized VA can upload a fictional file, submit it, and receive a designated reviewer decision without cross-workspace exposure or filename overwrite. Mock analysis findings stay attached to the source document and version and require human review.

**Test evidence.** `tests/document-center-v2.test.ts` and `tests/contract-intelligence-v1.test.ts` cover the local engine. After the Document Center layout pass, `npm test` reported 327 passed and 3 failed. The failures remain live-store checks. Signed-in UI unverified.

**Known blockers.** Signed-in UAT is outstanding. Malware scanning and production storage are not implemented. Live AI document processing is not implemented. The live sandbox store currently contains seed documents only; `D-6kdt66` is missing from `.data/reva-os.json`.

**Manual UAT requirements.** Follow `docs/DOCUMENT_CENTER_UAT.md` and `docs/CONTRACT_INTELLIGENCE_UAT.md`. Use fictional files only.

**Next action.** Restore or re-create authorized sandbox records only with owner approval. Owner completes signed-in Document Center and Contract Intelligence UAT. Do not accept real client documents until malware scanning and production storage exist.

## Phase 6 — Transaction Coordination

**Objective.** Milestone engine with published checkpoints and readiness.

**Development status.** `NOT STARTED`

**Features implemented.** Transactions page, blocked-deal rule, published stage requirements. No dedicated milestone model.

**Next action.** After Phases 2 and 5.

## Phase 7 — Managed Workforce and Quality Assurance

**Objective.** Configurable review, SLA, workload, and verified performance metrics.

**Development status.** `NOT STARTED`

**Features implemented.** Creator-review default, approval matrix configuration, task lifecycle, notification timing. No two-stage QA or recurring tasks.

**Next action.** Preserve creator review as the default until a client publishes another rule.

## Phase 8 — Executive Intelligence and Value Reporting

**Objective.** Honest operational dashboards and exports.

**Development status.** `NOT STARTED`

**Features implemented.** Reports page calculates sandbox waiting, blocked, approval, and completion counts. It states that no ROI or savings figure is calculated.

**Next action.** Do not present simulated savings as business results.

## Phase 9 — Client Workspace Factory

**Objective.** Reusable operating templates with versioning and explicit approval.

**Development status.** `NOT STARTED`

**Features implemented.** Client Workspaces configuration center, starter kit, publish lifecycle. No industry template factory.

**Next action.** Never copy confidential records between workspaces.

## Phase 10 — Integration and commercial readiness

**Objective.** Approved adapters and production architecture.

**Development status.** `NOT STARTED`

**Features implemented.** Mock or disconnected integration records. Local authenticated APIs. No production RLS, scheduler, or live vendor connections.

**Known blockers.** Five9, n8n live passes, Drive, Podio, Smarter Contact, production SQL.

**Next action.** Plan security throughout earlier phases. Do not deploy, run production SQL, or activate remote workflows without approval.

## Phase 1 implementation plan — Lead Management V2

Do not implement this plan until the owner approves it.

### Inspect existing functionality

- `LeadManagementPanel` renders `LeadTable` and `LeadEnrichmentPanel`
- Lead type: `id`, `clientId`, `dealId`, `address`, `seller`, `source`, `permission`, `qualified`, `stage`
- No `createLead`, `updateLead`, or `assignLead` actions
- Enrichment handoff appends approved rows and skips existing IDs
- Handoff also skips an existing normalized address
- Published `businessRules` are stored and used for workspace readiness, not by Lead Management
- Tasks workspace already provides the target UI pattern

### Dependencies

- Authenticated `/api/reva-os/` and `/api/lead-enrichment/`
- Account-mode workspace projection
- Existing enrichment review and reprocess confirmation
- Task `createTask` for follow-up work
- Published workspace rules when a Published snapshot exists

### Proposed data relationships

Keep one Lead Management store in `.data/reva-os.json`. Do not create a second lead database.

Add stable identities:

- `contactId` — a person or organization contact
- `leadId` — the current `Lead.id`
- `propertyId` — a property record
- optional `dealId` — remains empty until Phase 2 conversion

Relationships:

- One contact may have many leads
- One property may have many leads
- Two leads may share a name, phone, or address and remain separate records
- Duplicate review links records; it does not merge them
- Enrichment run rows keep `runId` and `row_id` as evidence
- Follow-up tasks store `leadId` once that field exists, or a clearly labeled lead reference if task schema change is deferred

Architecture change to approve first:

1. Extend the lead record instead of replacing it
2. Add contact and property collections scoped by `clientId`
3. Migrate existing 7 leads additively: keep IDs, create matching contact and property records, do not rewrite history
4. Change handoff so a shared address creates a review flag, not an automatic skip or merge
5. Keep existing lead IDs such as `L-PR-001`

This is a local sandbox schema extension. It is not a production SQL migration.

### Scope

In scope:

- Compact Lead Management workspace using the Tasks pattern
- Manual create and edit
- Search, filters, sorting, pagination
- Assignment to an authorized workspace VA
- Status and permission updates
- Seller motivation, asking price, property condition, selling timeline, decision-maker
- Duplicate review without merge
- Qualification against published required fields and criteria
- Enrichment evidence and review history on the lead
- Next action and follow-up date
- Create a related task
- Approved enrichment handoff into the same store

Out of scope:

- Lead-to-deal conversion
- Paid enrichment
- Outreach
- Connected Test unless separately approved
- Underwriting, documents, transactions

### Security and data risks

- Cross-workspace lead reads or writes
- VA seeing another VA’s assigned leads if assignment is added
- Unknown or denied permission treated as approval
- Address-based skip hiding a distinct seller
- Enrichment overwrite of existing IDs
- Signed-in UI claimed without evidence

### Complexity

Medium-high. New actions, additive migration, UI workspace, handoff rule change, and tests. Reuse enrichment, permissions, and Tasks UI patterns.

### Files likely to change

- `src/reva-os/types.ts`
- `src/reva-os/engine.ts`
- `src/reva-os/migrate.ts`
- `src/reva-os/seed.ts`
- `src/reva-os/reva-os.tsx`
- `src/reva-os/lead-enrichment-core.ts`
- `server/lead-enrichment-plugin.ts`
- `server/reva-os-plugin.ts` if projection must include new collections
- `src/accounts/authorize.ts` if lead projection is required
- `tests/reva-os-leads.test.ts` (new)
- `tests/lead-enrichment.test.ts`
- docs listed in the governance section

### Existing automations that can connect without breaking current behavior

| Automation | Current connection | Phase 1 use |
| --- | --- | --- |
| Lead List Enrichment | Approved handoff appends Lead Management rows | Keep Mock path. Change address skip to duplicate review. Do not require Connected Test |
| Dead Lead Reactivation | Separate console and store | Read existing lead IDs later. Do not rewrite Dead Lead in Phase 1 |
| Acquisitions Call Analyst | Separate console | No Phase 1 write path |
| Motivated Seller Qualification | Not implemented | Remains unavailable |
| Placeholder automations | Not implemented | Leave unchanged |

### Acceptance criteria

1. Manual create writes one new workspace-scoped lead with a stable ID
2. Edit updates that ID only
3. Search, filters, sorting, and pagination return the correct unique rows
4. Authorized Client or CSM can assign a lead to a workspace VA
5. VA can update only authorized assigned work
6. Restricted or unknown permission cannot be treated as outreach approval
7. Shared name, phone, or address does not auto-merge records
8. Qualification uses published required fields and criteria, or reports that no published rules exist
9. Approved enrichment rows enter Lead Management once
10. Existing `L-PR-001` through `L-PR-006` and `L-NL-001` remain
11. Northline cannot read or write PurchRock leads
12. Follow-up can create a task without outreach
13. Refresh preserves the new records
14. Signed-in UI is verified by the owner before Phase 1 is accepted

### Phase 1 test plan

- Isolated fixtures for create, edit, assign, qualify, duplicate review, handoff, isolation, persistence
- Existing enrichment, task, identity, and permission tests
- `npm test`, `npm run lint`, `npm run build`
- Signed-in browser UAT by the owner

## Governance

Work on one phase at a time. Phase 1 stays unimplemented until approved.

Do not commit, push, deploy, reset stores, change credentials, or modify remote n8n workflows.
