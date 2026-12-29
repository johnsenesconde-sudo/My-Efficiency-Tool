import { actingPerson } from "./permissions.ts"
import type { Activity, Approval, DocumentRecord, OsState, Person, Task } from "./types.ts"

function latestDocumentComment(document: DocumentRecord) {
  const comments = document.comments ?? []
  const revision = [...comments].reverse().find((row) => row.kind === "revision")
  return revision?.text.trim() || null
}

export type CollaborationEntityType = "task" | "approval" | "deal" | "document" | "workspace" | "message"

export type CollaborationFeedback = {
  eventId: string
  workspaceId: string
  entityType: CollaborationEntityType
  entityId: string
  relatedTaskId: string | null
  relatedApprovalId: string | null
  relatedDealId: string | null
  actorId: string
  actorName: string
  recipientId: string | null
  actionType: string
  previousStatus: string | null
  resultingStatus: string | null
  message: string | null
  missingLegacyFeedback: boolean
  timestamp: string | null
  nextAction: string
  href: string
}

function actorFor(state: OsState): Person | null {
  return actingPerson(state)
}

function personName(state: OsState, personId: string | null) {
  if (!personId) return "Unknown"
  return state.people.find((row) => row.id === personId)?.name ?? personId
}

function workspaceVaIds(state: OsState, clientId = state.selectedClientId) {
  return new Set(state.people.filter((person) => person.clientId === clientId && person.role === "va").map((person) => person.id))
}

export function canViewTaskCollaboration(state: OsState, task: Task) {
  if (task.clientId !== state.selectedClientId) return false
  const actor = actorFor(state)
  if (!actor || actor.clientId !== task.clientId) return false
  if (state.perspective === "csm" || state.perspective === "client") return true
  if (state.perspective === "va") {
    if (state.actingPersonId) return task.assignedTo === actor.id
    return workspaceVaIds(state, task.clientId).has(task.assignedTo)
  }
  return false
}

export function approvalsForTask(state: OsState, taskId: string, clientId = state.selectedClientId) {
  return state.approvals
    .filter((row) => row.clientId === clientId && row.taskId === taskId)
    .slice()
    .sort((left, right) => right.version - left.version || Date.parse(right.decidedAt ?? right.submittedAt) - Date.parse(left.decidedAt ?? left.submittedAt))
}

function latestComment(approval: Approval) {
  const comments = approval.comments.map((row) => row.trim()).filter(Boolean)
  return comments.at(-1) ?? null
}

function submissionText(approval: Approval | null, task: Task) {
  return (approval?.submission || task.evidence || "").trim() || null
}

function nextActionForTask(state: OsState, task: Task, approval: Approval | null) {
  if (task.status === "Revision Required") {
    return state.perspective === "va" ? "Update the evidence and resubmit." : "Wait for the VA to update the evidence and resubmit."
  }
  if (task.status === "Submitted for Review") {
    return state.perspective === "va" ? "Wait for the authorized reviewer." : "Review the VA submission and approve or request a revision."
  }
  if (task.status === "Blocked") return "Clear the blocker before continuing."
  if (task.status === "Assigned" || task.status === "Not Started" || task.status === "Awaiting VA") return "Acknowledge, start, and complete the assigned work."
  if (task.status === "In Progress") return "Finish the work and submit it for review."
  if (approval?.status === "Approved" || task.status === "Completed") return "No further revision action is required."
  if (approval?.status === "Rejected" || task.status === "Cancelled") return "No further work is required on this cancelled task."
  return "Review the latest task status."
}

function submissionFromApproval(state: OsState, task: Task, approval: Approval): CollaborationFeedback {
  const message = submissionText(approval, task)
  return {
    eventId: `${approval.id}:submitted`,
    workspaceId: approval.clientId,
    entityType: "approval",
    entityId: approval.id,
    relatedTaskId: task.id,
    relatedApprovalId: approval.id,
    relatedDealId: approval.dealId || task.dealId,
    actorId: approval.submittedBy,
    actorName: personName(state, approval.submittedBy),
    recipientId: approval.approverId,
    actionType: "task_submitted",
    previousStatus: "In Progress",
    resultingStatus: "Submitted for Review",
    message,
    missingLegacyFeedback: !message,
    timestamp: approval.submittedAt,
    nextAction: nextActionForTask(state, task, approval),
    href: "tasks",
  }
}

