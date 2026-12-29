import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { applyAction } from "../src/reva-os/engine.ts"
import { migrateOsState } from "../src/reva-os/migrate.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import {
  documentActivityHistory,
  documentAnalysisForVersion,
  documentDisplayTitle,
  documentFileAccess,
  documentFileRequestUrl,
  documentOriginalFileName,
  documentRevisionCommentHint,
  documentRevisionCommentReady,
  documentStatusTone,
  documentVersionRecord,
  filterWorkspaceDocuments,
  latestDocumentRevisionComment,
  migrateDocuments,
  uniqueWorkspaceDocuments,
} from "../src/reva-os/document-center.ts"
import {
  createStorageId,
  documentStorageRelativePath,
  sanitizeDocumentFileName,
  validateDocumentBytes,
} from "../src/reva-os/document-storage.ts"
import type { OsState } from "../src/reva-os/types.ts"

function clone(state: OsState): OsState {
  return JSON.parse(JSON.stringify(state)) as OsState
}

function asRole(state: OsState, perspective: OsState["perspective"], clientId = state.selectedClientId) {
  return { ...clone(state), selectedClientId: clientId, perspective }
}

function pdfBytes() {
  return Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n")
}

function pngBytes() {
  return Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])
}

function docxBytes() {
  return Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00])
}

