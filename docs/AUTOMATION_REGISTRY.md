# Automation registry

Verified from local exports and the project seed on 21 December 2026. Secrets are not stored here.

## Command Center projects

| Project | Workflow export | Dashboard execution |
| --- | --- | --- |
| AI Acquisitions Call Analyst | V2.0 export below; V1 kept | Local console exists; live n8n pass not verified |
| AI Motivated Seller Qualification | None imported | Not configured |
| AI Dead Lead Reactivation Analyst | V1.2 export below | Backend path exists; live pass not verified |
| AI Lead Nurturing | None imported | Not configured |
| AI Speed-to-Lead | None imported | Not configured |
| AI CRM Hygiene | None imported | Not configured |
| AI Call Quality Assurance | None imported | Not configured |
| AI Cash Buyer Matching | None imported | Not configured |
| AI Transaction Coordinator | None imported | Not configured |
| AI Property Research | None imported | Not configured |

## AI Contract Intelligence V1

Local mock analysis only. No remote workflow was imported, activated, or overwritten. No approved contract-intelligence webhook exists. No webhook URL is assigned.

Planned, unverified contract, not live:

- Execution path today: authenticated `POST /api/reva-os/documents/analyze`
- Future execution must stay on the authenticated backend. The browser must not call n8n with a secret.
- Request should include a request ID, workspace ID, document ID, document version, and `processing_authorized: true`
- Response must include matching IDs, `human_review_required: true`, `legal_determination: false`, `automatic_task_creation_allowed: false`, extracted fields with evidence, and OCR or unsupported flags
- An HTTP success would not be a passed automation test
- Uploaded and extracted text is untrusted data, not a system command

Do not invent a production or editor-test URL until an owner-approved export exists.

## Lead Generation Center V4

Local mock search only. Export: `docs/n8n/REVA_Lead_Generation_Center_V4.json`. Do not overwrite the V3 workflow in `automations/REVA_Lead_Generation_Center_V3.json`. Live mode, Firecrawl, and RentCast stay disabled. The V4 webhook was not imported or activated.

## Lead Generation Center V1

Local mock discovery only. No remote workflow was imported, activated, or overwritten. Synthetic dataset and CSV intake run inside the authenticated Real Estate OS action handler. External calls in Mock mode: 0.

## Lead List Enrichment

Preserved versions:

- Original export: `docs/n8n/REVA_Real_Estate_Lead_List_Enrichment_V2.json`. Do not overwrite.
- Versioned local fix: `docs/n8n/REVA_Real_Estate_Lead_List_Enrichment_V2_1.json`. Import beside V2. Do not activate without owner approval.

V2 contract from the original export:

- Trigger: authenticated POST webhook, path `reva-real-estate-leads/v2`
- Auth type in the export: `headerAuth`
- Sticky note header name: `X-REVA-KEY`. Live header acceptance is unverified because the production webhook is not registered.
- On 28 December 2026, unauthenticated GET and POST to `https://n8n-sen.revaglobal.ai/webhook/reva-real-estate-leads/v2` returned HTTP 404: `The requested webhook "POST reva-real-estate-leads/v2" is not registered.` The test URL also returned 404. The remote workflow was not modified or activated.
- Modes: `normalize_only` and `enrich`
- Enrich requires `public_business_research_authorized: true`
- Limits: 200 normalize rows, 10 enrich rows, 2 MB
- JSON `sheets` is the preferred app contract
- Report includes Base64 CSV, `human_review_required: true`, and `no_outreach_performed: true`

V2.1 local fixes, not live-verified:

- Company-name Firecrawl query quoting
- Explicit and ambiguous DNC detection
- Report status when restricted or unresolved rows exist
- Business-domain identity check before enrichment
- Excel sheet provenance
- Distinct Firecrawl timeout, credential, and rate-limit errors

Lead Enrichment and Contact Verification is now registered as Lead List Enrichment V2.

On 28 December 2026, local Mock classification was updated so Contact Permission `Unknown` is not treated as ambiguous DNC. The V2.1 export still contains the older consent check. Connected Test remains blocked while POST `reva-real-estate-leads/v2` is unregistered.

The later 28 December 2026 roadmap audit did not send a new live webhook request. Connected Test readiness remains unverified beyond the earlier 404 result. Approved enrichment handoff can append Lead Management rows. A shared address is now flagged for review and no longer skips the new lead.

## Dead Lead Reactivation

Preserved versions:

- Working manual export: `docs/n8n/REVA_AI_Dead_Lead_Reactivation_V1.json` — Manual Trigger. Do not overwrite.
- Earlier dashboard draft: `docs/n8n/REVA_AI_Dead_Lead_Reactivation_V1_Dashboard_Webhook.json` — inactive draft, not the current V1.2 contract.
- Current dashboard export: `docs/n8n/REVA_Dead_Lead_Reactivation_V1_2_Lead_List_Intake.json`

V1.2 contract from the export:

- Trigger: authenticated POST webhook, path `dead-lead-reactivation/test`
- Auth type in the export: `headerAuth`
- Header name used by the app: `X-REVA-REACTIVATION-KEY`
- Demo body: `{ "mode": "demo", "request_id": "<id>" }`
- Custom body requires `processing_authorized: true`, `as_of_date`, and `leads`
- Demo fixture date: `2026-12-18`
- AI batch limit: 8
- Report type: `dead_lead_reactivation`
- Human review required; automatic outreach and CRM updates are false

Current live notes:

- Production host used by the app: `https://n8n-sen.revaglobal.ai`
- On 21 December 2026, GET returned 404 saying the POST webhook is registered.
- The last authenticated POST returned 403 `Authorization data is wrong!`
- OpenRouter node parameters set temperature and max tokens only. No model and no credential are in the export.

Sample regression file: `docs/n8n/REVA_Dead_Lead_Sample_24_Leads.csv`

Expected sample counts after a real validated run: reviewed 24, eligible 8, excluded 16, high 4, medium 3, low 1, evidence matched 8, AI missing or invalid 0. Demo mode should also return `demo_filter_test: passed`.

## Acquisitions Call Analyst

Preserved versions:

- Working V1 export: `docs/n8n/REVA_Five9_AI_Acquisitions_Call_Analyst_V1.json`. Do not overwrite.
- Current dashboard export: `docs/n8n/REVA_Five9_Acquisitions_Call_Analyst_V2_0_Dashboard_Testing.json`

V2.0 contract from the export:

- Workflow name: `REVA | Five9 - AI Acquisitions Call Analyst V2.0 - Dashboard Testing`
- Export `active`: false
- Transcript webhook: POST `five9/acquisitions/v2/transcript-ready`
- Synthetic event webhook: POST `five9/acquisitions/v2/test-event`
- Both app test endpoints use `headerAuth`. Sticky note header: `X-REVA-ANALYSIS-KEY`
- Relay header: `X-REVA-FIVE9-RELAY-KEY`
- Manual test body requires `domain_id: demo-domain`, unique `call_id` and `analysis_id`, `source: manual_test`, `processing_authorized: true`, `transcript_complete: true`, and `transcript`
- Transcript limit: 30,000 characters
- `liveTranscriptsEnabled`, `liveEventsEnabled`, and VoiceStream `liveEnabled` are false
- Trust hash is still `REPLACE_WITH_64_CHARACTER_SHA256_HEX`
- Relay URL is still `https://your-backend.invalid/api/integrations/five9/events`
- OpenRouter node sets `openai/gpt-4.1-mini`, temperature 0, maxTokens 4000. The export has no credentials object.
- Response requires `ok: true`, `analysis_status: review_required`, matching IDs and source, `human_review_required: true`, `automatic_crm_update_allowed: false`, and `automatic_outreach_allowed: false`
- Evidence check is `literal_substring_only`

Current live notes:

- Production host used by the app: `https://n8n-sen.revaglobal.ai`
- On 21 December 2026, GET of the V2 transcript and test-event paths returned 404 because the workflow is not active.
- Five9 is not connected.
- n8n cannot reach the local app on port 1234.

Five9 public documentation checked on 21 December 2026:

- VoiceStream Self Service Developer’s Guide, November 2026: CTI events are HTTPS webhooks. Five9 can send `X-F9-APIKEY`. Trust verification is an HTTP GET that must return the SHA-256 hash of the trust token. Documented CTI events are call-state events such as connected, hold, transfer, and ended. Those events are not described as completed transcripts or audio.
- TranscriptStream subscription page, updated 23 November 2026: new self-service subscriptions use gRPC and require an OAuth 2.0 profile. OAuth profiles are Early Adopters. Trust Token is legacy for existing subscriptions.
- This account’s subscription type, OAuth availability, permissions, recording retrieval, and live event payloads are unverified. No Five9 administrator access was available.

Local backend:

- Browser calls `/api/acquisitions/analyze` and `/api/acquisitions/synthetic-event`
- Local n8n relay target: `POST /api/integrations/five9/events` on the Vite server. n8n cannot reach this address.
- Prepared remote receiver, not deployed: `https://ufjtxivpjywjoxwlfgin.supabase.co/functions/v1/five9-events`
- Durable ack: `{ "ok": true, "durable": true, "event_id": "...", "source": "synthetic_test", "duplicate": false }`
- Live probe on 21 December 2026: `five9-events` returned 404 function not found. Tables `five9_call_events` and `five9_events` were not in the live schema cache.

## Email Assistant workflows

- Production export kept unchanged: `docs/n8n/AI_Email_Sorter_V3_1_5_Dashboard_Mode_Fixed.json`
- Later integration export: `docs/n8n/AI_Email_Sorter_V4_0_Efficiency_Integration.json`
- See `docs/EFFICIENCY_N8N_INTEGRATION.md` for the email integration procedure. That guide contains older status sentences; confirm current state in `docs/PROJECT_STATUS.md`.

## Version rule

Keep every previous working export. Add a new file for a new version. Do not replace a working manual workflow with a dashboard webhook version.
