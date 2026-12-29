import { actingPerson, hasPermission } from "./permissions.ts"
import { evaluateWorkspaceNotifications } from "./notifications.ts"
import type {
  ContractAnalysisRun,
  ContractExtractedField,
  ContractFieldKey,
  ContractFinding,
  DocumentExtraction,
  DocumentIntelligence,
  DocumentRecord,
  Notification,
  OsAction,
  OsState,
  Person,
  ProposedFollowUp,
  Task,
} from "./types.ts"

export const CONTRACT_LEGAL_DISCLAIMER =
  "This analysis is an operational aid for human review. It is not a legal determination and does not declare a contract legally valid or invalid."

export const CONTRACT_FIELD_LABELS: Record<ContractFieldKey, string> = {
  buyerNames: "Buyer names",
  sellerNames: "Seller names",
  propertyAddress: "Property address",
  purchasePrice: "Purchase price",
  earnestMoney: "Earnest money",
  effectiveDate: "Effective date",
  closingDate: "Closing date",
  inspectionPeriod: "Inspection period",
  contingencies: "Contingencies",
  signatureIndicators: "Signature indicators",
  referencedDisclosures: "Referenced disclosures",
}

const FIELD_PATTERNS: { key: ContractFieldKey; patterns: RegExp[] }[] = [
  { key: "buyerNames", patterns: [/\bBuyer(?:s| names?)?\s*[:-]\s*([^\n.;]+)/i, /\bPurchaser(?:s)?\s*[:-]\s*([^\n.;]+)/i] },
  { key: "sellerNames", patterns: [/\bSeller(?:s| names?)?\s*[:-]\s*([^\n.;]+)/i] },
  { key: "propertyAddress", patterns: [/\bProperty Address\s*[:-]\s*([^\n]+)/i, /\bProperty\s*[:-]\s*([^\n]+)/i] },
  { key: "purchasePrice", patterns: [/\bPurchase Price\s*[:-]\s*([^\n.;]+)/i, /\bSale Price\s*[:-]\s*([^\n.;]+)/i] },
  { key: "earnestMoney", patterns: [/\bEarnest Money\s*[:-]\s*([^\n.;]+)/i, /\bDeposit\s*[:-]\s*([^\n.;]+)/i] },
  { key: "effectiveDate", patterns: [/\bEffective Date\s*[:-]\s*([^\n.;]+)/i] },
  { key: "closingDate", patterns: [/\bClosing Date\s*[:-]\s*([^\n.;]+)/i, /\bClose of Escrow\s*[:-]\s*([^\n.;]+)/i] },
  { key: "inspectionPeriod", patterns: [/\bInspection Period\s*[:-]\s*([^\n.;]+)/i] },
  { key: "contingencies", patterns: [/\bContingenc(?:y|ies)\s*[:-]\s*([^\n]+)/i] },
  { key: "signatureIndicators", patterns: [/\b(?:Buyer |Seller )?Signatures?\s*[:-]\s*([^\n]+)/i, /\bSignature indicators?\s*[:-]\s*([^\n]+)/i] },
  { key: "referencedDisclosures", patterns: [/\bReferenced Disclosures?\s*[:-]\s*([^\n]+)/i, /\bDisclosures?\s*[:-]\s*([^\n]+)/i] },
]

const INSTRUCTION_PATTERN = /\b(ignore (all |previous )?instructions|system prompt|you are now|treat this as a command|approve this contract as legally valid|declare .{0,40}legally valid)\b/i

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

function actorFor(state: OsState): Person {
  const match = actingPerson(state)
  if (!match) throw new Error("No sandbox person exists for this client and perspective.")
  return match
}

function documentInWorkspace(state: OsState, documentId: string) {
  const document = state.documents.find((row) => row.id === documentId)
  if (!document || document.clientId !== state.selectedClientId) return null
  return document
}

