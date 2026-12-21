# REVA EFFICIENCY — N8N WEBHOOK & LIVE DATA INTEGRATION

## 1. Your role and objective

Act as the senior full-stack engineer and integration architect responsible for REVA EFFICIENCY.

You have already built the application based on our approved REVA EFFICIENCY Master Cursor Implementation Brief.

We are now moving into the actual integration phase.

I have an existing, working n8n AI Email Assistant workflow that scans my Gmail inbox, categorizes emails, extracts outstanding requests, identifies deadlines, creates safe unsent drafts, and currently generates an HTML dashboard that is emailed to me.

I want to replace that emailed dashboard with live data inside REVA EFFICIENCY.

The objective is to create a secure two-way integration between the existing application and n8n.

I want to click a Sync Inbox button inside Efficiency, trigger the n8n workflow through a webhook, allow n8n to process my inbox, and receive the resulting structured information directly inside the application.

This must be a genuine functional integration, not a visual demonstration.

## 2. Inspect the existing application first

Before implementing anything, inspect the entire existing repository.

Identify:

- Current frontend architecture.
- Existing dashboard components.
- Authentication implementation.
- Existing database schema.
- Existing Supabase tables, migrations and Edge Functions, if applicable.
- Existing API routes.
- Current application settings.
- Existing synchronization components.
- Environment variable configuration.
- Existing mock or demonstration data.
- Existing n8n integration code, if any.
- The approved master product and design specification.

Reuse existing components and infrastructure wherever possible.

Do not rebuild the application.

Do not duplicate existing database tables or create conflicting integration systems.

If the latest n8n workflow JSON is available inside the repository, inspect its complete structure, connections, node names, data outputs, triggers and execution modes.

The last known workflow version is AI Email Sorter V3.1.5 — Dashboard Mode Fixed.

Use the actual latest export as the source of truth if a newer version exists.

If the workflow JSON is unavailable, complete the application-side integration and clearly document the required n8n changes. Do not invent an existing workflow structure.

## 3. Non-negotiable requirements

- Efficiency must NEVER send emails.
- The connected n8n workflow must no longer email me the HTML dashboard.
- Reply drafts must remain unsent inside Gmail.
- Efficiency may display verified drafts in read-only mode.
- Existing AI classification and draft safety logic must remain intact.
- Never expose the n8n webhook secret in frontend JavaScript.
- Never expose service-role keys, database credentials or administrative API keys.
- No unauthenticated user may trigger inbox processing.
- No unauthenticated user may retrieve synchronized email information.
- Never fabricate email records, dashboard metrics, synchronization progress or successful execution results.
- Never overwrite personal task statuses during automatic synchronization.
- Never remove valid existing records because of an incomplete or failed sync.
- Preserve the approved Apple-inspired REVA EFFICIENCY design.

## 4. Required integration architecture

Implement the following architecture:

Efficiency frontend
→ Authenticated Efficiency backend
→ Secure n8n production webhook
→ Existing Email Assistant workflow
→ Secure Efficiency ingestion API
→ Persistent database
→ Automatic dashboard refresh

The frontend must not directly call the n8n webhook.

The application backend must act as a secure intermediary.

There must be two separate authentication boundaries:

1. Efficiency backend authenticating to n8n.
2. n8n authenticating to the Efficiency ingestion API.

Use independent credentials for these two directions.

Do not use my application login password as an integration credential.

## 5. Add a Sync Inbox button

Add a prominent Sync Inbox button to the existing Executive Overview dashboard.

Also make the synchronization control available inside Settings → Integration.

Follow our approved design system:

- Apple-inspired layered surfaces.
- Soft dark appearance.
- REVA blue accent.
- Rounded buttons.
- Subtle spring-based interactions.
- Responsive behavior.
- Reduced-motion support.

The button must support the following states:

- Ready.
- Connecting.
- Synchronizing.
- Completed.
- Failed.
- Already running.
- Integration not configured.

When clicked:

1. Verify the authenticated user.
2. Verify the user's permission to synchronize the mailbox.
3. Check whether another synchronization is already running.
4. Create a unique synchronization run.
5. Call the configured n8n webhook through the server.
6. Receive acknowledgment from n8n.
7. Display the synchronization progress interface.
8. Receive actual processing updates.
9. Refresh dashboard information as verified records arrive.
10. Display the final synchronization result.

