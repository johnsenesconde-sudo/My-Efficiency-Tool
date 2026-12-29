import { actingPerson, hasPermission } from "./permissions.ts"
import { evaluateWorkspaceNotifications } from "./notifications.ts"
import { publishedWorkspaceConfig } from "./workspace-config.ts"
import {
  createStorageId,
  isSafeStorageId,
  previewSupported,
  sanitizeDocumentFileName,
} from "./document-storage.ts"
import {
  applyContractIntelligenceAction,
  extractionFromPlainRecord,
  invalidateContractIntelligence,
  migrateContractIntelligence,
} from "./contract-intelligence.ts"
import type {
  Approval,
  DocumentCategory,
  DocumentComment,
  DocumentIntelligence,
  DocumentRecord,
  DocumentVersion,
  Notification,
  OsAction,
  OsState,
  Person,
  DocumentExtraction,
} from "./types.ts"

export const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  "Purchase Contracts",
  "Due Diligence and Inspections",
  "Property Photos and Marketing",
  "Title and Closing Documents",
  "Financials and Settlement Statements",
  "Disclosures",
  "Other Documents",
]

const FOLDER_BY_CATEGORY: Record<DocumentCategory, string> = {
  "Purchase Contracts": "01_Purchase_Contracts",
  "Due Diligence and Inspections": "02_Due_Diligence_&_Inspections",
  "Property Photos and Marketing": "03_Photos_&_Marketing",
  "Title and Closing Documents": "04_Title_&_Closing_Docs",
  "Financials and Settlement Statements": "05_Financials_&_HUD",
  Disclosures: "06_Disclosures",
  "Other Documents": "07_Other_Documents",
}

export function emptyDocumentIntelligence(): DocumentIntelligence {
  return {
    extractionStatus: "not_started",
    fields: [],
    missingSignatures: [],
    missingRequirements: [],
    dates: [],
    contingencies: [],
    checklist: [],
    findings: [],
    humanVerified: false,
    analysisMode: null,
    currentVersion: null,
    ocrRequired: false,
    extractedText: "",
    extractedFields: [],
    reviewQueue: [],
    proposedFollowUps: [],
    analysisHistory: [],
    legalDisclaimer: "This analysis is an operational aid for human review. It is not a legal determination and does not declare a contract legally valid or invalid.",
    lastAnalyzedAt: null,
    lastAnalyzedVersion: null,
  }
}

export function categoryFromFolder(folder: string, category?: DocumentCategory | null): DocumentCategory {
  if (category && DOCUMENT_CATEGORIES.includes(category)) return category
  if (folder.includes("Purchase")) return "Purchase Contracts"
  if (folder.includes("Due_Diligence") || folder.includes("Inspection")) return "Due Diligence and Inspections"
  if (folder.includes("Photo") || folder.includes("Marketing")) return "Property Photos and Marketing"
  if (folder.includes("Title") || folder.includes("Closing")) return "Title and Closing Documents"
  if (folder.includes("Financial") || folder.includes("HUD")) return "Financials and Settlement Statements"
  if (folder.includes("Disclosure")) return "Disclosures"
  return "Other Documents"
}

export function folderForCategory(category: DocumentCategory) {
  return FOLDER_BY_CATEGORY[category]
}

