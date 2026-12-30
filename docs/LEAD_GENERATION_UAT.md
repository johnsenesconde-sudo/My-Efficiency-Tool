# Lead Generation Center UAT

Status: **MANUAL UAT PENDING**  
V1, V2, and V4 automated tests passed. Signed-in browser UAT was not completed because the agent browser showed Sign in.

Use existing accounts. Do not paste passwords into chat or docs.

## Demo dataset

Fixture: `src/reva-os/lead-generation-fixtures.ts`  
PurchRock synthetic records: 31  
Northline isolation record: `SYN-NL-001`  
Demo campaign: `CMP-PR-DEMO`

Expected PurchRock demo outcomes are defined on each fixture row as `expectedMatch` and `expectedStatus`. Automated tests assert those outcomes.

## Manual checklist

1. Sign in as CSM Test Account and open Real Estate OS → Lead Generation Center.
2. Confirm source cards show Mock, Not Configured, or Unavailable. None should say Connected.
3. Run the PurchRock demo campaign. Confirm KPI counts come from stored records and the page labels synthetic metrics.
4. Open `SYN-P-001` and confirm the score explanation lists each factor, weight, and source value.
5. Confirm `SYN-P-014` is a separate opportunity and is flagged as a duplicate candidate of `SYN-P-001`.
6. Confirm `SYN-P-011` stays Pending verification because estimated value is missing.
7. Confirm `SYN-P-017` is Restricted and cannot be approved or transferred.
8. Approve `SYN-P-001`, transfer it, and assign Jordan Hale. Repeat the transfer and confirm no second lead is created.
9. Open Lead Management, find the transferred lead, edit it, refresh, and confirm the record remains.
10. Sign in as VA Test Account. Confirm only assigned generation records appear and approval buttons are absent.
11. Sign in as Client Test Account. Confirm Lead Generation Center opens and AI Automation Center stays hidden.
12. Switch to Northline as CSM and confirm PurchRock opportunities are absent.
13. Confirm Lead List Enrichment Mock still runs and approved handoff still adds Lead Management records.
14. Confirm no email, call, SMS, paid API, or n8n workflow was triggered.
15. Confirm source cards show provider, authorization, connection, last import, provenance, restrictions, and duplicate policy. None should say Connected.
16. Upload `tests/fixtures/REVA_Lead_Generation_V2_Sample.csv`, preview it, and confirm missing value `IMP-002` needs review, `IMP-003` stays a duplicate candidate, and unknown or denied permission is not outreach approval.
17. Confirm an imported approved record can transfer once into Lead Management.
18. Save a daily local schedule and evaluate it twice. Confirm the second evaluation does not create duplicate opportunities and the page says this is not a production scheduler.
19. Run the mock property adapter and confirm external calls remain 0.
20. Switch to Northline as CSM and confirm PurchRock imports and schedules are absent.

## Evidence still required

- Signed-in screenshots of Lead Generation Center and Lead Management
- Persistence after refresh in a signed-in session
- Notification receipt on the designated VA and CSM accounts
- Signed-in confirmation of dataset preview, suggested column mapping, and import. The current UI uses suggested aliases and does not yet expose a full column-mapping editor.

## Lead Generation V4 checklist

Use existing accounts. Do not paste passwords. Do not enable Firecrawl, RentCast, live n8n, or paid calls.

1. Sign in as CSM Test Account and open Real Estate OS → Lead Generation Center.
2. Confirm the Nationwide property search panel is visible and labeled as a local demonstration.
3. Confirm Firecrawl, RentCast, county, and future sources show disabled or not configured. Only the synthetic demonstration source should be enabled.
4. Run Demo for Pennsylvania / Philadelphia. Confirm fictional rows are labeled Demo, source information is retained, and unsupported filters are listed if used.
5. Enter ZIP `1910` and confirm the search is rejected. Enter ZIP `99999` and confirm the ZIP is not guessed.
6. Approve a demo row. Confirm it stays in staging and Add to Lead Management is blocked.
7. Download CSV. Confirm headers include `isDemo`, values match the staged rows, and no Lead Management record is created.
8. Sign in as VA Test Account. Confirm generation cannot be started if that role is denied, and PurchRock remains the only workspace.
9. Sign in as Client Test Account. Confirm Lead Generation Center opens for PurchRock and Northline records stay hidden.
10. Confirm no email, call, SMS, paid API, or n8n workflow was triggered.

## V4 results recorded on 30 December 2026

| Scenario | Result | Evidence |
| --- | --- | --- |
| Unauthenticated `/api/lead-generation/` GET and POST | PASS | Live probes returned HTTP 401. Isolated handler test also returned 401. |
| 50-state validation, ZIP lookup, invalid ZIP rejection | PASS | `tests/lead-generation-v4.test.ts` |
| Disabled Firecrawl / RentCast / paid sources | PASS | Registry tests and generate/demo source gate |
| Demo rows blocked from Lead Management | PASS | `canHandoff` tests and handoff route always returns the block reason |
| CSV escaping, `isDemo` column, empty export | PASS | CSV unit tests |
| Corrupt isolated generation store left unchanged | PASS | Isolated store test |
| Signed-in V4 search, staging, review, CSV, role menus | BLOCKED | Agent browser showed Sign in. No credentials were invented. |
| Live n8n / Firecrawl / RentCast | NOT TESTED | Left disabled by design. Webhook was not imported or activated. |