test("approved PDF DOCX and image uploads pass validation", () => {
  assert.equal("error" in validateDocumentBytes({ fileName: "contract.pdf", mimeType: "application/pdf", bytes: pdfBytes() }), false)
  assert.equal("error" in validateDocumentBytes({ fileName: "packet.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes: docxBytes() }), false)
  assert.equal("error" in validateDocumentBytes({ fileName: "photo.png", mimeType: "image/png", bytes: pngBytes() }), false)
})

test("invalid unsupported and dangerous uploads are rejected", () => {
  assert.match(validateDocumentBytes({ fileName: "notes.txt", mimeType: "text/plain", bytes: Buffer.from("hello") }).error ?? "", /PDF, DOCX/)
  assert.match(validateDocumentBytes({ fileName: "malware.exe", mimeType: "application/octet-stream", bytes: Buffer.from("MZ") }).error ?? "", /not allowed|PDF/)
  assert.match(validateDocumentBytes({ fileName: "fake.pdf", mimeType: "application/pdf", bytes: Buffer.from("<html>") }).error ?? "", /do not match/)
  assert.match(validateDocumentBytes({ fileName: "empty.pdf", mimeType: "application/pdf", bytes: Buffer.alloc(0) }).error ?? "", /empty/)
  assert.equal(sanitizeDocumentFileName("..\\..\\secret.pdf"), "secret.pdf")
})

test("storage identifiers reject path traversal", () => {
  assert.equal(documentStorageRelativePath("purchrock", "../etc/passwd"), null)
  assert.equal(documentStorageRelativePath("../purchrock", createStorageId()), null)
  assert.equal(documentStorageRelativePath("purchrock", "fs_ok_id_01"), "purchrock/fs_ok_id_01")
})

test("existing document records are preserved and migrated", () => {
  const isolated = seedOsState()
  const migrated = migrateOsState(isolated)
  assert.equal(migrated.documents.some((row) => row.id === "D-1"), true)
  assert.equal(migrated.documents.some((row) => row.id === "D-2"), true)
  assert.equal(migrated.documents.some((row) => row.id === "D-NL-1"), true)
  const original = isolated.documents.find((row) => row.id === "D-1")
  const next = migrated.documents.find((row) => row.id === "D-1")
  assert.equal(next?.name, original?.name)
  assert.equal(next?.content, original?.content)
  assert.equal(next?.category, "Purchase Contracts")
})

test("legacy inspection upload still fills the missing required document", () => {
  const uploaded = applyAction(asRole(seedOsState(), "va"), {
    type: "uploadDocument",
    dealId: "PR-2026-005",
    folder: "02_Due_Diligence_&_Inspections",
    name: "inspection-report.txt",
    content: "SYNTHETIC inspection report.",
  })
  assert.equal(uploaded.error, undefined)
  const document = uploaded.state.documents.find((row) => row.id === "D-2")
  assert.equal(document?.status, "Uploaded")
  assert.equal(document?.version, 1)
})

test("duplicate filenames create independent documents", () => {
  const first = applyAction(asRole(seedOsState(), "va"), {
    type: "registerDocumentFile",
    dealId: "PR-2026-005",
    category: "Purchase Contracts",
    fileName: "contract.pdf",
    mimeType: "application/pdf",
    sizeBytes: pdfBytes().length,
    storageId: "fs_dup_one_01",
    fileKind: "pdf",
  })
  assert.equal(first.error, undefined)
  const second = applyAction(asRole(first.state, "va"), {
    type: "registerDocumentFile",
    dealId: "PR-2026-005",
    category: "Purchase Contracts",
    fileName: "contract.pdf",
    mimeType: "application/pdf",
    sizeBytes: pdfBytes().length,
    storageId: "fs_dup_two_02",
    fileKind: "pdf",
  })
  assert.equal(second.error, undefined)
  const matches = second.state.documents.filter((row) => row.clientId === "purchrock" && row.name === "contract.pdf")
  assert.equal(matches.length, 2)
  assert.notEqual(matches[0]?.id, matches[1]?.id)
  assert.notEqual(matches[0]?.storageId, matches[1]?.storageId)
})

test("document identity is independent of filename and deal id", () => {
  const uploaded = applyAction(asRole(seedOsState(), "csm"), {
    type: "registerDocumentFile",
    dealId: "PR-2026-001",
    category: "Disclosures",
    fileName: "PR-2026-001.pdf",
    mimeType: "application/pdf",
    sizeBytes: 32,
    storageId: "fs_identity_01",
    fileKind: "pdf",
  })
  const document = uploaded.state.documents.find((row) => row.storageId === "fs_identity_01")
  assert.ok(document)
  assert.notEqual(document?.id, document?.name)
  assert.notEqual(document?.id, document?.dealId)
})

test("version history keeps earlier files", () => {
  const created = applyAction(asRole(seedOsState(), "va"), {
    type: "registerDocumentFile",
    dealId: "PR-2026-003",
    category: "Title and Closing Documents",
    fileName: "title.pdf",
    mimeType: "application/pdf",
    sizeBytes: 40,
    storageId: "fs_ver_one_01",
    fileKind: "pdf",
  })
  const document = created.state.documents.find((row) => row.storageId === "fs_ver_one_01")!
  const revised = applyAction(asRole(created.state, "va"), {
    type: "uploadDocumentVersion",
    documentId: document.id,
    fileName: "title.pdf",
    storageId: "fs_ver_two_02",
    mimeType: "application/pdf",
    sizeBytes: 44,
    fileKind: "pdf",
  })
  assert.equal(revised.error, undefined)
  const next = revised.state.documents.find((row) => row.id === document.id)!
  assert.equal(next.version, 2)
  assert.equal(next.versions?.some((row) => row.version === 1 && row.storageId === "fs_ver_one_01"), true)
  assert.equal(next.versions?.some((row) => row.version === 2 && row.storageId === "fs_ver_two_02"), true)
})

test("revision comments shorter than 8 characters stay disabled and are rejected", () => {
  assert.equal(documentRevisionCommentReady("testing"), false)
  assert.equal(documentRevisionCommentReady("testing "), false)
  assert.equal(documentRevisionCommentReady("Please revise the report."), true)
  assert.match(documentRevisionCommentHint("testing") ?? "", /7 characters/)
  assert.match(documentRevisionCommentHint("") ?? "", /at least 8 characters/)
  const created = applyAction(asRole(seedOsState(), "va"), {
    type: "registerDocumentFile",
    dealId: "PR-2026-004",
    category: "Financials and Settlement Statements",
    fileName: "hud-short.pdf",
    mimeType: "application/pdf",
    sizeBytes: 28,
    storageId: "fs_review_short_01",
    fileKind: "pdf",
  })
  const document = created.state.documents.find((row) => row.storageId === "fs_review_short_01")!
  const submitted = applyAction(asRole(created.state, "va"), { type: "submitDocument", documentId: document.id, comment: "Ready for review." })
  const short = applyAction(asRole(submitted.state, "client"), { type: "decideDocumentReview", documentId: document.id, decision: "Revision Required", comment: "testing" })
  assert.equal(short.error, "Revision feedback is required.")
  assert.equal(short.state.documents.find((row) => row.id === document.id)?.status, "In Review")
  const approvedWithoutComment = applyAction(asRole(submitted.state, "client"), { type: "decideDocumentReview", documentId: document.id, decision: "Approved", comment: "" })
  assert.equal(approvedWithoutComment.error, undefined)
})

test("VA can submit and the designated client reviewer can request a revision", () => {
  const created = applyAction(asRole(seedOsState(), "va"), {
    type: "registerDocumentFile",
    dealId: "PR-2026-004",
    category: "Financials and Settlement Statements",
    fileName: "hud.pdf",
    mimeType: "application/pdf",
    sizeBytes: 28,
    storageId: "fs_review_01",
    fileKind: "pdf",
  })
  const document = created.state.documents.find((row) => row.storageId === "fs_review_01")!
  const submitted = applyAction(asRole(created.state, "va"), { type: "submitDocument", documentId: document.id, comment: "Ready for review." })
  assert.equal(submitted.error, undefined)
  const pending = submitted.state.documents.find((row) => row.id === document.id)!
  assert.equal(pending.status, "In Review")
  assert.equal(pending.reviewerId, "pr-client")
  assert.equal(submitted.state.notifications.some((row) => row.userId === "pr-client" && row.relatedId === document.id && !row.resolved), true)
  const vaDecide = applyAction(asRole(submitted.state, "va"), { type: "decideDocumentReview", documentId: document.id, decision: "Approved", comment: "no" })
  assert.match(vaDecide.error ?? "", /Client or CSM|VA cannot|authorized/)
  const csmDecide = applyAction(asRole(submitted.state, "csm"), { type: "decideDocumentReview", documentId: document.id, decision: "Approved", comment: "CSM cannot take this review." })
  assert.match(csmDecide.error ?? "", /designated reviewer|not authorized/)
  const revised = applyAction(asRole(submitted.state, "client"), { type: "decideDocumentReview", documentId: document.id, decision: "Revision Required", comment: "Please add the fictional repair credit." })
  assert.equal(revised.error, undefined)
  const after = revised.state.documents.find((row) => row.id === document.id)!
  assert.equal(after.status, "Revision Required")
  assert.equal(after.comments?.some((row) => row.kind === "revision" && row.text.includes("repair credit")), true)
  assert.equal(revised.state.notifications.some((row) => row.userId === pending.submittedBy && /revision/i.test(row.title)), true)
  const resubmitted = applyAction(asRole(revised.state, "va"), { type: "submitDocument", documentId: document.id, comment: "Credit added." })
  assert.equal(resubmitted.error, undefined)
  const approved = applyAction(asRole(resubmitted.state, "client"), { type: "decideDocumentReview", documentId: document.id, decision: "Approved", comment: "Looks complete." })
  assert.equal(approved.error, undefined)
  const finalDoc = approved.state.documents.find((row) => row.id === document.id)!
  assert.equal(finalDoc.status, "Approved")
  assert.equal(finalDoc.comments?.some((row) => row.kind === "revision"), true)
  assert.equal(finalDoc.comments?.some((row) => row.kind === "approval"), true)
})

test("missing historical revision comments are identified rather than fabricated", () => {
  const state = asRole(seedOsState(), "va")
  const document = migrateDocuments([{
    id: "D-legacy-rev",
    clientId: "purchrock",
    dealId: "PR-2026-005",
    folder: "02_Due_Diligence_&_Inspections",
    name: "legacy.pdf",
    version: 1,
    status: "Revision Required",
    content: "",
    uploadedBy: "pr-va-tc",
    updatedAt: state.simulatedNow,
  }])[0]
  const feedback = latestDocumentRevisionComment(document)
  assert.equal(feedback?.missing, true)
  assert.match(feedback?.text ?? "", /not recorded/)
})

test("authorized preview metadata stays in the selected workspace", () => {
  const state = asRole(seedOsState(), "csm")
  const allowed = documentFileAccess(state, "D-1")
  assert.equal("error" in allowed, false)
  const northline = documentFileAccess(state, "D-NL-1")
  assert.equal("error" in northline, true)
})

test("cross-workspace document writes and crafted deals are rejected", () => {
  const start = asRole(seedOsState(), "csm")
  assert.equal(applyAction(start, {
    type: "registerDocumentFile",
    dealId: "NL-2026-001",
    category: "Other Documents",
    fileName: "x.pdf",
    mimeType: "application/pdf",
    sizeBytes: 20,
    storageId: "fs_cross_01",
    fileKind: "pdf",
  }).error, "Deal is outside the selected client workspace.")
  const northline = asRole(start, "csm", "northline")
  assert.equal(applyAction(northline, { type: "submitDocument", documentId: "D-1", comment: "no" }).error, "Document is outside the selected client workspace.")
})

test("search filter and unique document listing stay workspace scoped", () => {
  const state = asRole(seedOsState(), "csm")
  const rows = uniqueWorkspaceDocuments(state)
  assert.equal(rows.every((row) => row.clientId === "purchrock"), true)
  assert.equal(rows.some((row) => row.id === "D-NL-1"), false)
  const filtered = filterWorkspaceDocuments(state, { search: "inspection", category: "", dealId: "", status: "missing" })
  assert.equal(filtered.some((row) => row.id === "D-2"), true)
})

test("document comments are stored as untrusted text", () => {
  const commented = applyAction(asRole(seedOsState(), "csm"), {
    type: "addDocumentComment",
    documentId: "D-1",
    comment: "<script>alert(1)</script> fictional note",
  })
  assert.equal(commented.error, undefined)
  const document = commented.state.documents.find((row) => row.id === "D-1")
  assert.equal(document?.comments?.some((row) => row.text.includes("<script>alert(1)</script>")), true)
})

test("sandbox file persistence uses generated identifiers", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "reva-docs-"))
  const storageId = "fs_persist_01"
  const clientDir = path.join(root, "purchrock")
  fs.mkdirSync(clientDir)
  const file = path.join(clientDir, storageId)
  fs.writeFileSync(file, pdfBytes())
  assert.equal(fs.existsSync(file), true)
  assert.equal(fs.readFileSync(file).subarray(0, 4).toString(), "%PDF")
  fs.rmSync(root, { recursive: true, force: true })
})