function feedbackFromApproval(state: OsState, task: Task, approval: Approval): CollaborationFeedback {
  if (approval.status === "Pending Review" || approval.status === "Draft") {
    return submissionFromApproval(state, task, approval)
  }
  const comment = latestComment(approval)
  return {
    eventId: approval.id,
    workspaceId: approval.clientId,
    entityType: "approval",
    entityId: approval.id,
    relatedTaskId: task.id,
    relatedApprovalId: approval.id,
    relatedDealId: approval.dealId || task.dealId,
    actorId: approval.approverId,
    actorName: personName(state, approval.approverId),
    recipientId: task.assignedTo,
    actionType: approval.status === "Revision Requested" ? "revision_requested" : approval.status === "Approved" ? "approval_granted" : approval.status === "Rejected" ? "approval_rejected" : "approval_updated",
    previousStatus: "Submitted for Review",
    resultingStatus: approval.status === "Revision Requested" ? "Revision Required" : approval.status === "Approved" ? "Completed" : approval.status === "Rejected" ? "Cancelled" : task.status,
    message: comment,
    missingLegacyFeedback: !comment,
    timestamp: approval.decidedAt ?? approval.submittedAt,
    nextAction: nextActionForTask(state, task, approval),
    href: "tasks",
  }
}

function legacySubmissionFeedback(state: OsState, task: Task): CollaborationFeedback | null {
  const message = task.evidence?.trim() || null
  if (!message && task.status !== "Submitted for Review") return null
  return {
    eventId: `submission:${task.id}`,
    workspaceId: task.clientId,
    entityType: "task",
    entityId: task.id,
    relatedTaskId: task.id,
    relatedApprovalId: null,
    relatedDealId: task.dealId,
    actorId: task.assignedTo,
    actorName: personName(state, task.assignedTo),
    recipientId: task.createdBy,
    actionType: "task_submitted",
    previousStatus: "In Progress",
    resultingStatus: task.status,
    message,
    missingLegacyFeedback: !message,
    timestamp: null,
    nextAction: nextActionForTask(state, task, null),
    href: "tasks",
  }
}

export function latestVaSubmission(state: OsState, task: Task): CollaborationFeedback | null {
  if (!canViewTaskCollaboration(state, task)) return null
  const latest = approvalsForTask(state, task.id, task.clientId)[0] ?? null
  if (latest) return submissionFromApproval(state, task, latest)
  return legacySubmissionFeedback(state, task)
}

export function latestRevisionFeedback(state: OsState, task: Task): CollaborationFeedback | null {
  if (!canViewTaskCollaboration(state, task)) return null
  if (task.status !== "Revision Required") return null
  const revision = approvalsForTask(state, task.id, task.clientId).find((row) => row.status === "Revision Requested") ?? null
  if (revision) return feedbackFromApproval(state, task, revision)
  return {
    eventId: `legacy:${task.id}`,
    workspaceId: task.clientId,
    entityType: "task",
    entityId: task.id,
    relatedTaskId: task.id,
    relatedApprovalId: null,
    relatedDealId: task.dealId,
    actorId: task.createdBy,
    actorName: personName(state, task.createdBy),
    recipientId: task.assignedTo,
    actionType: "revision_requested",
    previousStatus: "Submitted for Review",
    resultingStatus: "Revision Required",
    message: null,
    missingLegacyFeedback: true,
    timestamp: null,
    nextAction: "Update the evidence and resubmit.",
    href: "tasks",
  }
}

export function latestDecisionFeedback(state: OsState, task: Task): CollaborationFeedback | null {
  if (!canViewTaskCollaboration(state, task)) return null
  const decided = approvalsForTask(state, task.id, task.clientId).find((row) => row.status === "Approved" || row.status === "Rejected" || row.status === "Revision Requested") ?? null
  return decided ? feedbackFromApproval(state, task, decided) : latestRevisionFeedback(state, task)
}