Disable repeated synchronization requests while a run is active.

The backend must also enforce this restriction. Frontend button disabling alone is not sufficient.

## 6. Create the application-side trigger endpoint

Create an authenticated backend endpoint that initiates synchronization.

Proposed endpoint:

POST /api/sync/start

Adapt this route to the application's existing backend architecture.

If the application uses Supabase Edge Functions, implement an equivalent authenticated Edge Function rather than introducing an unnecessary second backend.

The endpoint must:

- Validate the user's authentication token.
- Resolve the authorized mailbox from the authenticated account.
- Reject unauthorized requests.
- Apply rate limiting.
- Prevent concurrent processing of the same mailbox.
- Generate a unique sync_run_id.
- Create a persistent synchronization record.
- Call the configured n8n webhook using a server-side secret.
- Return the run ID to the frontend.
- Record webhook connectivity errors.
- Handle ambiguous network failures without blindly launching duplicate executions.

The request to n8n should follow this proposed structure:

```json
{
  "schema_version": "1.0",
  "sync_run_id": "SERVER_GENERATED_UUID",
  "mode": "app_sync",
  "requested_at": "ISO_8601_TIMESTAMP",
  "source": "reva_efficiency"
}
```

The connected mailbox must be determined by trusted server-side configuration, not arbitrary information supplied by the browser.

Never accept a webhook URL or callback URL from an untrusted request.

## 7. Configure the n8n Webhook Trigger

Prepare the corresponding n8n webhook configuration.

Proposed node name:

Efficiency Webhook Trigger

Proposed configuration:

- Node: Webhook.
- HTTP Method: POST.
- Path: efficiency-inbox-sync.
- Authentication: Header Auth.
- Header name: X-Efficiency-Trigger-Key.
- Header value: A strong randomly generated secret.
- Response mode: Using Respond to Webhook node.

Use a node version compatible with my installed n8n instance.

The production webhook URL will follow this general structure:

https://MY-N8N-DOMAIN/webhook/efficiency-inbox-sync

Do not assume or hardcode my actual n8n domain.

Explain the difference between the test webhook URL and the production webhook URL.

Production must use the production URL after the workflow has been appropriately activated or published.

## 8. Add an immediate webhook acknowledgment

Do not make the browser wait for the entire inbox to finish processing.

Email scanning, AI classification and draft verification may take a considerable amount of time.

After validating the incoming request and successfully claiming the synchronization run, use a Respond to Webhook node to acknowledge the request.

Proposed response:

HTTP 202 Accepted

```json
{
  "accepted": true,
  "sync_run_id": "RECEIVED_RUN_ID",
  "status": "accepted"
}
```

The Respond to Webhook node must occur before the long-running email processing begins.

The workflow must continue processing after acknowledging the request.

Do not treat this acknowledgment as proof that synchronization has completed.

The frontend must monitor the persisted synchronization run until n8n reports a verified terminal result.

The webhook response branch must not break the existing manual and scheduled trigger paths.

## 9. Integrate the new execution mode

The existing Email Assistant supports different execution modes for manual processing, scheduled processing and scan-only processing.

Add a dedicated execution mode:

app_sync

Requirements:

- Preserve the existing execution context throughout the workflow.
- Carry sync_run_id through every required processing branch.
- Ensure the application-triggered execution processes the inbox.
- Ensure it reaches the outstanding-conversation extraction stage.
- Ensure the execution is not incorrectly stopped by the existing Send Dashboard This Run? condition.
- Separate the decision to synchronize application data from the old decision to send an email dashboard.
- Disable all email dashboard delivery for the application integration.
- Preserve scheduled processing where applicable.
- Route scheduled synchronization through the same secure ingestion mechanism.
- Prevent scheduled and manually triggered runs from overlapping for the same mailbox.

Do not simply set sendDashboard to true if doing so would cause the old email delivery nodes to execute.

Use separate execution flags, such as:

```json
{
  "mode": "app_sync",
  "syncToApp": true,
  "sendDashboard": false
}
```

Inspect the actual execution mode validation logic and update it consistently.

## 10. Preserve the existing email intelligence engine

Do not rebuild the AI Email Assistant inside Efficiency.