test("display titles stay independent of matching filenames and deal ids", () => {
  const first = applyAction(asRole(seedOsState(), "va"), {
    type: "registerDocumentFile",
    dealId: "PR-2026-005",
    category: "Purchase Contracts",
    fileName: "Willow_Creek_Contract.pdf",
    mimeType: "application/pdf",
    sizeBytes: pdfBytes().length,
    storageId: "fs_title_one_01",
    fileKind: "pdf",
  })
  const second = applyAction(asRole(first.state, "va"), {
    type: "registerDocumentFile",
    dealId: "PR-2026-005",
    category: "Purchase Contracts",
    fileName: "Willow_Creek_Contract.pdf",
    mimeType: "application/pdf",
    sizeBytes: pdfBytes().length,
    storageId: "fs_title_two_02",
    fileKind: "pdf",
  })
  const matches = uniqueWorkspaceDocuments(second.state).filter((row) => row.name === "Willow_Creek_Contract.pdf")
  assert.equal(matches.length, 2)
  assert.equal(documentDisplayTitle(matches[0]!), "Willow_Creek_Contract")
  assert.equal(documentOriginalFileName(matches[0]!), "Willow_Creek_Contract.pdf")
  assert.notEqual(matches[0]?.id, matches[1]?.id)
  assert.equal(matches.every((row) => row.dealId === "PR-2026-005"), true)
})

