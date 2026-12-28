# Lead Generation Center V1 UAT

Status: **MANUAL UAT PENDING**  
Automated engine tests passed. Signed-in browser UAT was not completed in this pass because the agent browser showed Sign in.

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

## Evidence still required

- Signed-in screenshots of Lead Generation Center and Lead Management
- Persistence after refresh in a signed-in session
- Notification receipt on the designated VA and CSM accounts
