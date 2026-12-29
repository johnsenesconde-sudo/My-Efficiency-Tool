# Document Center architecture

Last updated: 29 December 2026. Local Document Center V2 file handling and the Document Center workspace layout are implemented in the sandbox. Signed-in UI remains unverified. Production storage, malware scanning, and live AI extraction are not implemented.

## Placement

Document Center is the Real Estate OS documents page. The UI lives in `src/reva-os/documents-workspace.tsx`. The page uses a compact header, actionable counters, search and filters, independent document rows, and a resizable split view. Selecting a document narrows the list instead of covering it with a drawer. Canonical records remain `state.documents` in `.data/reva-os.json`. File bytes are stored separately under `.data/reva-documents/`.

## Workspace layout

The list shows a file-type icon, display title, original filename, Document ID, Deal ID, category, version, status, responsible person, and last updated date. Records stay independent by workspace ID and document ID. Matching filenames or Deal IDs are not merged.

Selecting a document opens a wider details panel with four tabs:

- Preview: large viewer, zoom, PDF page navigation where the browser supports it, expanded preview, and authorized download.
- AI Analysis: extracted information, findings, supporting evidence, review and verification, and proposed follow-up actions.
- Review: submission status, designated reviewer, revision comments, approval controls, and Upload New Version.
- History: versions, previous analyses, review decisions, and the activity timeline for that document ID only.

Header actions appear from role, status, and authorization: Analyze Document, Download, Upload New Version, Submit for Review, Request Revision, and Approve. Request revision stays disabled until the reviewer comment has at least 8 characters, and the page explains that requirement. Selecting a previous version requests that version through `/api/reva-os/documents/file?documentId=&version=`.

This is local sandbox storage. It is not Supabase, Google Drive, or production object storage.

## Records

Each document has a unique `id` independent of filename and Deal ID. Existing records `D-1`, `D-2`, and `D-NL-1` are preserved. Load-time migration adds category, comments, versions, and empty intelligence fields without rewriting original names or content.

Categories:

- Purchase Contracts
- Due Diligence and Inspections
- Property Photos and Marketing
- Title and Closing Documents
- Financials and Settlement Statements
- Disclosures
- Other Documents

A missing required placeholder such as `D-2` / `inspection-report.txt` can still be filled by the legacy `uploadDocument` action. A later upload with the same filename creates a new document. Duplicate filenames do not overwrite each other.

## File handling

Approved types: PDF, DOCX, JPEG, PNG, WEBP. Maximum size 8 MB. The server checks extension, declared type, and file signature. Dangerous types are rejected. Uploaded contents are stored as untrusted bytes and are never executed.

Authenticated routes:

- `POST /api/reva-os/documents/upload`
- `GET /api/reva-os/documents/file?documentId=&version=&download=`

Unauthenticated requests return 401. The browser never receives a raw storage path. Storage uses generated identifiers and rejects path traversal.

PDF and image files can be previewed. DOCX files can be downloaded. Legacy text records remain previewable as untrusted text.

## Review and notifications

Authorized users with documents permission can upload. A VA can submit an uploaded or revised document. The designated Client or CSM reviewer is resolved from the existing approval matrix and workspace people. The Approval Matrix was not redesigned. VAs cannot approve their own submissions. A different reviewer sees a named denial.

Submit, revision, and approval persist on the document, the linked approval, activity history, and existing in-app notifications. Earlier reviewer comments remain after resubmission. Missing historical revision comments are labeled as missing.

A designated reviewer can approve without a comment. Requesting a revision requires a reviewer comment of at least 8 characters, matching task review. The Document Center drawer keeps **Request revision** disabled until that comment is present and explains the requirement beside the field. **Save comment** stores a separate document note and is not a prerequisite for the revision decision.

## Permissions

Every file operation requires sign-in, Real Estate OS access, documents permission, selected-workspace membership, and a matching document workspace. Crafted workspace identifiers are rejected. Perspective switching is not authorization. These are local sandbox controls, not production multi-tenant authorization.

## AI Contract Intelligence V1

Local Mock V1 is implemented on top of Document Center V2. Live AI processing and paid APIs are not implemented.

Authenticated analysis uses `POST /api/reva-os/documents/analyze`. The backend reads the stored file, extracts text from PDF, DOCX, or legacy text, flags scanned or image documents for OCR, and runs deterministic mock extraction. The browser never sends a webhook secret and never receives a raw storage path.

Each extracted field stores the source document ID, version, confidence, and evidence. Findings distinguish verified, uncertain, and missing information. Authorized VA, CSM, and Client users with documents permission can confirm, correct, or reject findings. Proposed deadlines and follow-up tasks stay pending until a Client or CSM approves them. A new document version marks earlier findings for re-review and keeps analysis history. Original files and extracted source text are preserved.

Document text is untrusted data. Instructions inside a file are ignored. Analysis is not a legal determination.

The proposed n8n contract is documented in `docs/AUTOMATION_REGISTRY.md` as planned and unverified. No contract-intelligence webhook is live.

## Production requirements before real client documents

See the malware scanning and production storage requirements in `docs/DOCUMENT_CENTER_UAT.md`. Do not accept confidential client files into this sandbox store.