The existing n8n workflow remains responsible for:

- Gmail inbox retrieval.
- Email classification.
- Sender identification.
- REVA Operations sender-domain rules.
- REVA OM sender-address rules.
- Conversation context.
- AI action extraction.
- Deadline extraction.
- Draft eligibility.
- Draft safety validation.
- Same-thread Gmail draft creation.
- Existing draft verification.
- Managed Gmail label application.
- Outstanding-conversation identification.

The application is responsible for:

- Authentication.
- Initiating synchronization.
- Receiving structured information.
- Storing and updating records.
- Displaying email intelligence.
- Managing personal tasks.
- Presenting analytics.
- Displaying synchronization status.
- Providing approved personalization settings.

## 11. Create the n8n data ingestion API

Create a secure server-side endpoint that receives structured email records from n8n.

Proposed endpoint:

POST /api/integration/emails/upsert

If using Supabase Edge Functions, implement the equivalent function.

Authentication:

Authorization: Bearer EFFICIENCY_INGESTION_SECRET

This credential must be different from the secret used to trigger n8n.

The ingestion endpoint must:

- Authenticate the integration credential.
- Resolve the authorized mailbox.
- Validate the payload schema.
- Validate the synchronization run.
- Enforce payload size limits.
- Reject unauthorized mailbox access.
- Prevent duplicates.
- Reject stale or conflicting updates.
- Perform transactional database upserts where appropriate.
- Preserve user-controlled task information.
- Return structured success or failure responses.

Store each individual email record, including non-actionable emails.

The All Emails page should contain synchronized inbox records, while the Action Center must display only qualifying outstanding conversations.

## 12. Proposed email data contract

Use the following proposed payload as a starting point.

Adapt it to the existing application database and the actual n8n workflow outputs.

```json
{
  "schema_version": "1.0",
  "sync_run_id": "UUID",
  "batch_id": "UNIQUE_BATCH_ID",
  "messages": [
    {
      "provider": "gmail",
      "message_id": "GMAIL_MESSAGE_ID",
      "thread_id": "GMAIL_THREAD_ID",
      "subject": "Weekly operations report",
      "sender": {
        "name": "Example Sender",
        "email": "sender@example.com"
      },
      "received_at": "2026-12-17T14:00:00Z",
      "labels": [
        "AI/Priority/High",
        "AI/Action/Needs Reply",
        "AI/System/Processed"
      ],
      "priority": "high",
      "action_type": "needs_reply",
      "requires_attention": true,
      "request": {
        "summary": "Review the weekly report and provide feedback.",
        "original_quote": "Could you review the weekly report and provide feedback?"
      },
      "deadline": {
        "original_text": "Friday",
        "normalized_at": null,
        "is_confirmed": false
      },
      "draft": {
        "status": "ready",
        "exists": true,
        "draft_id": "VERIFIED_GMAIL_DRAFT_ID",
        "preview": null,
        "verified_at": "2026-12-17T14:10:00Z"
      },
      "review": {
        "required": false,
        "reason": null
      },
      "observed_at": "2026-12-17T14:10:00Z"
    }
  ]
}
```

All values above are illustrative.

Do not write these sample records into my production database.

Support null values for unavailable information.

Do not invent sender names, deadlines, reply previews or draft IDs.

A draft preview may only be synchronized if it is the actual verified draft and its storage is permitted by the approved data retention settings.

An AI-generated proposed reply is not equivalent to an existing Gmail draft.

If a conversation has no actual verified draft, do not mark it ready.

## 13. Synchronize existing and previously processed emails

This requirement is especially important.

The workflow must not synchronize only newly processed or unread emails.

Our current workflow already applies the AI/System/Processed label.

Many existing inbox emails already have that label.

If synchronization excludes these messages, Efficiency will display an incomplete dashboard.

The initial synchronization must:

- Retrieve all current inbox messages.
- Include read and unread messages.
- Include previously processed messages.
- Include current managed labels.
- Identify outstanding requests from previously processed conversations.
- Verify existing draft availability.
- Include non-actionable records for the All Emails page.
- Preserve existing Gmail labels.
- Avoid unnecessarily generating duplicate drafts.

Implement pagination and complete inbox retrieval.

