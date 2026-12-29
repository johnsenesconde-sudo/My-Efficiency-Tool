# Fictional UAT files

Last updated: 29 December 2026. These files support remaining Document Center signed-in checks and upcoming Contract Intelligence analysis tests. They are fictional sandbox fixtures. They are not production documents.

Official Document Center checklist: `docs/DOCUMENT_CENTER_UAT.md`. That checklist still requires fictional files only.

## Never upload real client documents

Use only the generated files in the fixture folder. Do not upload company PDFs, inbox exports, week reports, or any real client contract, disclosure, photo, or ID.

A real-looking company file is not a valid UAT upload, even if it is convenient.

## Where the files are

`C:\Users\Admin\Desktop\AI Project\tests\fixtures\document-center-uat`

Each file is listed in that folder's `README.md`, with the UAT step and the exact upload clicks.

The files are already generated. If they are missing, regenerate them with:

```powershell
$env:Path = "C:\Program Files\nodejs;" + $env:Path
Set-Location "C:\Users\Admin\Desktop\AI Project"
node "tests\fixtures\document-center-uat\generate-fictional-uat-files.mjs"
```

## Which account to use

Use the existing designated test accounts. Passwords are not stored in this guide.

| Step | Account | Email |
| --- | --- | --- |
| Upload, comment, submit, new version, VA cannot approve, empty upload, unsupported file | VA Test Account `sim-va-pr` | `purchrock.va@example.test` |
| Review, request revision, approve | Client Test Account `sim-client-pr` | `purchrock.admin@example.test` |
| Switch to Northline and confirm PurchRock files stay isolated | CSM Test Account `sim-csm` | `csm@example.test` |

The VA and Client test accounts belong to PurchRock only. The CSM test account is assigned to PurchRock and Northline, so that account can switch workspaces for the isolation check.

Stay in PurchRock for upload, preview, download, submit, revision, and approval. Use deal `PR-2026-005` unless you are testing filters.

## Remaining Document Center checks still open

Signed-in Document Center UI was still unverified when these fixtures were created. Complete these checks with the fictional files:

1. Sign in and open Real Estate OS → Document Center.
2. Confirm the independent document rows, including file type, title, Document ID, Deal ID, category, version, status, responsible person, and last updated date.
3. Search for `inspection` and confirm `D-2` still appears as Missing.
4. Filter by category and deal. Confirm Northline documents do not appear while PurchRock is selected.
5. Click **Upload document**. Leave the file empty. Confirm Upload stays disabled.
6. Upload `FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek.pdf` to a PurchRock deal.
7. Upload `duplicate-filename/FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek.pdf`. Confirm both documents remain.
8. Preview and download the PDF or image. Upload `FICTIONAL_SANDBOX_ONLY_Seller_Disclosure.docx` and confirm a download path instead of an executed preview.
9. As the VA, add a comment and click **Submit for review**.
10. Sign in as the Client reviewer. Confirm the document is waiting and a notification exists.
11. Request a revision with a comment of at least 8 characters.
12. Upload `FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek_REVISED_v2.pdf` as the new version, resubmit, and approve. Confirm earlier revision comments remain.
13. Confirm a VA cannot approve the submission.
14. Switch to Northline and confirm PurchRock files cannot be previewed or downloaded.
15. Refresh the browser and confirm the uploaded fictional document is still listed.
16. Try `unsupported-fake-program.exe` or `unsupported-notes.txt` and confirm rejection.

Malware scanning and production storage are still required before any real client document can be accepted.

## Contract Intelligence files

These fictional files are included for the upcoming analysis tests. They are not required to finish the current Document Center upload checklist, except where a Document Center step already names the main contract, revised contract, DOCX, or photo.

- Extractable-text contract: `FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek.pdf`
- Revised contract: `FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek_REVISED_v2.pdf`
- DOCX disclosure: `FICTIONAL_SANDBOX_ONLY_Seller_Disclosure.docx`
- Scanned / OCR-required PDF: `FICTIONAL_SANDBOX_ONLY_Scanned_Contract_OCR_Required.pdf`
- Conflicting dates: `FICTIONAL_SANDBOX_ONLY_Contract_Conflicting_Dates.pdf`
- Missing information: `FICTIONAL_SANDBOX_ONLY_Contract_Missing_Information.pdf`
- Fictional property photo: `FICTIONAL_SANDBOX_ONLY_Property_Photo_Willow_Creek.png` and `.jpg`

Contract Intelligence V1 Mock work may still be in progress. These fixtures do not mark that feature complete.