test("waiting document statuses use amber rather than failure red", () => {
  assert.equal(documentStatusTone("Approved"), "ok")
  assert.equal(documentStatusTone("In Review"), "warn")
  assert.equal(documentStatusTone("Revision Required"), "warn")
  assert.equal(documentStatusTone("Missing"), "warn")
  assert.equal(documentStatusTone("Uploaded"), "neutral")
})

test("selecting a previous version requests that stored file", () => {
  const created = applyAction(asRole(seedOsState(), "va"), {
    type: "registerDocumentFile",
    dealId: "PR-2026-003",
    category: "Title and Closing Documents",
    fileName: "title.pdf",
    mimeType: "application/pdf",
    sizeBytes: 40,
    storageId: "fs_prev_one_01",
    fileKind: "pdf",
  })
  const document = created.state.documents.find((row) => row.storageId === "fs_prev_one_01")!
  const revised = applyAction(asRole(created.state, "va"), {
    type: "uploadDocumentVersion",
    documentId: document.id,
    fileName: "title-revised.pdf",
    storageId: "fs_prev_two_02",
    mimeType: "application/pdf",
    sizeBytes: 44,
    fileKind: "pdf",
  })
  const next = revised.state.documents.find((row) => row.id === document.id)!
  const previous = documentFileAccess(asRole(revised.state, "va"), document.id, 1)
  const current = documentFileAccess(asRole(revised.state, "va"), document.id, 2)
  assert.equal("error" in previous, false)
  assert.equal("error" in current, false)
  if ("error" in previous || "error" in current) return
  assert.equal(previous.storageId, "fs_prev_one_01")
  assert.equal(current.storageId, "fs_prev_two_02")
  assert.equal(documentVersionRecord(next, 1)?.fileName, "title.pdf")
  assert.match(documentFileRequestUrl(document.id, 1), /version=1/)
  assert.notEqual(previous.storageId, current.storageId)
})