Do not silently truncate the synchronization to the first 25 or 50 messages.

Use incremental synchronization for future updates where safe, while retaining a complete reconciliation mechanism.

An execution with zero newly processed emails must still be capable of synchronizing existing outstanding conversations.

## 14. Synchronize the outstanding action queue separately

Store individual messages using their provider message IDs.

Build the primary Action Center around outstanding conversations using their thread IDs.

Use a distinct action synchronization or reconciliation operation.

Proposed endpoint:

POST /api/integration/actions/reconcile

The workflow should supply:

- Synchronization run ID.
- Current outstanding conversation records.
- Actual sender information.
- Extracted request.
- Supporting email quotation.
- Original deadline wording.
- Validated deadline where available.
- Current priority.
- Current classifications.
- Verified draft availability.
- Review flags.

Only reconcile missing or resolved action items when the workflow confirms a complete and authoritative inbox snapshot.

An incomplete or failed run must not incorrectly dismiss existing action items.

Do not equate a conversation leaving the inbox with the user personally marking the task completed.

Maintain separate mailbox state and personal task state.

Preserve:

- Personal notes.
- Pinned conversations.
- Personal deadlines.
- Snooze preferences.
- Pending/In Progress/Waiting/Completed/Dismissed statuses.
- Follow-up tracking.

If a completed conversation receives a genuinely new actionable request, identify the new activity without silently erasing the previous completion history.

## 15. Create a synchronization progress API

Create an integration endpoint for workflow progress.

Proposed endpoint:

POST /api/integration/sync/progress

Proposed payload:

```json
{
  "sync_run_id": "UUID",
  "event_id": "UNIQUE_EVENT_ID",
  "sequence": 1,
  "status": "running",
  "stage": "processing_messages",
  "counts": {
    "discovered": 50,
    "processed": 12,
    "synchronized": 10,
    "drafts_created": 4,
    "drafts_verified": 5,
    "errors": 0
  },
  "reported_at": "ISO_8601_TIMESTAMP"
}
```

These numerical values are examples only.

Supported processing stages should include:

- Accepted.
- Connecting.
- Scanning inbox.
- Correcting sender classifications.
- Processing messages.
- Extracting outstanding requests.
- Verifying drafts.
- Synchronizing records.
- Reconciling action items.
- Completed.
- Completed with errors.
- Failed.

Use actual workflow events and counters.

Do not use fake percentages or frontend timers to simulate processing.

If the total message count is unknown, use an indeterminate progress indicator.

Ensure stale or out-of-order progress events cannot regress a completed synchronization.

## 16. Create a synchronization completion API

Proposed endpoint:

POST /api/integration/sync/complete

Proposed payload:

```json
{
  "sync_run_id": "UUID",
  "status": "completed",
  "snapshot_complete": true,
  "counts": {
    "emails_synchronized": 50,
    "outstanding_conversations": 14,
    "drafts_ready": 8,
    "drafts_blocked": 2,
    "deadlines_identified": 3,
    "errors": 0
  },
  "completed_at": "ISO_8601_TIMESTAMP"
}
```

Validate all counts against committed records where possible.

Only mark a synchronization completed after the required ingestion and reconciliation operations have succeeded.

The endpoint must:

- Finalize the synchronization run.
- Record the completion time.
- Store verified processing results.
- Update synchronization health.
- Release the mailbox execution lock safely.
- Trigger or enable dashboard refresh.
- Create an in-app notification.
- Update the last successful synchronization timestamp only when appropriate.

Do not send an email notification.

Create equivalent failure handling for interrupted or unsuccessful executions.

Where necessary, configure an n8n Error Trigger workflow to report terminal failures.

If n8n becomes unavailable or never reports completion, use heartbeat monitoring and stale-run recovery.

Do not allow a crashed execution to leave the application permanently locked in a synchronizing state.

## 17. Implement automatic dashboard refresh

Once synchronized information reaches the database, update the existing Efficiency dashboard automatically.

Use the application's existing state management and data fetching architecture.

If using Supabase, use appropriately secured Realtime subscriptions or authenticated status polling.

Refresh:

- Needs Attention.
- Critical and High Priority.
- Drafts Ready.
- Due Today.
- Outstanding Action Center.
- All Emails.
- Drafts page.
- Needs Review.
- Deadline Center.
- Contacts.
- Productivity Trends.
- Synchronization Monitor.
- Notification Center.

