# Document Center V2 signed-in UAT checklist

Use existing accounts. Do not paste passwords into chat or docs. Use fictional files only. Do not upload confidential client documents.

Signed-in Document Center UI was not verified in the agent browser on 29 December 2026 because the available session showed Sign in. A later same-day pass explained the Request revision 8-character requirement in the drawer. Signed-in review UI was still unverified because the agent browser showed Sign in. A later same-day layout pass replaced the narrow details drawer with a split view and four tabs. Document Center UAT remains open. A later same-day read found the live sandbox store rewritten to seed documents only; `D-6kdt66` was no longer in `.data/reva-os.json`. The store was not restored. Re-run this checklist with the fictional files in `tests/fixtures/document-center-uat`. Do not upload real client documents. Contract Intelligence V1 checklist: `docs/CONTRACT_INTELLIGENCE_UAT.md`.

## Beginner checklist

1. Sign in and open Real Estate OS → Document Center.
2. Confirm the page shows independent rows with a file-type icon, display title, original filename, Document ID, Deal ID, Category, Version, Status, Responsible person, and Last updated date.
3. Search for `inspection` and confirm `D-2` still appears as Missing.
4. Filter by category, deal, and status. Confirm Northline documents do not appear while PurchRock is selected.
5. Click **Upload document**. Leave the file empty and confirm Upload stays disabled and the missing-file message is beside the field.
6. Upload a fictional PDF to a PurchRock deal. Confirm a new document ID appears and the original `D-1` record is unchanged.
7. Upload a second fictional file with the same filename. Confirm both documents remain and neither overwrites the other.
8. Select a document. Confirm the list narrows and the details panel shows Preview, AI Analysis, Review, and History. Preview a PDF or image. Use zoom, expand preview, and download. Confirm a DOCX shows a download path instead of an executed preview.
9. As the VA who uploaded the file, add a comment and click **Submit for review**.
10. Sign in as the designated Client reviewer. Confirm the document is waiting for review and a notification exists.
11. Request a revision with a comment of at least 8 characters. Confirm **Request revision** stays disabled until that comment is typed, and that the page explains the 8-character requirement. Confirm the VA can see that comment. **Save comment** is a separate optional note and is not required before requesting a revision.
12. Upload a new version, resubmit, and approve. Confirm earlier revision comments remain in History. Open a previous version and confirm the previous file opens, not the current file.
13. Confirm a VA cannot approve the submission, and a non-designated reviewer sees the named denial.
14. Switch to Northline and confirm PurchRock files cannot be previewed or downloaded.
15. Refresh the browser and confirm the uploaded fictional document is still listed.
16. Try an unsupported `.exe` or `.txt` deal-document upload and confirm it is rejected.

## Malware scanning requirements

These are required before accepting real client documents. They are not implemented.

- Scan every uploaded file with an approved malware engine before the file becomes available for preview or download.
- Quarantine infected or unscannable files and keep them unavailable to workspace users.
- Record scan status, engine version, and timestamp on the document record.
- Reject files that fail scanning. Do not fall back to unscanned delivery.
- Keep scanning credentials on the server. Do not put them in frontend code or docs.

## Production storage requirements

These are required before accepting real client documents. Local `.data/reva-documents/` storage is sandbox-only.

- Store files in private production object storage with authenticated, workspace-scoped access.
- Use generated object keys. Never use the original filename as the storage path.
- Encrypt files at rest and in transit.
- Keep raw storage paths and secrets off the browser.
- Enforce retention, legal hold, and deletion through an approved admin process.
- Separate sandbox fictional files from production client files.
- Log preview and download access without writing file contents or secrets to logs.
- Complete malware scanning, access review, and signed-in UAT before accepting confidential client documents.