function id(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`
}

function notify(state: OsState, input: Omit<Notification, "id" | "read" | "resolved" | "createdAt">) {
  if (state.notifications.some((row) => row.dedupeKey === input.dedupeKey && !row.resolved)) return
  state.notifications.unshift({
    ...input,
    id: id("N"),
    read: false,
    resolved: false,
    createdAt: state.simulatedNow,
  })
}

function activity(state: OsState, input: { clientId: string; dealId: string | null; actorId: string; text: string }) {
  state.activities.unshift({
    id: id("A"),
    clientId: input.clientId,
    dealId: input.dealId,
    taskId: null,
    actorId: input.actorId,
    text: input.text,
    createdAt: state.simulatedNow,
  })
}

function resolveNotifications(state: OsState, prefix: string) {
  for (const row of state.notifications) {
    if (row.dedupeKey.startsWith(prefix)) row.resolved = true
  }
}

function actorFor(state: OsState): Person {
  const match = actingPerson(state)
  if (!match) throw new Error("No sandbox person exists for this client and perspective.")
  return match
}

export function migrateDocumentRecord(document: DocumentRecord): DocumentRecord {
  const category = categoryFromFolder(document.folder, document.category)
  const versions = Array.isArray(document.versions) && document.versions.length > 0
    ? document.versions
    : document.version > 0
      ? [{
        version: document.version,
        storageId: document.storageId ?? null,
        fileName: document.sanitizedFileName || document.name,
        mimeType: document.mimeType ?? (document.content ? "text/plain" : null),
        sizeBytes: document.sizeBytes ?? (document.content ? document.content.length : null),
        uploadedBy: document.uploadedBy,
        uploadedAt: document.updatedAt,
        kind: document.fileKind ?? (document.content ? "legacy-text" : null),
      } satisfies DocumentVersion]
      : []
  return {
    ...document,
    category,
    comments: Array.isArray(document.comments) ? document.comments : [],
    versions,
    submittedBy: document.submittedBy ?? null,
    reviewerId: document.reviewerId ?? null,
    approvalId: document.approvalId ?? null,
    storageId: document.storageId ?? null,
    mimeType: document.mimeType ?? (document.content ? "text/plain" : null),
    sizeBytes: document.sizeBytes ?? null,
    sanitizedFileName: document.sanitizedFileName || document.name,
    originalFileName: document.originalFileName || document.name,
    fileKind: document.fileKind ?? (document.content ? "legacy-text" : null),
    intelligence: migrateContractIntelligence(document.intelligence ?? emptyDocumentIntelligence()),
  }
}

export function migrateDocuments(documents: DocumentRecord[] | undefined) {
  return (documents ?? []).map(migrateDocumentRecord)
}

export function uniqueWorkspaceDocuments(state: OsState, clientId = state.selectedClientId) {
  const seen = new Set<string>()
  return state.documents.filter((row) => {
    if (row.clientId !== clientId || seen.has(row.id)) return false
    seen.add(row.id)
    return true
  }).map(migrateDocumentRecord)
}

export function documentKpis(state: OsState) {
  const rows = uniqueWorkspaceDocuments(state)
  const actor = actingPerson(state)
  return {
    total: rows.length,
    missing: rows.filter((row) => row.status === "Missing").length,
    review: rows.filter((row) => row.status === "In Review" && (!actor || row.reviewerId === actor.id || state.perspective !== "va")).length,
    revision: rows.filter((row) => row.status === "Revision Required").length,
    approved: rows.filter((row) => row.status === "Approved").length,
  }
}

export type DocumentFilter = "all" | "missing" | "uploaded" | "review" | "revision" | "approved"

export function filterWorkspaceDocuments(state: OsState, input: { search: string; category: string; dealId: string; status: DocumentFilter }) {
  const needle = input.search.trim().toLowerCase()
  return uniqueWorkspaceDocuments(state).filter((row) => {
    if (input.category && row.category !== input.category) return false
    if (input.dealId && row.dealId !== input.dealId) return false
    if (input.status === "missing" && row.status !== "Missing") return false
    if (input.status === "uploaded" && row.status !== "Uploaded") return false
    if (input.status === "review" && row.status !== "In Review") return false
    if (input.status === "revision" && row.status !== "Revision Required") return false
    if (input.status === "approved" && row.status !== "Approved") return false
    if (!needle) return true
    return [row.id, row.name, row.sanitizedFileName, row.originalFileName, documentDisplayTitle(row), row.category, row.dealId, row.status, row.uploadedBy].some((value) => String(value ?? "").toLowerCase().includes(needle))
  })
}

export function nextDocumentResponsible(state: OsState, document: DocumentRecord) {
  if (document.status === "Missing" || document.status === "Revision Required" || document.status === "Uploaded") {
    const uploader = document.uploadedBy ? state.people.find((row) => row.id === document.uploadedBy) : null
    if (document.status === "Uploaded") return uploader ? `${uploader.name} · Submit for review` : "Uploader · Submit for review"
    const va = state.people.find((row) => row.clientId === document.clientId && row.role === "va")
    return va ? `${va.name} · Upload or revise` : "VA · Upload or revise"
  }
  if (document.status === "In Review") {
    const reviewer = document.reviewerId ? state.people.find((row) => row.id === document.reviewerId) : null
    return reviewer ? `${reviewer.name} · Review` : "Designated reviewer"
  }
  return "None"
}

export function documentOriginalFileName(document: DocumentRecord) {
  return document.originalFileName || document.sanitizedFileName || document.name
}

export function documentDisplayTitle(document: DocumentRecord) {
  const fileName = documentOriginalFileName(document)
  const withoutExtension = fileName.replace(/\.[^.]+$/, "").trim()
  return withoutExtension || fileName
}

export function documentFileKindLabel(document: DocumentRecord, version?: number | null) {
  const migrated = migrateDocumentRecord(document)
  const selected = version ? migrated.versions?.find((row) => row.version === version) : null
  const kind = selected?.kind ?? migrated.fileKind
  if (kind === "pdf") return "PDF"
  if (kind === "docx") return "DOCX"
  if (kind === "image") return "Image"
  if (kind === "legacy-text") return "Text"
  if (migrated.status === "Missing") return "Missing"
  return "File"
}

export function documentStatusTone(status: DocumentRecord["status"]): "ok" | "warn" | "neutral" {
  if (status === "Approved") return "ok"
  if (status === "In Review" || status === "Revision Required" || status === "Missing") return "warn"
  return "neutral"
}

export function documentVersionRecord(document: DocumentRecord, version: number) {
  return migrateDocumentRecord(document).versions?.find((row) => row.version === version) ?? null
}

export function documentFileRequestUrl(documentId: string, version?: number | null, download = false) {
  const params = new URLSearchParams({ documentId })
  if (version && version > 0) params.set("version", String(version))
  if (download) params.set("download", "1")
  return `/api/reva-os/documents/file?${params.toString()}`
}

export function documentActivityHistory(state: OsState, document: DocumentRecord) {
  return state.activities.filter((row) => row.clientId === document.clientId && row.text.includes(document.id))
}

export function documentReviewDecisions(document: DocumentRecord) {
  return (migrateDocumentRecord(document).comments ?? []).filter((row) => row.kind === "revision" || row.kind === "approval" || row.kind === "submission")
}

export function documentAnalysisForVersion(document: DocumentRecord, version: number) {
  const intelligence = migrateContractIntelligence(document.intelligence)
  return {
    fields: (intelligence.extractedFields ?? []).filter((row) => row.documentId === document.id && row.version === version),
    findings: (intelligence.reviewQueue ?? []).filter((row) => row.documentId === document.id && row.version === version),
    proposals: (intelligence.proposedFollowUps ?? []).filter((row) => row.documentId === document.id && row.version === version),
    runs: (intelligence.analysisHistory ?? []).filter((row) => row.documentId === document.id && row.version === version),
  }
}

export const DOCUMENT_REVISION_COMMENT_MIN = 8

export function documentRevisionCommentReady(comment: string) {
  return comment.trim().length >= DOCUMENT_REVISION_COMMENT_MIN
}

export function documentRevisionCommentHint(comment: string) {
  const length = comment.trim().length
  if (length >= DOCUMENT_REVISION_COMMENT_MIN) return null
  if (length === 0) {
    return "Request revision needs a reviewer comment of at least 8 characters. Approve does not need a comment. Save comment is optional and separate."
  }
  return `Enter at least 8 characters to request a revision. This comment has ${length} character${length === 1 ? "" : "s"}.`
}

export function latestDocumentRevisionComment(document: DocumentRecord) {
  const comments = document.comments ?? []
  const revision = [...comments].reverse().find((row) => row.kind === "revision")
  if (document.status === "Revision Required" && !revision) {
    return { missing: true as const, text: "Revision feedback was not recorded on this historical document." }
  }
  return revision ? { missing: false as const, text: revision.text, authorId: revision.authorId, createdAt: revision.createdAt } : null
}

function canSeeDeal(state: OsState, dealId: string) {
  const deal = state.deals.find((row) => row.id === dealId)
  return Boolean(deal && deal.clientId === state.selectedClientId)
}

function documentInWorkspace(state: OsState, documentId: string) {
  const document = state.documents.find((row) => row.id === documentId)
  if (!document || document.clientId !== state.selectedClientId) return null
  return document
}

function resolveDocumentReviewer(state: OsState, document: DocumentRecord, submittedBy: string) {
  const config = publishedWorkspaceConfig(state, document.clientId) ?? state.workspaceConfigs.find((row) => row.clientId === document.clientId)
  const matrix = config?.approvalMatrix ?? []
  const matching = matrix.find((rule) => /document/i.test(rule.approvalType)) ?? matrix[0]
  const eligible = (person: Person | undefined) => Boolean(person && person.clientId === document.clientId && (person.role === "client" || person.role === "csm") && person.id !== submittedBy)
  if (matching) {
    const matrixReviewer = state.people.find((row) => row.clientId === document.clientId && matching.approvingRoles.includes(row.teamRole) && eligible(row))
    if (matrixReviewer) return matrixReviewer
  }
  const client = state.people.find((row) => row.clientId === document.clientId && row.role === "client")
  if (eligible(client)) return client ?? null
  const csm = state.people.find((row) => row.clientId === document.clientId && row.role === "csm")
  if (eligible(csm)) return csm ?? null
  return null
}

function snapshotVersion(document: DocumentRecord): DocumentVersion {
  return {
    version: document.version,
    storageId: document.storageId ?? null,
    fileName: document.sanitizedFileName || document.name,
    mimeType: document.mimeType ?? null,
    sizeBytes: document.sizeBytes ?? null,
    uploadedBy: document.uploadedBy,
    uploadedAt: document.updatedAt,
    kind: document.fileKind ?? null,
  }
}

function applyUploadMetadata(document: DocumentRecord, input: {
  name: string
  category: DocumentCategory
  uploadedBy: string
  updatedAt: string
  content?: string
  storageId?: string | null
  mimeType?: string | null
  sizeBytes?: number | null
  fileKind?: DocumentRecord["fileKind"]
}) {
  if (document.version > 0) {
    document.versions = [...(document.versions ?? []), snapshotVersion(document)]
  }
  document.version = Math.max(document.version, 0) + 1
  document.name = input.name
  document.sanitizedFileName = input.name
  document.originalFileName = input.name
  document.category = input.category
  document.folder = folderForCategory(input.category)
  document.status = "Uploaded"
  document.content = input.content ?? ""
  document.uploadedBy = input.uploadedBy
  document.updatedAt = input.updatedAt
  document.storageId = input.storageId ?? null
  document.mimeType = input.mimeType ?? (input.content ? "text/plain" : null)
  document.sizeBytes = input.sizeBytes ?? (input.content ? input.content.length : null)
  document.fileKind = input.fileKind ?? (input.content ? "legacy-text" : null)
  document.submittedBy = null
  document.reviewerId = null
  document.approvalId = document.approvalId ?? null
  document.comments = document.comments ?? []
  document.intelligence = migrateContractIntelligence(document.intelligence ?? emptyDocumentIntelligence())
  if (document.version > 1) {
    invalidateContractIntelligence(document)
  }
  document.versions = [...(document.versions ?? []).filter((row) => row.version !== document.version), snapshotVersion(document)]
}

function unblockInspectionDeal(state: OsState, dealId: string, category: DocumentCategory) {
  const deal = state.deals.find((row) => row.id === dealId)
  if (deal?.blocked && category === "Due Diligence and Inspections" && deal.blockedReason?.includes("Inspection")) {
    deal.blocked = false
    deal.blockedReason = null
    const task = state.tasks.find((row) => row.dealId === deal.id && row.status === "Blocked")
    if (task) {
      task.status = "In Progress"
      task.waitingOn = "VA"
    }
  }
}

function createDocument(state: OsState, input: {
  dealId: string
  name: string
  category: DocumentCategory
  uploadedBy: string
  content?: string
  storageId?: string | null
  mimeType?: string | null
  sizeBytes?: number | null
  fileKind?: DocumentRecord["fileKind"]
}) {
  const document: DocumentRecord = migrateDocumentRecord({
    id: id("D"),
    clientId: state.selectedClientId,
    dealId: input.dealId,
    folder: folderForCategory(input.category),
    name: input.name,
    version: 0,
    status: "Missing",
    content: "",
    uploadedBy: null,
    updatedAt: state.simulatedNow,
  })
  applyUploadMetadata(document, { ...input, updatedAt: state.simulatedNow })
  state.documents.unshift(document)
  return document
}

export function applyDocumentAction(state: OsState, action: OsAction, extraction?: DocumentExtraction): { error?: string } | null {
  const documentActions = new Set([
    "uploadDocument",
    "registerDocumentFile",
    "uploadDocumentVersion",
    "submitDocument",
    "decideDocumentReview",
    "addDocumentComment",
    "analyzeDocument",
    "reviewContractFinding",
    "decideProposedFollowUp",
  ])
  if (!documentActions.has(action.type)) return null
  if (!hasPermission(state, "documents")) return { error: "The current sandbox role does not have documents permission in the active workspace configuration." }
  state.documents = migrateDocuments(state.documents)
  const actor = actorFor(state)

  if (action.type === "uploadDocument") {
    if (!canSeeDeal(state, action.dealId)) return { error: "Deal is outside the selected client workspace." }
    if (!action.content.trim() || action.content.length > 20000) return { error: "Upload a text document under 20,000 characters." }
    const name = sanitizeDocumentFileName(action.name)
    const category = categoryFromFolder(action.folder)
    const missing = state.documents.find((row) => row.clientId === state.selectedClientId && row.dealId === action.dealId && row.name === name && row.status === "Missing")
    if (missing) {
      applyUploadMetadata(missing, { name, category, uploadedBy: actor.id, updatedAt: state.simulatedNow, content: action.content, fileKind: "legacy-text" })
      activity(state, { clientId: state.selectedClientId, dealId: action.dealId, actorId: actor.id, text: `${actor.name} uploaded ${missing.id} ${name}.` })
    } else {
      const created = createDocument(state, { dealId: action.dealId, name, category, uploadedBy: actor.id, content: action.content, fileKind: "legacy-text" })
      activity(state, { clientId: state.selectedClientId, dealId: action.dealId, actorId: actor.id, text: `${actor.name} uploaded ${created.id} ${name}.` })
    }
    unblockInspectionDeal(state, action.dealId, category)
    evaluateWorkspaceNotifications(state, state.selectedClientId)
    return {}
  }

  if (action.type === "registerDocumentFile") {
    if (!canSeeDeal(state, action.dealId)) return { error: "Deal is outside the selected client workspace." }
    if (!DOCUMENT_CATEGORIES.includes(action.category)) return { error: "Select a document category." }
    if (!isSafeStorageId(action.storageId)) return { error: "The document storage identifier is invalid." }
    const name = sanitizeDocumentFileName(action.fileName)
    if (!name) return { error: "A file name is required." }
    if (action.sizeBytes <= 0 || action.sizeBytes > 8 * 1024 * 1024) return { error: "Files must be 8 MB or smaller." }
    if (!["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "image/jpeg", "image/png", "image/webp"].includes(action.mimeType)) {
      return { error: "Upload a PDF, DOCX, JPEG, PNG, or WEBP file." }
    }
    const created = createDocument(state, {
      dealId: action.dealId,
      name,
      category: action.category,
      uploadedBy: actor.id,
      storageId: action.storageId,
      mimeType: action.mimeType,
      sizeBytes: action.sizeBytes,
      fileKind: action.fileKind,
    })
    unblockInspectionDeal(state, action.dealId, action.category)
    activity(state, { clientId: state.selectedClientId, dealId: action.dealId, actorId: actor.id, text: `${actor.name} uploaded ${created.id} ${name}.` })
    evaluateWorkspaceNotifications(state, state.selectedClientId)
    return {}
  }

  if (action.type === "uploadDocumentVersion") {
    const document = documentInWorkspace(state, action.documentId)
    if (!document) return { error: "Document is outside the selected client workspace." }
    if (!["Uploaded", "Revision Required", "Approved"].includes(document.status) && document.status !== "Missing") {
      return { error: "A new version can be uploaded after upload, revision request, or approval." }
    }
    if (action.storageId && !isSafeStorageId(action.storageId)) return { error: "The document storage identifier is invalid." }
    const name = sanitizeDocumentFileName(action.fileName || document.name)
    if (action.content != null) {
      if (!action.content.trim() || action.content.length > 20000) return { error: "Upload a text document under 20,000 characters." }
      applyUploadMetadata(document, {
        name,
        category: document.category ?? categoryFromFolder(document.folder),
        uploadedBy: actor.id,
        updatedAt: state.simulatedNow,
        content: action.content,
        fileKind: "legacy-text",
      })
    } else {
      if (!action.storageId || !action.mimeType || !action.sizeBytes || !action.fileKind) return { error: "A replacement file is required." }
      applyUploadMetadata(document, {
        name,
        category: document.category ?? categoryFromFolder(document.folder),
        uploadedBy: actor.id,
        updatedAt: state.simulatedNow,
        storageId: action.storageId,
        mimeType: action.mimeType,
        sizeBytes: action.sizeBytes,
        fileKind: action.fileKind,
      })
    }
    activity(state, { clientId: document.clientId, dealId: document.dealId, actorId: actor.id, text: `${actor.name} uploaded version ${document.version} of ${document.id}.` })
    evaluateWorkspaceNotifications(state, document.clientId)
    return {}
  }

  if (action.type === "submitDocument") {
    const document = documentInWorkspace(state, action.documentId)
    if (!document) return { error: "Document is outside the selected client workspace." }
    if (state.perspective === "va" && document.uploadedBy && document.uploadedBy !== actor.id && state.accessAccountId) {
      return { error: "This document was uploaded by a different VA." }
    }
    if (!["Uploaded", "Revision Required"].includes(document.status)) return { error: "Only an uploaded or revised document can be submitted for review." }
    if (state.approvals.some((row) => row.id === document.approvalId && row.status === "Pending Review")) {
      return { error: "This document is already waiting for review." }
    }
    const reviewer = resolveDocumentReviewer(state, document, actor.id)
    if (!reviewer) return { error: "No authorized reviewer could be determined for this document in the selected workspace." }
    const approval: Approval = {
      id: id("AP"),
      clientId: document.clientId,
      dealId: document.dealId,
      taskId: null,
      type: "Document review",
      submittedBy: actor.id,
      approverId: reviewer.id,
      version: document.version,
      submission: action.comment.trim() || `${document.name} version ${document.version}`,
      status: "Pending Review",
      submittedAt: state.simulatedNow,
      decidedAt: null,
      comments: [],
    }
    state.approvals.unshift(approval)
    document.status = "In Review"
    document.submittedBy = actor.id
    document.reviewerId = reviewer.id
    document.approvalId = approval.id
    document.updatedAt = state.simulatedNow
    if (action.comment.trim()) {
      document.comments = [...(document.comments ?? []), commentRecord(actor.id, action.comment, "submission", state.simulatedNow)]
    }
    notify(state, {
      clientId: document.clientId,
      userId: reviewer.id,
      role: reviewer.role,
      title: "Document requires review",
      body: `${document.id} ${document.name} is waiting for a review decision.`,
      priority: "High",
      actionRequired: true,
      href: "documents",
      relatedType: "document",
      relatedId: document.id,
      relatedDealId: document.dealId,
      dedupeKey: `document-review:${document.id}:${reviewer.id}`,
    })
    resolveNotifications(state, `document-revision:${document.id}:`)
    activity(state, { clientId: document.clientId, dealId: document.dealId, actorId: actor.id, text: `${actor.name} submitted ${document.id} for review.` })
    evaluateWorkspaceNotifications(state, document.clientId)
    return {}
  }

  if (action.type === "decideDocumentReview") {
    if (state.perspective !== "client" && state.perspective !== "csm") return { error: "Only an authorized Client or CSM reviewer can approve or request revisions." }
    if (!hasPermission(state, "approvals")) return { error: "The current sandbox role does not have approvals permission in the active workspace configuration." }
    const document = documentInWorkspace(state, action.documentId)
    if (!document) return { error: "Document is outside the selected client workspace." }
    if (document.status !== "In Review") return { error: "This document is not waiting for review." }
    if (actor.id === document.submittedBy || actor.id === document.uploadedBy) return { error: "Self-approval is not allowed." }
    if (!document.reviewerId || actor.id !== document.reviewerId) {
      const reviewer = document.reviewerId ? state.people.find((row) => row.id === document.reviewerId) : null
      return { error: reviewer ? `Only the designated reviewer, ${reviewer.name}, can approve or request a revision for this submission.` : "This reviewer is not authorized to decide the selected submission." }
    }
    const comment = action.comment.trim()
    if (action.decision === "Revision Required" && !documentRevisionCommentReady(comment)) return { error: "Revision feedback is required." }
    const approval = document.approvalId ? state.approvals.find((row) => row.id === document.approvalId) : null
    if (approval) {
      approval.status = action.decision === "Approved" ? "Approved" : "Revision Requested"
      approval.decidedAt = state.simulatedNow
      if (comment) approval.comments.push(comment)
    }
    document.status = action.decision
    document.updatedAt = state.simulatedNow
    if (comment) document.comments = [...(document.comments ?? []), commentRecord(actor.id, comment, action.decision === "Approved" ? "approval" : "revision", state.simulatedNow)]
    const recipientId = document.submittedBy || document.uploadedBy
    const recipient = recipientId ? state.people.find((row) => row.id === recipientId) : null
    if (recipient) {
      notify(state, {
        clientId: document.clientId,
        userId: recipient.id,
        role: recipient.role,
        title: action.decision === "Approved" ? "Document approved" : "Document revision requested",
        body: `${document.id} ${document.name} was marked ${action.decision}.${comment ? ` ${comment}` : ""}`,
        priority: "High",
        actionRequired: action.decision !== "Approved",
        href: "documents",
        relatedType: "document",
        relatedId: document.id,
        relatedDealId: document.dealId,
        dedupeKey: `document-decision:${document.id}:${action.decision}:${recipient.id}:${document.version}`,
      })
      if (action.decision === "Revision Required") {
        notify(state, {
          clientId: document.clientId,
          userId: recipient.id,
          role: recipient.role,
          title: "Document revision required",
          body: `${document.id} needs revision: ${comment}`,
          priority: "High",
          actionRequired: true,
          href: "documents",
          relatedType: "document",
          relatedId: document.id,
          relatedDealId: document.dealId,
          dedupeKey: `document-revision:${document.id}:${recipient.id}`,
        })
      }
    }
    resolveNotifications(state, `document-review:${document.id}:`)
    activity(state, { clientId: document.clientId, dealId: document.dealId, actorId: actor.id, text: `${actor.name} marked ${document.id} ${action.decision}.${comment ? ` Feedback: ${comment}` : ""}` })
    evaluateWorkspaceNotifications(state, document.clientId)
    return {}
  }

  if (action.type === "analyzeDocument" || action.type === "reviewContractFinding" || action.type === "decideProposedFollowUp") {
    if (action.type === "analyzeDocument") {
      const document = documentInWorkspace(state, action.documentId)
      if (!document) return { error: "Document is outside the selected client workspace." }
      const resolved = extraction ?? extractionFromPlainRecord(migrateDocumentRecord(document)) ?? undefined
      return applyContractIntelligenceAction(state, action, resolved) ?? { error: "Unknown document action." }
    }
    return applyContractIntelligenceAction(state, action) ?? { error: "Unknown document action." }
  }

  if (action.type === "addDocumentComment") {
    const document = documentInWorkspace(state, action.documentId)
    if (!document) return { error: "Document is outside the selected client workspace." }
    const text = action.comment.trim()
    if (text.length < 2) return { error: "Enter a comment." }
    if (text.length > 4000) return { error: "Comments must be 4,000 characters or fewer." }
    document.comments = [...(document.comments ?? []), commentRecord(actor.id, text, "comment", state.simulatedNow)]
    document.updatedAt = state.simulatedNow
    activity(state, { clientId: document.clientId, dealId: document.dealId, actorId: actor.id, text: `${actor.name} commented on ${document.id}.` })
    return {}
  }

  return { error: "Unknown document action." }
}

function commentRecord(authorId: string, text: string, kind: DocumentComment["kind"], createdAt: string): DocumentComment {
  return { id: id("DC"), authorId, text, kind, createdAt }
}

export function documentFileAccess(state: OsState, documentId: string, version?: number | null) {
  const document = state.documents.find((row) => row.id === documentId)
  if (!document) return { error: "Document not found.", status: 404 as const }
  if (document.clientId !== state.selectedClientId) return { error: "Document is outside the selected client workspace.", status: 403 as const }
  if (!hasPermission(state, "documents")) return { error: "The current sandbox role does not have documents permission in the active workspace configuration.", status: 403 as const }
  const migrated = migrateDocumentRecord(document)
  const selected = version ? migrated.versions?.find((row) => row.version === version) : migrated.versions?.find((row) => row.version === migrated.version)
  const storageId = selected?.storageId ?? migrated.storageId
  if (storageId && !isSafeStorageId(storageId)) return { error: "The document storage identifier is invalid.", status: 400 as const }
  return {
    document: migrated,
    version: selected ?? null,
    storageId: storageId ?? null,
    mimeType: selected?.mimeType ?? migrated.mimeType ?? "application/octet-stream",
    fileName: selected?.fileName ?? migrated.sanitizedFileName ?? migrated.name,
    kind: selected?.kind ?? migrated.fileKind ?? null,
    preview: previewSupported(selected?.kind ?? migrated.fileKind, selected?.mimeType ?? migrated.mimeType),
    legacyText: !storageId && Boolean(migrated.content),
  }
}

export { createStorageId, sanitizeDocumentFileName }
