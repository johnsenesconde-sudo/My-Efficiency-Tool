# Contract Intelligence V1 signed-in UAT checklist

Use existing accounts. Do not paste passwords into chat or docs. Use fictional files only. Do not upload confidential client documents.

Signed-in Contract Intelligence UI was not verified in the agent browser on 29 December 2026 because the available session showed Sign in. A later same-day Document Center layout pass moved analysis into the AI Analysis and History tabs. Signed-in verification is still outstanding.

Document Center UAT remains open. See `docs/DOCUMENT_CENTER_UAT.md`. The live sandbox store currently has seed documents only. Re-run analysis checks with fictional files from `tests/fixtures/document-center-uat`. Do not restore `.data/reva-os.json` unless the owner asks.

## Beginner checklist

1. Sign in and open Real Estate OS → Document Center.
2. Open a fictional uploaded document. Confirm the details panel shows Preview, AI Analysis, Review, and History.
3. Open AI Analysis. Confirm Extracted information, AI findings, Review and verification, and Proposed follow-up actions. Open History and confirm Analysis history for that document and version.
4. Click **Analyze Document**. Confirm the button shows Analyzing, then a notice that mock analysis finished and that this is not a legal determination.
5. Open Extracted information. Confirm buyer, seller, address, price, earnest money, dates, inspection period, contingencies, signatures, and disclosures are listed with document ID, version, and evidence. Missing values must say Missing.
6. Open AI findings. Confirm verified, uncertain, and missing findings are labeled. Confirm the legal disclaimer is present and that the system does not say the contract is legally valid.
7. If the file is a scan or image, confirm OCR required is shown.
8. As a VA, CSM, or Client with documents permission, confirm one finding. Correct another finding with a new value and a comment of at least 8 characters. Reject a third finding with a comment of at least 8 characters. Confirm Correct and Reject stay disabled until those fields are valid, with the error beside the field.
9. Open Proposed follow-up. Confirm no operational task exists yet.
10. As a VA, confirm Approve is unavailable or denied. As the Client or CSM, approve one proposal and confirm a task is created. Reject another proposal with a comment of at least 8 characters.
11. Upload a new version of the same document. Confirm earlier findings need re-review and that analysis history is still present.
12. Re-run Analyze Document on the new version. Confirm findings belong to the new version.
13. Switch to Northline and confirm a PurchRock document cannot be analyzed.
14. Refresh the browser and confirm findings, review decisions, and analysis history are still present.
15. Confirm original files can still be previewed or downloaded after analysis.

## What this checklist does not accept

- Live AI or paid APIs
- A live n8n webhook
- Legal validity of any contract
- Real client documents
- Production storage or malware scanning