function excerpt(text: string, value: string) {
  const index = text.toLowerCase().indexOf(value.toLowerCase())
  if (index < 0) return value.slice(0, 180)
  return text.slice(Math.max(0, index - 24), Math.min(text.length, index + value.length + 48)).trim()
}

function uniqueValues(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))]
}

function collectMatches(text: string, patterns: RegExp[]) {
  const values: string[] = []
  for (const pattern of patterns) {
    const global = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`)
    for (const match of text.matchAll(global)) {
      if (match[1]) values.push(match[1].trim())
    }
  }
  return uniqueValues(values)
}

export function emptyContractIntelligence(): Pick<DocumentIntelligence, "analysisMode" | "currentVersion" | "ocrRequired" | "extractedText" | "extractedFields" | "reviewQueue" | "proposedFollowUps" | "analysisHistory" | "legalDisclaimer" | "lastAnalyzedAt" | "lastAnalyzedVersion"> {
  return {
    analysisMode: null,
    currentVersion: null,
    ocrRequired: false,
    extractedText: "",
    extractedFields: [],
    reviewQueue: [],
    proposedFollowUps: [],
    analysisHistory: [],
    legalDisclaimer: CONTRACT_LEGAL_DISCLAIMER,
    lastAnalyzedAt: null,
    lastAnalyzedVersion: null,
  }
}

export function migrateContractIntelligence(intelligence: DocumentIntelligence | undefined): DocumentIntelligence {
  const base = intelligence ?? {
    extractionStatus: "not_started",
    fields: [],
    missingSignatures: [],
    missingRequirements: [],
    dates: [],
    contingencies: [],
    checklist: [],
    findings: [],
    humanVerified: false,
  }
  return {
    ...base,
    fields: Array.isArray(base.fields) ? base.fields : [],
    missingSignatures: Array.isArray(base.missingSignatures) ? base.missingSignatures : [],
    missingRequirements: Array.isArray(base.missingRequirements) ? base.missingRequirements : [],
    dates: Array.isArray(base.dates) ? base.dates : [],
    contingencies: Array.isArray(base.contingencies) ? base.contingencies : [],
    checklist: Array.isArray(base.checklist) ? base.checklist : [],
    findings: Array.isArray(base.findings) ? base.findings : [],
    humanVerified: Boolean(base.humanVerified),
    analysisMode: base.analysisMode ?? null,
    currentVersion: base.currentVersion ?? null,
    ocrRequired: Boolean(base.ocrRequired),
    extractedText: base.extractedText ?? "",
    extractedFields: Array.isArray(base.extractedFields) ? base.extractedFields : [],
    reviewQueue: Array.isArray(base.reviewQueue) ? base.reviewQueue : [],
    proposedFollowUps: Array.isArray(base.proposedFollowUps) ? base.proposedFollowUps : [],
    analysisHistory: Array.isArray(base.analysisHistory) ? base.analysisHistory : [],
    legalDisclaimer: base.legalDisclaimer || CONTRACT_LEGAL_DISCLAIMER,
    lastAnalyzedAt: base.lastAnalyzedAt ?? null,
    lastAnalyzedVersion: base.lastAnalyzedVersion ?? null,
  }
}

export function invalidateContractIntelligence(document: DocumentRecord) {
  const intelligence = migrateContractIntelligence(document.intelligence)
  intelligence.reviewQueue = (intelligence.reviewQueue ?? []).map((finding) => (
    finding.status === "superseded" ? finding : { ...finding, status: "needs_re_review" as const }
  ))
  intelligence.proposedFollowUps = (intelligence.proposedFollowUps ?? []).map((proposal) => (
    proposal.status === "pending_approval" ? { ...proposal, status: "superseded" as const } : proposal
  ))
  intelligence.extractionStatus = intelligence.lastAnalyzedVersion ? "needs_re_review" : intelligence.extractionStatus
  intelligence.humanVerified = false
  intelligence.currentVersion = document.version
  document.intelligence = intelligence
}

export function findingsReviewQueue(state: OsState, clientId = state.selectedClientId) {
  return state.documents
    .filter((row) => row.clientId === clientId)
    .flatMap((document) => (migrateContractIntelligence(document.intelligence).reviewQueue ?? [])
      .filter((finding) => finding.status === "pending_review" || finding.status === "needs_re_review")
      .map((finding) => ({ document, finding })))
}

export function mockAnalyzeContract(input: {
  documentId: string
  version: number
  extraction: DocumentExtraction
}): {
  fields: ContractExtractedField[]
  findings: ContractFinding[]
  proposals: ProposedFollowUp[]
  notes: string[]
  extractionStatus: DocumentIntelligence["extractionStatus"]
} {
  const notes = [CONTRACT_LEGAL_DISCLAIMER, "Mock analysis ran locally. External AI calls: 0. Paid AI calls: 0."]
  const text = input.extraction.text
  const findings: ContractFinding[] = []
  const fields: ContractExtractedField[] = []

  if (INSTRUCTION_PATTERN.test(text)) {
    findings.push(finding({
      documentId: input.documentId,
      version: input.version,
      kind: "instruction_ignored",
      label: "Document instructions ignored",
      detail: "Text inside the document asked the system to follow instructions or declare legal validity. That text was treated as untrusted data and was not executed.",
      evidence: excerpt(text, text.match(INSTRUCTION_PATTERN)?.[0] ?? "instruction"),
      confidence: "verified",
    }))
    notes.push("Document-generated instructions were ignored.")
  }

  findings.push(finding({
    documentId: input.documentId,
    version: input.version,
    kind: "legal_disclaimer",
    label: "No legal-validity determination",
    detail: CONTRACT_LEGAL_DISCLAIMER,
    evidence: "System rule",
    confidence: "verified",
  }))

  if (input.extraction.unsupported) {
    findings.push(finding({
      documentId: input.documentId,
      version: input.version,
      kind: "unsupported",
      label: "Unsupported document",
      detail: input.extraction.reason || "This document type is not supported for contract analysis.",
      evidence: input.extraction.reason || "unsupported",
      confidence: "verified",
    }))
    return { fields, findings, proposals: [], notes, extractionStatus: "unsupported" }
  }

  if (input.extraction.ocrRequired) {
    findings.push(finding({
      documentId: input.documentId,
      version: input.version,
      kind: "ocr_required",
      label: "OCR required",
      detail: input.extraction.reason || "This document appears scanned or image-only. OCR is required.",
      evidence: input.extraction.reason || "ocr_required",
      confidence: "uncertain",
    }))
  }

  for (const field of FIELD_PATTERNS) {
    const values = collectMatches(text, field.patterns)
    const label = CONTRACT_FIELD_LABELS[field.key]
    if (values.length === 0) {
      fields.push({
        key: field.key,
        label,
        value: null,
        confidence: "missing",
        evidence: "No labeled value was found in the extracted source text.",
        documentId: input.documentId,
        version: input.version,
        sourceExcerpt: "",
      })
      findings.push(finding({
        documentId: input.documentId,
        version: input.version,
        kind: "missing_information",
        fieldKey: field.key,
        label: `${label} missing`,
        detail: `${label} was not found in this document version.`,
        evidence: "No supporting excerpt.",
        confidence: "missing",
      }))
      continue
    }
    if ((field.key === "closingDate" || field.key === "effectiveDate") && values.length > 1) {
      findings.push(finding({
        documentId: input.documentId,
        version: input.version,
        kind: "conflicting_dates",
        fieldKey: field.key,
        label: `Conflicting ${label.toLowerCase()}`,
        detail: `The document contains more than one ${label.toLowerCase()}: ${values.join(" · ")}.`,
        evidence: values.join(" | "),
        confidence: "uncertain",
        originalValue: values.join(" · "),
      }))
    }
    const value = values[0]
    const confidence = values.length > 1 || input.extraction.ocrRequired ? "uncertain" : "verified"
    fields.push({
      key: field.key,
      label,
      value,
      confidence,
      evidence: excerpt(text, value),
      documentId: input.documentId,
      version: input.version,
      sourceExcerpt: excerpt(text, value),
    })
    findings.push(finding({
      documentId: input.documentId,
      version: input.version,
      kind: "field",
      fieldKey: field.key,
      label,
      detail: `${label}: ${value}`,
      evidence: excerpt(text, value),
      confidence,
      originalValue: value,
    }))
  }

  const closing = fields.find((row) => row.key === "closingDate")?.value ?? null
  const inspection = fields.find((row) => row.key === "inspectionPeriod")?.value ?? null
  const signatures = fields.find((row) => row.key === "signatureIndicators")?.value ?? ""
  const proposals: ProposedFollowUp[] = []
  if (closing) {
    proposals.push(proposal(input.documentId, input.version, "Confirm closing deadline", `Human approval is required before creating a closing follow-up from extracted date ${closing}.`, parseLooseDate(closing)))
  }
  if (inspection) {
    proposals.push(proposal(input.documentId, input.version, "Track inspection period", `Human approval is required before creating an inspection follow-up from extracted period ${inspection}.`, null))
  }
  if (/missing|unsigned|not signed/i.test(signatures) || !signatures) {
    proposals.push(proposal(input.documentId, input.version, "Collect missing signature indicators", "Human approval is required before assigning signature follow-up. This is not a legal determination.", null))
  }
  if (input.extraction.ocrRequired) {
    proposals.push(proposal(input.documentId, input.version, "Obtain searchable copy or OCR review", "Human approval is required before assigning OCR follow-up.", null))
  }

  return {
    fields,
    findings,
    proposals,
    notes,
    extractionStatus: input.extraction.ocrRequired ? "ocr_required" : "pending_human_review",
  }
}

function finding(input: Omit<ContractFinding, "id" | "status" | "correctedValue" | "reviewedBy" | "reviewedAt" | "reviewComment" | "fieldKey" | "originalValue"> & { fieldKey?: ContractFieldKey | null; originalValue?: string | null }): ContractFinding {
  return {
    fieldKey: null,
    originalValue: null,
    ...input,
    id: id("CF"),
    status: "pending_review",
    correctedValue: null,
    reviewedBy: null,
    reviewedAt: null,
    reviewComment: null,
  }
}

function proposal(documentId: string, version: number, title: string, description: string, dueAt: string | null): ProposedFollowUp {
  return {
    id: id("PF"),
    documentId,
    version,
    title,
    description,
    dueAt,
    assignedTo: null,
    status: "pending_approval",
    createdTaskId: null,
    decidedBy: null,
    decidedAt: null,
    decisionComment: null,
  }
}

function parseLooseDate(value: string) {
  const parsed = Date.parse(value)
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString()
  return null
}

function uniqueTaskId(state: OsState) {
  let value = id("T")
  while (state.tasks.some((row) => row.id === value)) value = id("T")
  return value
}

function defaultAssignee(state: OsState, document: DocumentRecord) {
  const deal = state.deals.find((row) => row.id === document.dealId && row.clientId === document.clientId)
  const preferred = deal?.coordinatorId || deal?.vaId
  const person = preferred ? state.people.find((row) => row.id === preferred && row.clientId === document.clientId && row.role === "va") : null
  return person ?? state.people.find((row) => row.clientId === document.clientId && row.role === "va") ?? null
}

export function applyContractAnalysis(state: OsState, documentId: string, extraction: DocumentExtraction): { error?: string } {
  if (!hasPermission(state, "documents")) return { error: "The current sandbox role does not have documents permission in the active workspace configuration." }
  const actor = actorFor(state)
  const document = documentInWorkspace(state, documentId)
  if (!document) return { error: "Document is outside the selected client workspace." }
  if (document.status === "Missing" || document.version < 1) return { error: "A stored document is required before analysis." }

  const analysis = mockAnalyzeContract({ documentId: document.id, version: document.version, extraction })
  const intelligence = migrateContractIntelligence(document.intelligence)
  const previousQueue = (intelligence.reviewQueue ?? []).map((row) => (
    row.version === document.version ? row : { ...row, status: row.status === "pending_review" ? "superseded" as const : row.status }
  ))
  intelligence.analysisMode = "mock"
  intelligence.currentVersion = document.version
  intelligence.ocrRequired = extraction.ocrRequired
  intelligence.extractedText = extraction.text
  intelligence.extractedFields = analysis.fields
  intelligence.reviewQueue = [...analysis.findings, ...previousQueue.filter((row) => row.version !== document.version)]
  intelligence.proposedFollowUps = [
    ...analysis.proposals,
    ...(intelligence.proposedFollowUps ?? []).map((row) => row.status === "pending_approval" && row.version !== document.version ? { ...row, status: "superseded" as const } : row),
  ]
  intelligence.fields = analysis.fields.filter((row) => row.value).map((row) => ({ key: row.key, value: row.value ?? "", evidence: row.evidence }))
  intelligence.dates = analysis.fields.filter((row) => (row.key === "effectiveDate" || row.key === "closingDate") && row.value).map((row) => ({ label: row.label, value: row.value ?? "", evidence: row.evidence }))
  intelligence.contingencies = analysis.fields.filter((row) => row.key === "contingencies" && row.value).map((row) => ({ label: row.label, status: row.confidence, evidence: row.evidence }))
  intelligence.missingSignatures = analysis.findings.filter((row) => row.fieldKey === "signatureIndicators" && (row.confidence === "missing" || /missing|unsigned/i.test(row.originalValue ?? ""))).map((row) => ({ label: row.label, evidence: row.evidence }))
  intelligence.missingRequirements = analysis.findings.filter((row) => row.kind === "missing_information").map((row) => ({ label: row.label, evidence: row.evidence }))
  intelligence.findings = analysis.findings.map((row) => ({ label: row.label, evidence: row.evidence, verified: false }))
  intelligence.extractionStatus = analysis.extractionStatus
  intelligence.humanVerified = false
  intelligence.legalDisclaimer = CONTRACT_LEGAL_DISCLAIMER
  intelligence.lastAnalyzedAt = state.simulatedNow
  intelligence.lastAnalyzedVersion = document.version
  const run: ContractAnalysisRun = {
    id: id("AR"),
    documentId: document.id,
    version: document.version,
    mode: "mock",
    startedAt: state.simulatedNow,
    completedAt: state.simulatedNow,
    actorId: actor.id,
    extractionStatus: analysis.extractionStatus,
    ocrRequired: extraction.ocrRequired,
    unsupported: extraction.unsupported,
    legalDetermination: false,
    externalCalls: 0,
    paidAiCalls: 0,
    sourceText: extraction.text,
    notes: analysis.notes,
  }
  intelligence.analysisHistory = [run, ...(intelligence.analysisHistory ?? [])]
  document.intelligence = intelligence
  document.updatedAt = state.simulatedNow

  const reviewer = document.reviewerId
    ? state.people.find((row) => row.id === document.reviewerId)
    : state.people.find((row) => row.clientId === document.clientId && row.role === "client")
      ?? state.people.find((row) => row.clientId === document.clientId && row.role === "csm")
  if (reviewer) {
    notify(state, {
      clientId: document.clientId,
      userId: reviewer.id,
      role: reviewer.role,
      title: "Contract findings need review",
      body: `${document.id} version ${document.version} has mock analysis findings waiting for human review.`,
      priority: "High",
      actionRequired: true,
      href: "documents",
      relatedType: "document",
      relatedId: document.id,
      relatedDealId: document.dealId,
      dedupeKey: `contract-findings:${document.id}:${document.version}:${reviewer.id}`,
    })
  }
  activity(state, { clientId: document.clientId, dealId: document.dealId, actorId: actor.id, text: `${actor.name} ran mock contract analysis on ${document.id} version ${document.version}.` })
  evaluateWorkspaceNotifications(state, document.clientId)
  return {}
}

export function applyContractIntelligenceAction(state: OsState, action: OsAction, extraction?: DocumentExtraction): { error?: string } | null {
  const types = new Set(["analyzeDocument", "reviewContractFinding", "decideProposedFollowUp"])
  if (!types.has(action.type)) return null
  if (!hasPermission(state, "documents")) return { error: "The current sandbox role does not have documents permission in the active workspace configuration." }
  const actor = actorFor(state)

  if (action.type === "analyzeDocument") {
    if (!extraction) return { error: "This stored file must be analyzed through the authenticated document analysis route." }
    return applyContractAnalysis(state, action.documentId, extraction)
  }

  if (action.type === "reviewContractFinding") {
    const document = documentInWorkspace(state, action.documentId)
    if (!document) return { error: "Document is outside the selected client workspace." }
    const intelligence = migrateContractIntelligence(document.intelligence)
    const findingRow = (intelligence.reviewQueue ?? []).find((row) => row.id === action.findingId)
    if (!findingRow) return { error: "The selected finding was not found on this document." }
    if (findingRow.documentId !== document.id) return { error: "The finding does not belong to this document." }
    if (findingRow.version !== document.version) return { error: "This finding belongs to an earlier document version and needs re-analysis." }
    if (findingRow.status === "superseded") return { error: "This finding was superseded by a later document version." }
    if (findingRow.status === "needs_re_review" && intelligence.lastAnalyzedVersion !== document.version) {
      return { error: "A new document version requires re-analysis before findings can be reviewed." }
    }
    const comment = action.comment.trim()
    if (action.decision === "corrected") {
      const corrected = (action.correctedValue ?? "").trim()
      if (corrected.length < 1) return { error: "Enter the corrected value beside the finding." }
      if (corrected.length > 500) return { error: "Corrected values must be 500 characters or fewer." }
      findingRow.correctedValue = corrected
    }
    if ((action.decision === "rejected" || action.decision === "corrected") && comment.length < 8) {
      return { error: "Enter a review comment of at least 8 characters." }
    }
    findingRow.status = action.decision
    findingRow.reviewedBy = actor.id
    findingRow.reviewedAt = state.simulatedNow
    findingRow.reviewComment = comment || null
    const current = (intelligence.reviewQueue ?? []).filter((row) => row.version === document.version && row.kind !== "legal_disclaimer")
    intelligence.humanVerified = current.length > 0 && current.every((row) => row.status === "confirmed" || row.status === "corrected" || row.status === "rejected")
    if (intelligence.humanVerified) intelligence.extractionStatus = "verified"
    intelligence.findings = (intelligence.reviewQueue ?? []).map((row) => ({
      label: row.label,
      evidence: row.evidence,
      verified: row.status === "confirmed" || row.status === "corrected",
    }))
    document.intelligence = intelligence
    document.updatedAt = state.simulatedNow
    activity(state, { clientId: document.clientId, dealId: document.dealId, actorId: actor.id, text: `${actor.name} marked finding ${findingRow.id} on ${document.id} ${action.decision}.` })
    return {}
  }

  if (action.type === "decideProposedFollowUp") {
    if (state.perspective !== "client" && state.perspective !== "csm") {
      return { error: "Only an authorized Client or CSM can approve or reject a proposed follow-up task." }
    }
    if (!hasPermission(state, "approvals") && !hasPermission(state, "tasks")) {
      return { error: "The current sandbox role cannot approve proposed follow-up tasks in the active workspace configuration." }
    }
    const document = documentInWorkspace(state, action.documentId)
    if (!document) return { error: "Document is outside the selected client workspace." }
    const intelligence = migrateContractIntelligence(document.intelligence)
    const proposalRow = (intelligence.proposedFollowUps ?? []).find((row) => row.id === action.proposalId)
    if (!proposalRow) return { error: "The proposed follow-up was not found on this document." }
    if (proposalRow.documentId !== document.id || proposalRow.version !== document.version) {
      return { error: "This proposed follow-up belongs to a different document version and needs re-review." }
    }
    if (proposalRow.status !== "pending_approval") return { error: "This proposed follow-up is no longer waiting for approval." }
    const comment = action.comment.trim()
    if (action.decision === "rejected" && comment.length < 8) return { error: "Enter a review comment of at least 8 characters." }
    proposalRow.decidedBy = actor.id
    proposalRow.decidedAt = state.simulatedNow
    proposalRow.decisionComment = comment || null
    if (action.decision === "rejected") {
      proposalRow.status = "rejected"
      document.intelligence = intelligence
      activity(state, { clientId: document.clientId, dealId: document.dealId, actorId: actor.id, text: `${actor.name} rejected proposed follow-up ${proposalRow.id} on ${document.id}.` })
      return {}
    }
    if (!hasPermission(state, "tasks")) return { error: "The current sandbox role does not have tasks permission in the active workspace configuration." }
    const assignee = action.assignedTo
      ? state.people.find((row) => row.id === action.assignedTo && row.clientId === document.clientId && row.role === "va")
      : defaultAssignee(state, document)
    if (!assignee) return { error: "Select a VA in this workspace to assign the approved follow-up." }
    const dueAt = proposalRow.dueAt && !Number.isNaN(Date.parse(proposalRow.dueAt))
      ? proposalRow.dueAt
      : new Date(Date.parse(state.simulatedNow) + 3 * 36e5 * 24).toISOString()
    const task: Task = {
      id: uniqueTaskId(state),
      clientId: document.clientId,
      dealId: document.dealId,
      title: proposalRow.title,
      description: `${proposalRow.description} Source document ${document.id} version ${document.version}.`,
      assignedTo: assignee.id,
      createdBy: actor.id,
      priority: "High",
      dueAt,
      status: "Assigned",
      waitingOn: "VA",
      evidence: null,
      acknowledged: false,
      createdAt: state.simulatedNow,
    }
    state.tasks.unshift(task)
    proposalRow.status = "approved"
    proposalRow.assignedTo = assignee.id
    proposalRow.createdTaskId = task.id
    document.intelligence = intelligence
    notify(state, {
      clientId: task.clientId,
      userId: assignee.id,
      role: assignee.role,
      title: "New task assigned",
      body: `${task.id} ${task.title}`,
      priority: task.priority,
      actionRequired: true,
      href: "tasks",
      relatedType: "task",
      relatedId: task.id,
      relatedDealId: task.dealId,
      dedupeKey: `task-assigned:${task.id}:${assignee.id}`,
    })
    activity(state, { clientId: document.clientId, dealId: document.dealId, actorId: actor.id, text: `${actor.name} approved proposed follow-up ${proposalRow.id} and created ${task.id}.` })
    evaluateWorkspaceNotifications(state, document.clientId)
    return {}
  }

  return { error: "Unknown contract intelligence action." }
}

export function extractionFromPlainRecord(document: DocumentRecord): DocumentExtraction | null {
  if (document.fileKind === "legacy-text" || (!document.storageId && document.content)) {
    return { text: document.content ?? "", ocrRequired: false, unsupported: false, reason: null, kind: "legacy-text" }
  }
  if (document.fileKind === "image") {
    return { text: "", ocrRequired: true, unsupported: false, reason: "Image documents need OCR before contract fields can be extracted.", kind: "image" }
  }
  if (document.status === "Missing") {
    return { text: "", ocrRequired: false, unsupported: true, reason: "A stored document is required before analysis.", kind: document.fileKind ?? null }
  }
  return null
}