export function taskFeedbackHistory(state: OsState, task: Task): CollaborationFeedback[] {
  if (!canViewTaskCollaboration(state, task)) return []
  const rows: CollaborationFeedback[] = []
  for (const approval of approvalsForTask(state, task.id, task.clientId)) {
    if (approval.status !== "Pending Review" && approval.status !== "Draft") {
      rows.push(feedbackFromApproval(state, task, approval))
    }
    rows.push(submissionFromApproval(state, task, approval))
  }
  if (rows.length === 0) {
    const legacy = legacySubmissionFeedback(state, task)
    if (legacy) rows.push(legacy)
  }
  if (task.status === "Revision Required" && !rows.some((row) => row.actionType === "revision_requested")) {
    const legacy = latestRevisionFeedback(state, task)
    if (legacy) rows.push(legacy)
  }
  return rows
}

export type OverviewQueueRow = {
  id: string
  title: string
  meta: string
  tone: "ok" | "warn" | "bad"
  dealId: string | null
}

export function overviewTaskMeta(state: OsState, task: Task, now = Date.parse(state.simulatedNow)) {
  const overdue = Date.parse(task.dueAt) < now && task.status !== "Completed"
  const submission = latestVaSubmission(state, task)
  const revision = latestRevisionFeedback(state, task)
  const parts: string[] = [task.status]
  if (revision) parts.push(revision.message ?? "Revision feedback was not recorded.")
  else if (task.status === "Submitted for Review" || task.status === "Completed") {
    parts.push(submission?.message ?? "VA submission comment was not recorded.")
  } else {
    parts.push(task.priority)
    parts.push(`due ${task.dueAt.slice(0, 10)}`)
  }
  if (overdue) parts.push("Overdue")
  return parts.join(" · ")
}

export function overviewTaskRow(state: OsState, task: Task, now = Date.parse(state.simulatedNow)): OverviewQueueRow {
  const overdue = Date.parse(task.dueAt) < now && task.status !== "Completed"
  return {
    id: task.id,
    title: `${task.id} ${task.title}`,
    meta: overviewTaskMeta(state, task, now),
    tone: task.status === "Blocked" || overdue ? "bad" : "warn",
    dealId: task.dealId,
  }
}

export function overviewReviewRow(state: OsState, review: { task: Task; approvalId: string; blockedReason: string | null; submission: string }): OverviewQueueRow {
  const submission = latestVaSubmission(state, review.task)
  const comment = submission?.message || review.submission.trim() || null
  return {
    id: review.approvalId,
    title: `${review.task.id} ${review.task.title}`,
    meta: review.blockedReason ?? `${review.task.dealId ?? "No linked deal"} · Pending Review · ${comment ?? "VA submission comment was not recorded."}`,
    tone: review.blockedReason ? "bad" : "warn",
    dealId: review.task.dealId,
  }
}

export function currentTaskCollaboration(state: OsState, task: Task) {
  return {
    submission: latestVaSubmission(state, task),
    revision: latestRevisionFeedback(state, task),
    decision: latestDecisionFeedback(state, task),
    history: taskFeedbackHistory(state, task),
    nextAction: nextActionForTask(state, task, approvalsForTask(state, task.id, task.clientId)[0] ?? null),
  }
}

export function taskActivityHistory(state: OsState, task: Task): Activity[] {
  if (!canViewTaskCollaboration(state, task)) return []
  return state.activities.filter((row) => row.clientId === task.clientId && row.taskId === task.id)
}

export function visibleRevisionTasks(state: OsState) {
  return state.tasks.filter((task) => task.clientId === state.selectedClientId && task.status === "Revision Required" && canViewTaskCollaboration(state, task))
}

export function clientOutstandingTasks(state: OsState) {
  return state.tasks.filter((task) =>
    task.clientId === state.selectedClientId
    && task.status !== "Completed"
    && task.status !== "Cancelled"
    && canViewTaskCollaboration(state, task)
    && (task.waitingOn === "Client" || task.status === "Submitted for Review"),
  )
}

export function submittedTasksWaitingOnCsm(state: OsState) {
  return state.tasks.filter((task) =>
    task.clientId === state.selectedClientId
    && task.status === "Submitted for Review"
    && task.waitingOn === "CSM"
    && canViewTaskCollaboration(state, task),
  )
}

