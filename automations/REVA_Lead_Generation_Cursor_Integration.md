# REVA Lead Generation Center — Cursor integration
Workflow V3 | API contract schema 1.0

## Goal
Extend the current My Efficiency Tool / Real Estate OS Lead Generation Center, not a replacement application. Import the accompanying JSON into n8n. The React/Vite client does **not** execute the workflow JSON; its authenticated backend calls the n8n webhook. Keep existing Supabase Auth, roles, tenant policies, Lead Management records, campaign and review workflow.

## 1. n8n setup
1. Create a new workflow and import `REVA_Lead_Generation_Center_V3.json`. Do not overwrite other workflows. Leave it unpublished initially.
2. Open **POST - Property Discovery**. Create/select a Header Auth credential: Name `X-REVA-KEY`, Value a long random secret. Store only on trusted backend/n8n, not in frontend code.
3. Open **Firecrawl - Discover Official Sources**. Select a Header Auth credential: Name `Authorization`, Value `Bearer <your Firecrawl API key>`. Firecrawl may consume account credits. No paid requests are made during health/demo.
4. Manual testing: execute **Manual Test - Execute Workflow** with **Manual Search Settings** unchanged. If n8n requires credential configuration before any run, finish steps 2–3 first or use the standalone no-credential V2 demo. Open **Download CSV - Manual Results** > Binary to download the CSV. Expected 5 rows reviewed, 3 exported, 1 duplicate, 1 incomplete.
5. Test the webhook from the app backend using the test URL while n8n listens. Test health and demo. Test discovery only with permission to consume Firecrawl credits.
6. Verify the production data source's reuse terms and approve the source in administrative configuration before enabling live mode. In **Validate Request and Build Query**, set `LIVE_SOURCE_ENABLED = true` only after approval. Only Philadelphia OPA is supported as a live source in this version. Search results are unverified candidates, not permission to crawl. No automatic owner/contact enrichment.
7. Once tests pass, publish the workflow in n8n with Header Auth still enabled. Confirm actual URLs in the webhook node. No scheduled runs are configured.

## 2. Server-only configuration
```dotenv
N8N_LEAD_GENERATION_URL=https://n8n-rm.revaglobal.ai/webhook/reva-lead-generation/v3
N8N_LEAD_GENERATION_KEY=<same random webhook secret>
```
For test mode use `https://n8n-rm.revaglobal.ai/webhook-test/reva-lead-generation/v3` and start Listen for test event in n8n before every test. Do not put either secret in a VITE_ variable, browser JS, Git, or Supabase public tables. Use existing server environment / Supabase Edge Function secrets. The n8n webhook is backend-to-backend, not a substitute for end-user auth.

## 3. Request contract (POST, Content-Type application/json, X-REVA-KEY)
Health (no external source calls; does not verify provider credentials):
```json
{"request_id":"health-001","processing_authorized":true,"mode":"health"}
```

Demo (no external calls; use authorized workspace and campaign identifiers):
```json
{
  "request_id":"unique-demo-run-001",
  "workspace_id":"existing-workspace-id",
  "campaign_id":"existing-campaign-id",
  "processing_authorized":true,
  "mode":"demo",
  "state":"PA",
  "county":"Philadelphia",
  "limit":10,
  "offset":0,
  "filters":{}
}
```
Replace IDs with real existing IDs verified by server. They must contain only letters, numbers, hyphens, underscores (1–100 chars). Backend derives approval flags; never trust flags, workspace role, user identity or source approval sent by browser. Browser request does not contain `X-REVA-KEY`. Use unique `request_id` for new runs and reserve it in durable storage before making paid calls.

For source discovery use `mode:"discover_sources"`, target state/county, and limit up to 10 returned sources. For live use `mode:"live"`, `state:"PA"`, `county:"Philadelphia"`, `source_id:"philadelphia_opa"`, `source_reuse_authorized:true` (derived from approved server-side policy only), and up to 100 results. `offset` is 0–100000; use returned `next_offset` if non-null. For repeat pages, deduplicate by source_record_key. Offsets are not durable cursors; source updates can affect pagination. Live connector starts disabled. No arbitrary source URL, SQL, or personal contact lookup permitted.

Supported filters: optional `zip` (five digit string), `min_market_value` / `max_market_value` (nonnegative whole USD amounts, max 1 billion). They apply to demo and live property records, not discovery candidate URLs. Other criteria, e.g. property type, must not be presented as server-side filters until implemented. Apply an explicit post-filter in app or mark unsupported. Demo uses fictional addresses, fictitious organizations and ZIP 00000.

## 4. Response contract
For HTTP 200, inspect `ok` and `status`. Common fields: `schema_version`, `workflow_version`, `request_id`, `workspace_id`, `campaign_id`, `mode` (except rejected input), `status`, `automatic_outreach:false`. Match the echoed IDs to the original authorized execution record before storing any results. Never use response IDs to choose permissions.