test("activity history stays bound to one document id", () => {
  const first = applyAction(asRole(seedOsState(), "va"), {
    type: "registerDocumentFile",
    dealId: "PR-2026-005",
    category: "Disclosures",
    fileName: "shared-name.pdf",
    mimeType: "application/pdf",
    sizeBytes: 24,
    storageId: "fs_hist_one_01",
    fileKind: "pdf",
  })
  const firstDoc = first.state.documents.find((row) => row.storageId === "fs_hist_one_01")!
  const second = applyAction(asRole(first.state, "va"), {
    type: "registerDocumentFile",
    dealId: "PR-2026-005",
    category: "Disclosures",
    fileName: "shared-name.pdf",
    mimeType: "application/pdf",
    sizeBytes: 24,
    storageId: "fs_hist_two_02",
    fileKind: "pdf",
  })
  const secondDoc = second.state.documents.find((row) => row.storageId === "fs_hist_two_02")!
  const firstHistory = documentActivityHistory(second.state, firstDoc)
  const secondHistory = documentActivityHistory(second.state, secondDoc)
  assert.equal(firstHistory.every((row) => row.text.includes(firstDoc.id)), true)
  assert.equal(secondHistory.every((row) => row.text.includes(secondDoc.id)), true)
  assert.equal(firstHistory.some((row) => row.text.includes(secondDoc.id)), false)
  assert.equal(secondHistory.some((row) => row.text.includes(firstDoc.id)), false)
})

test("analysis history stays attached to document id and version", () => {
  const uploaded = applyAction(asRole(seedOsState(), "va"), {
    type: "uploadDocument",
    dealId: "PR-2026-005",
    folder: "01_Purchase_Contracts",
    name: "fictional-history-contract.txt",
    content: "SYNTHETIC TEST DOCUMENT. Buyer: Jordan Hale. Seller: Riley Quinn. Property Address: 18 Willow Creek Lane.",
  })
  const document = uploaded.state.documents.find((row) => row.name === "fictional-history-contract.txt")!
  const analyzed = applyAction(asRole(uploaded.state, "va"), { type: "analyzeDocument", documentId: document.id })
  const current = analyzed.state.documents.find((row) => row.id === document.id)!
  const versionOne = documentAnalysisForVersion(current, 1)
  assert.equal(versionOne.fields.every((row) => row.documentId === document.id && row.version === 1), true)
  const revised = applyAction(asRole(analyzed.state, "va"), {
    type: "uploadDocumentVersion",
    documentId: document.id,
    fileName: "fictional-history-contract.txt",
    content: "SYNTHETIC TEST DOCUMENT. Buyer: Jordan Hale Revised.",
  })
  const next = revised.state.documents.find((row) => row.id === document.id)!
  assert.equal(documentAnalysisForVersion(next, 1).runs.length > 0, true)
  assert.equal(documentAnalysisForVersion(next, 2).fields.length, 0)
  assert.equal((next.intelligence?.analysisHistory ?? []).every((row) => row.documentId === document.id), true)
})