export function blockedTaskFeedback(state: OsState, task: Task): CollaborationFeedback | null {
  if (!canViewTaskCollaboration(state, task) || task.status !== "Blocked") return null
  const deal = task.dealId ? state.deals.find((row) => row.id === task.dealId && row.clientId === task.clientId) : null
  const message = deal?.blockedReason?.trim() || task.description.trim() || null
  return {
    eventId: `blocked:${task.id}`,
    workspaceId: task.clientId,
    entityType: "task",
    entityId: task.id,
    relatedTaskId: task.id,
    relatedApprovalId: null,
    relatedDealId: task.dealId,
    actorId: task.createdBy,
    actorName: personName(state, task.createdBy),
    recipientId: task.assignedTo,
    actionType: "task_blocked",
    previousStatus: null,
    resultingStatus: "Blocked",
    message,
    missingLegacyFeedback: !message,
    timestamp: task.createdAt,
    nextAction: nextActionForTask(state, task, null),
    href: "tasks",
  }
}

export function documentReviewFeedback(state: OsState, document: DocumentRecord): CollaborationFeedback | null {
  if (document.clientId !== state.selectedClientId) return null
  const actor = actorFor(state)
  if (!actor || actor.clientId !== document.clientId) return null
  if (document.status !== "Revision Required" && document.status !== "In Review" && document.status !== "Missing") return null
  return {
    eventId: document.id,
    workspaceId: document.clientId,
    entityType: "document",
    entityId: document.id,
    relatedTaskId: null,
    relatedApprovalId: null,
    relatedDealId: document.dealId,
    actorId: document.uploadedBy ?? actor.id,
    actorName: personName(state, document.uploadedBy),
    recipientId: actor.id,
    actionType: document.status === "Revision Required" ? "document_revision_required" : document.status === "Missing" ? "document_missing" : "document_in_review",
    previousStatus: null,
    resultingStatus: document.status,
    message: latestDocumentComment(document),
    missingLegacyFeedback: document.status === "Revision Required" && !latestDocumentComment(document),
    timestamp: document.updatedAt,
    nextAction: document.status === "Missing" ? "Upload the missing document." : document.status === "Revision Required" ? "Correct the document and upload a new version." : "Wait for document review.",
    href: "documents",
  }
}

export function workspaceReviewFeedback(state: OsState, clientId = state.selectedClientId): CollaborationFeedback | null {
  if (clientId !== state.selectedClientId) return null
  const actor = actorFor(state)
  const config = state.workspaceConfigs.find((row) => row.clientId === clientId)
  if (!actor || actor.clientId !== clientId || !config) return null
  if (config.status !== "Under Review" && config.status !== "Approved") return null
  const latest = config.changeHistory[0] ?? null
  return {
    eventId: latest?.id ?? `config:${clientId}:${config.version}`,
    workspaceId: clientId,
    entityType: "workspace",
    entityId: clientId,
    relatedTaskId: null,
    relatedApprovalId: null,
    relatedDealId: null,
    actorId: latest?.actorId ?? actor.id,
    actorName: personName(state, latest?.actorId ?? actor.id),
    recipientId: actor.id,
    actionType: config.status === "Under Review" ? "workspace_submitted_for_review" : "workspace_approved",
    previousStatus: null,
    resultingStatus: config.status,
    message: latest?.text ?? null,
    missingLegacyFeedback: !latest?.text,
    timestamp: latest?.at ?? null,
    nextAction: config.status === "Under Review" ? "Approve the configuration or return it to draft by editing." : "Publish the approved configuration.",
    href: "workspaces",
  }
}

export function assignmentFeedback(state: OsState, task: Task): CollaborationFeedback | null {
  if (!canViewTaskCollaboration(state, task)) return null
  return {
    eventId: `assigned:${task.id}:${task.assignedTo}`,
    workspaceId: task.clientId,
    entityType: "task",
    entityId: task.id,
    relatedTaskId: task.id,
    relatedApprovalId: null,
    relatedDealId: task.dealId,
    actorId: task.createdBy,
    actorName: personName(state, task.createdBy),
    recipientId: task.assignedTo,
    actionType: "task_assigned",
    previousStatus: null,
    resultingStatus: task.status,
    message: task.description,
    missingLegacyFeedback: !task.description.trim(),
    timestamp: task.createdAt,
    nextAction: nextActionForTask(state, task, null),
    href: "tasks",
  }
}