- Health: `status:healthy`, capabilities and admin live gate; provider_credentials_verified:false. This checks webhook connectivity only.
- Demo: `status:demo_complete`, counts, fictional leads, is_demo:true, output_file.
- Discovery: `status:source_review_required`, source_candidates (title, URL, approval_status), no lead rows or file. Display safe link text; do not automatically fetch returned URLs or treat as approved.
- Live: `status:review_required`, real business-entity property records from configured source, counts, next_offset, requires_human_approval:true, automatic_import:false, output_file.
- HTTP 400 or 403: request rejected; report.error describes reason. Wrong/missing webhook key is rejected by n8n itself and can have a non-contract response.
- HTTP 502: provider failure or unexpected response. Treat as failed. Do not show raw provider secrets/errors. Network timeouts/other HTTP errors are failures even if no JSON. Use a request timeout compatible with deployment (workflow HTTP nodes timeout at 45 seconds; a proxy may impose a shorter limit).

Lead fields: source_record_key, parcel_id, property_address, zip, recorded_owner, property_type, market_value (string), last_recorded_sale_date, county, state, source, source_url, retrieved_at, review_status, approval_required, contact_permission, outreach_allowed. Public assessment records are not title verification. No private phone, email, mailing address or automatic outreach. Counts include source_rows, exported, duplicates, incomplete, excluded_non_entity, excluded_by_filters, over_limit.

`output_file`: { filename, content_type, encoding:"base64", data }. Validate response schema and max size; decode base64 to bytes in trusted backend (or authenticated client receiving its own authorized result), then use Blob/download or private Supabase Storage. Do not log or store duplicate base64 payloads unnecessarily. Use a sanitized filename. CSV formula-like fields are escaped. Use private Storage paths scoped to workspace with signed access, not public buckets. Demo output may be downloaded but must never be inserted as real leads.

## 5. Cursor implementation prompt (paste into Agent)
Act as a senior full-stack developer and Supabase security engineer. Work in the currently opened local Git project and my feature branch, not directly on main. First inspect the existing Lead Generation Center, Lead Management, Supabase schema and RLS, workspace authorization, campaign models, existing n8n backend integrations, and project instructions. Coordinate with my colleague's existing UI work; reuse current components and do not replace or reset the application. Report mismatches before implementation.

Implement the V3 workflow API contract in this document. Add a server-side integration (reuse existing backend or Edge Function), checking authenticated user/session, existing roles/workspace membership and campaign relationship on every request. Derive workspace and campaign from authorized records, validate mode/criteria, enforce source approval and admin-configured paid-source permissions, per-workspace rate limits, and idempotent request reservation with unique workspace/request key. Verify the response schema and request/workspace/campaign IDs; do not use them as authorization. Prevent duplicate in-flight requests and paid calls; do not blindly retry after an unknown timeout. Keep all secrets server-only. Do not use a service-role key in the browser.

Connect existing UI to Test Connection (health), Run Demo, Discover Sources, Generate Leads (live only after approved), execution status, counts, result preview, source links, CSV download, retry/error state, run history and review/approve actions. Keep demo data visually distinct and excluded from live Lead Management. Keep discovery candidates pending approval. Actual records must go through staging/review before explicit human-approved import; deduplicate on workspace/source_record_key. Do not infer motivation, contact permission or verified ownership. No email, SMS, calls, automatic outreach or paid API calls during development. Do not enable live mode automatically.

Use existing data models wherever possible. If migrations are needed, propose them, including tenant-isolated RLS, private storage and idempotency, before applying. Use real auth and existing role rules; deny access by default. Add tests for tenant spoofing, unauthorized campaign, missing/incorrect webhook response IDs, duplicate requests, rate limiting, source approval gate, demo isolation, failed/malformed responses, CSV access, and staging-only import. Use mocks for tests, then request approval for credentialed live tests. Run lint, build and existing tests; review diffs; do not deploy or push without approval. Provide a clear handoff of changes, instructions, and remaining blockers.

## 6. Acceptance checklist
- Valid login and permitted workspace only; unauthorized users cannot hit or indirectly invoke n8n.
- Health 200 and demo three rows; no external provider calls.
- Incorrect/missing webhook secret rejected.
- Repeated request does not cause another paid call (implemented in application backend, not n8n).
- Firecrawl returns candidates, not auto-approved sources.
- Live gate rejects requests until manually enabled and server approval exists.
- Approved first live request limited to 10 records; verify source values against the official data.
- CSV download works and is private to the workspace. Demo cannot be imported as real leads.
- No automatic outreach, no secret exposure, no production deployment without approval.

## 7. Verification status
Workflow JSON, node connection graph, local JavaScript validation, mock provider responses, filters, CSV creation and review flags were tested locally. No n8n import or live provider call was performed. The current Cursor repository and Supabase schema were not inspected in this chat; the integration is a proposed adapter contract, not a claim of a completed app connection. The existing V2 workflow remains untouched.
