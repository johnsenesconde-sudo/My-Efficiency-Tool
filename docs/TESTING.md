# Testing

## Required commands

From `C:\Users\Admin\Desktop\AI Project`:

```powershell
$env:Path = "C:\Program Files\nodejs;" + $env:Path
npm test
npm run build
```

Current automated tests:

- `tests/integration.test.ts`
- `tests/dead-lead.test.ts`
- `tests/acquisitions.test.ts`
- `tests/reva-os.test.ts`

On 21 December 2026, after the Acquisitions V2 local work, `npm test` passed 26 tests and `npm run build` succeeded.

## Pass rules

- HTTP success alone is not a passed automation test.
- Validate request ID, report type, required fields, and expected counts where a regression fixture exists.
- `partial_review_required` is partial.
- A missing webhook, 403 credential rejection, timeout, or malformed body is a failed or not-configured run.
- Historical notes in the project seed are not dashboard runs.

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

## UI checks

- Confirm the app is served from this folder on port 1234.
- Sign-in is required for Command Center and Email Assistant.
- Dead Lead Run Lead Analysis must go through `/api/dead-lead/run`.
- Acquisitions Sample Conversation Test and Run Analysis must go through `/api/acquisitions/analyze`.
- If the signed-in session is unavailable, record the UI as unverified.

## Email Assistant checks

- Do not click Sync Inbox unless the user asks for a live scan.
- A non-terminal sync row must not leave the desk stuck without a truthful status.
- Do not deploy local write-back functions until the live schema is verified.