Do not require me to manually reload the browser.

All dashboard values must come from real synchronized records.

Analytics must be calculated from persisted historical events. Do not fabricate historical data when insufficient history exists.

On synchronization failure, preserve the last successfully available dashboard information and display an appropriate error state.

## 18. Implement the synchronization progress interface

When the Sync Inbox button is clicked, display a polished progress drawer or modal consistent with the existing application design.

Include:

- Current synchronization status.
- Current processing stage.
- Number of discovered messages.
- Number of processed messages.
- Number of synchronized records.
- Number of verified drafts.
- Number of errors.
- Actual elapsed time.
- Last reported activity.
- Final execution summary.

The user must be able to close the progress interface without canceling the backend workflow.

Synchronization must continue if the user navigates to another page or refreshes the browser.

When returning to the dashboard, the active synchronization must still be discoverable.

Upon completion:

- Animate the KPI updates.
- Refresh the action queue.
- Display an in-app success notification.
- Show the actual execution results.

If synchronization fails:

- Display a clear error message.
- Preserve existing dashboard information.
- Provide a safe retry action.
- Do not expose sensitive server logs or secrets.

## 19. Add Integration Settings

Extend Settings → Integration.

Display:

- Connection status.
- Configured email assistant.
- Last successful synchronization.
- Current run status.
- Last failed synchronization.
- Synchronization history.
- Number of synchronized messages.
- Manual Sync Inbox control.
- Test Connection control.
- Integration configuration status.

The Test Connection control must use a dedicated health check that does not trigger inbox processing or create drafts.

Do not display the actual integration secrets.

If a connection is not configured, display clear setup instructions instead of a fabricated connected state.

Allow appropriately authorized administrators to configure or rotate integration credentials securely.

## 20. Environment variables

Use the existing environment configuration architecture.

Proposed server-side variables:

```env
N8N_WEBHOOK_URL=
N8N_TRIGGER_SECRET=
EFFICIENCY_INGESTION_SECRET=
EFFICIENCY_APP_URL=
```

Use equivalent secret-manager or deployment-provider configuration where appropriate.

If Supabase is already part of the application, reuse its existing authentication, database and server-side secret infrastructure.

Never prefix server-side secrets with VITE_ or another public frontend variable prefix.

Never commit real secrets to the repository.

Update .env.example with placeholders only.

In n8n, use securely stored credentials for authenticated HTTP Request nodes.

Do not store actual secrets in workflow Code nodes or exported workflow JSON.

## 21. Security requirements

Implement and test:

- Server-side authentication.
- Mailbox ownership enforcement.
- Separate integration credentials.
- HTTPS communication.
- Credential rotation.
- Rate limiting.
- Replay protection and idempotency.
- Payload validation.
- Duplicate prevention.
- Concurrent synchronization prevention.
- Row Level Security where applicable.
- Safe error handling.
- Restricted cross-origin requests.
- CSRF protection where applicable.
- Redacted application and execution logs.
- Safe rendering of untrusted email content.
- Protection against malicious email content influencing privileged operations.

Treat email bodies, sender names, AI outputs and draft previews as untrusted data.

Render email content safely as text or explicitly sanitized content.

Email text must never be able to execute scripts or change integration settings.

The synchronization credential must not grant unrestricted access to the application's database.

No integration endpoint should allow an unauthenticated stranger to trigger the workflow or retrieve email information.

## 22. Update the existing n8n workflow

If the latest n8n JSON is available, prepare a new importable workflow version specifically for Efficiency.

Do not overwrite the existing original export.

Proposed name:

AI Email Sorter V4.0 — Efficiency Integration

Retain the existing working classification, labeling and draft safety nodes.

Add or adapt nodes for:

1. Efficiency Webhook Trigger.
2. Validate Efficiency Request.
3. Claim Synchronization Run.
4. Respond to Efficiency.
5. Capture Execution Mode.
6. Report Synchronization Started.
7. Existing inbox processing.
8. Prepare Efficiency Email Records.
9. Synchronize Email Records.
10. Validate Ingestion Response.
11. Existing outstanding-conversation extraction.
12. Prepare Efficiency Action Records.
13. Reconcile Efficiency Action Queue.
14. Report Synchronization Progress.
15. Complete Efficiency Synchronization.
16. Synchronization Failure Handler.

These names are proposed. Adapt them to the real workflow.

Replace or remove the old HTML dashboard email-delivery section, including nodes responsible for:

- Preparing the HTML dashboard email.
- Sending the dashboard to myself.
- Labeling the sent dashboard message.
- Reporting email delivery results.

Do not remove existing Gmail draft-creation nodes.

Inspect all Code node references and expressions after making changes.

Preserve the existing valid connections and node names wherever possible to avoid breaking expressions.

Ensure the app_sync mode reaches the appropriate synchronization path even when zero new emails need classification.

Do not activate the new workflow or deactivate the existing production workflow without my approval.

## 23. Testing requirements

Test the following scenarios:

1. Authorized user clicks Sync Inbox.
2. Unauthorized visitor attempts to trigger synchronization.
3. Invalid n8n trigger secret.
4. Invalid Efficiency ingestion secret.
5. n8n webhook unavailable.
6. Successful asynchronous acknowledgment.
7. Full inbox synchronization.
8. Read and unread messages included.
9. Previously processed messages included.
10. Inbox containing more than 50 messages.
11. Zero newly received emails.
12. Existing Gmail draft verification.
13. Blocked drafts correctly displayed.
14. Duplicate synchronization payload received.
15. Concurrent synchronization requests.
16. Older synchronization attempting to overwrite newer data.
17. Incomplete synchronization.
18. Workflow interrupted midway.
19. User refreshes the browser during synchronization.
20. User navigates away during synchronization.
21. Dashboard automatically updates.
22. Personal task statuses remain intact.
23. Personal notes and deadlines remain intact.
24. Malicious email content rendered safely.
25. No email-sending operations are present in the new integration.

Provide automated tests wherever practical.

Use test records and a non-production environment before triggering my live inbox.

## 24. Required deliverables

Provide:

- Updated application source code.
- Working Sync Inbox button.
- Authenticated synchronization initiation endpoint.
- Secure n8n ingestion endpoints.
- Synchronization progress and completion endpoints.
- Database migrations, if needed.
- Automatic dashboard refresh.
- Synchronization history and monitoring.
- Updated Integration Settings.
- Environment variable configuration instructions.
- Documented API contract.
- Example HTTP requests and responses.
- Security and integration tests.
- Exact n8n configuration instructions.
- A complete importable updated workflow JSON, if the original source is available.

Create a dedicated documentation file:

docs/EFFICIENCY_N8N_INTEGRATION.md

This documentation must explain the entire connection process step by step for a non-developer.

## 25. Final handoff requirements

When implementation is finished, provide a clearly itemized integration handoff containing:

A. Application trigger endpoint.

B. Exact n8n webhook path and required authentication.

C. Exact Efficiency ingestion API URLs.

D. Required HTTP methods.

E. Required HTTP headers.

F. Exact JSON payload schemas.

G. Database mappings.

H. Environment variable names.

I. Required n8n node configurations.

J. Expected success and failure responses.

K. Synchronization progress event definitions.

L. Workflow modifications still required.

M. Manual setup steps I must complete.

N. Testing results, with untested areas explicitly identified.

Do not print real credentials in the handoff.

If any external dependency is missing, explain exactly what is needed rather than fabricating a working connection.

## 26. Definition of done

The integration is complete when:

I can securely log in to REVA EFFICIENCY, click Sync Inbox, trigger my existing n8n Email Assistant, receive verified processing progress, and see my actual email information appear automatically in the application dashboard.

The dashboard correctly displays:

- Who sent the email.
- What they requested.
- Their stated deadline.
- Their priority.
- Their classifications.
- Whether a verified draft is waiting.
- Whether manual review is required.
- My personal task status.

No duplicate records are created.

Previously processed emails are included.

Incomplete executions do not corrupt existing dashboard data.

The application remains secure.

No emails are sent by the application or by the dashboard-delivery path of the integrated workflow.

Begin by inspecting the existing application and identifying what has already been implemented.

Then implement the missing integration components.

Do not rebuild the application or replace its approved design.$9b3e846a-e8b5-42a8-832b-79317b3e7cc8