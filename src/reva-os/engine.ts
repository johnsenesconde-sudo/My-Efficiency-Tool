import { seedOsState } from "./seed.ts"
import type { Activity, Approval, DocumentExtraction, Notification, OsAction, OsState, Person, Role, ScenarioResult, Task } from "./types.ts"
import { canViewTaskCollaboration } from "./collaboration.ts"
import { actingPerson, hasPermission, mismatchedWorkspaceAction, workspaceMember } from "./permissions.ts"
import { navigationContextFromAccess, visibleRevaPages } from "../accounts/navigation.ts"
import { roleProductCeiling } from "../accounts/roles.ts"
import { evaluateWorkspaceNotifications, notificationBelongsToActor } from "./notifications.ts"
import { applyDocumentAction } from "./document-center.ts"
import { applyLeadAction } from "./lead-actions.ts"
import { applyWorkspaceAction, publishedWorkspaceConfig } from "./workspace-config.ts"
import { evaluateStageTransition, type StageTransitionEvaluation } from "./workflow.ts"

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function id(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`
}

export function actorFor(state: OsState): Person {
  const match = actingPerson(state)
  if (!match) throw new Error("No sandbox person exists for this client and perspective.")
  return match
}

export function scoped(state: OsState, clientId = state.selectedClientId) {
  return {
    leads: state.leads.filter((row) => row.clientId === clientId),
    contacts: (state.contacts ?? []).filter((row) => row.clientId === clientId),
    properties: (state.properties ?? []).filter((row) => row.clientId === clientId),
    opportunities: (state.opportunities ?? []).filter((row) => row.clientId === clientId),
    campaigns: (state.campaigns ?? []).filter((row) => row.clientId === clientId),
    leadSources: (state.leadSources ?? []).filter((row) => row.clientId === clientId),
    discoveryRuns: (state.discoveryRuns ?? []).filter((row) => row.clientId === clientId),
    discoverySchedules: (state.discoverySchedules ?? []).filter((row) => row.clientId === clientId),
    datasetImports: (state.datasetImports ?? []).filter((row) => row.clientId === clientId),
    deals: state.deals.filter((row) => row.clientId === clientId),
    tasks: state.tasks.filter((row) => row.clientId === clientId),
    messages: state.messages.filter((row) => row.clientId === clientId && (state.perspective === "csm" || !row.internal)),
    documents: state.documents.filter((row) => row.clientId === clientId),
    approvals: state.approvals.filter((row) => row.clientId === clientId),
    notifications: state.notifications.filter((row) => row.clientId === clientId && notificationVisibleToActor(state, row)),
    activities: state.activities.filter((row) => row.clientId === clientId),
    people: state.people.filter((row) => row.clientId === clientId),
    config: state.configs.find((row) => row.clientId === clientId) ?? null,
    workspaceConfig: state.workspaceConfigs.find((row) => row.clientId === clientId) ?? null,
    publishedConfig: publishedWorkspaceConfig(state, clientId),
  }
}

export function metrics(state: OsState, clientId = state.selectedClientId) {
  const data = scoped({ ...state, perspective: "csm" }, clientId)
  const now = Date.parse(state.simulatedNow)
  return {
    activeLeads: data.leads.filter((row) => !["Closed", "Lost", "Disqualified", "Cancelled"].includes(row.stage)).length,
    qualifiedLeads: data.leads.filter((row) => row.qualified).length,
    evaluating: data.deals.filter((row) => row.stage === "Under Evaluation").length,
    underContract: data.deals.filter((row) => ["Under Contract", "Due Diligence", "Title and Escrow", "Closing Scheduled"].includes(row.stage)).length,
    closed: data.deals.filter((row) => row.stage === "Closed").length,
    pendingApprovals: pendingTaskReviews({ ...state, selectedClientId: clientId, perspective: "csm" }, clientId).filter((row) => !row.blockedReason).length,
    overdueTasks: data.tasks.filter((row) => row.status !== "Completed" && row.status !== "Cancelled" && Date.parse(row.dueAt) < now).length,
    activeAutomations: state.automations.filter((row) => row.implemented).length,
    automationFailures: state.automations.filter((row) => row.implemented && /not verified|failed/i.test(row.testingStatus)).length,
    pendingDocuments: data.documents.filter((row) => row.status === "Missing" || row.status === "In Review").length,
    blockedTransactions: data.deals.filter((row) => row.blocked).length,
  }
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

function activity(state: OsState, input: Omit<Activity, "id" | "createdAt">) {
  state.activities.unshift({ ...input, id: id("A"), createdAt: state.simulatedNow })
}

function person(state: OsState, personId: string) {
  return state.people.find((row) => row.id === personId)
}

export function eligibleTaskAssignees(state: OsState, clientId = state.selectedClientId) {
  return state.people.filter((row) => row.clientId === clientId && row.role === "va")
}

export type TaskReviewItem = {
  task: Task
  approval: Approval | null
  approvalId: string
  reviewerId: string | null
  blockedReason: string | null
  submission: string
}

function isReviewerRole(role: Role) {
  return role === "client" || role === "csm"
}

function workspacePerson(state: OsState, personId: string, clientId: string) {
  return state.people.find((row) => row.id === personId && row.clientId === clientId) ?? null
}

function eligibleReviewer(state: OsState, task: Task, person: Person | null) {
  if (!person || person.clientId !== task.clientId || !isReviewerRole(person.role)) return false
  const assignee = workspacePerson(state, task.assignedTo, task.clientId)
  if (assignee?.role === "va" && person.id === assignee.id) return false
  return true
}

export function resolveTaskReviewer(state: OsState, task: Task): { reviewer: Person | null; reason: string | null } {
  const creator = workspacePerson(state, task.createdBy, task.clientId)
  if (eligibleReviewer(state, task, creator)) {
    return { reviewer: creator, reason: null }
  }
  const pending = state.approvals.find((row) => row.clientId === task.clientId && row.taskId === task.id && row.status === "Pending Review")
  if (pending) {
    const persisted = workspacePerson(state, pending.approverId, task.clientId)
    if (eligibleReviewer(state, task, persisted)) {
      return { reviewer: persisted, reason: null }
    }
  }
  const assignee = workspacePerson(state, task.assignedTo, task.clientId)
  const matrix = state.workspaceConfigs.find((row) => row.clientId === task.clientId)?.approvalMatrix ?? []
  const matching = matrix.find((rule) => !assignee || rule.requestingRoles.includes(assignee.teamRole) || rule.requestingRoles.includes("va")) ?? matrix[0]
  if (matching) {
    const matrixReviewer = state.people.find((row) =>
      row.clientId === task.clientId
      && matching.approvingRoles.includes(row.teamRole)
      && eligibleReviewer(state, task, row)
    )
    if (matrixReviewer) return { reviewer: matrixReviewer, reason: null }
  }
  const client = state.people.find((row) => row.clientId === task.clientId && row.role === "client") ?? null
  if (eligibleReviewer(state, task, client)) return { reviewer: client, reason: null }
  return { reviewer: null, reason: "No authorized reviewer could be determined for this task in the selected workspace." }
}

export function pendingTaskReviews(state: OsState, clientId = state.selectedClientId): TaskReviewItem[] {
  return state.tasks
    .filter((task) => task.clientId === clientId && task.status === "Submitted for Review")
    .map((task) => {
      const approval = state.approvals.find((row) => row.clientId === clientId && row.taskId === task.id && row.status === "Pending Review") ?? null
      const resolved = resolveTaskReviewer(state, task)
      return {
        task,
        approval,
        approvalId: approval?.id ?? `derived:${task.id}`,
        reviewerId: resolved.reviewer?.id ?? null,
        blockedReason: resolved.reviewer ? null : resolved.reason,
        submission: approval?.submission || task.evidence || "",
      }
    })
}

function notificationVisibleToActor(state: OsState, row: { role: Role; userId: string }) {
  return notificationBelongsToActor(state, row)
}

export function visibleTaskReviews(state: OsState) {
  const actor = actorFor(state)
  const rows = pendingTaskReviews(state)
  if (state.perspective === "va") {
    if (state.actingPersonId) return rows.filter((row) => row.task.assignedTo === actor.id)
    const vaIds = new Set(eligibleTaskAssignees(state).map((row) => row.id))
    return rows.filter((row) => vaIds.has(row.task.assignedTo))
  }
  return rows.filter((row) => row.reviewerId === actor.id || Boolean(row.blockedReason))
}

export function workspaceVisiblePendingReviews(state: OsState) {
  return pendingTaskReviews(state).filter((row) => canViewTaskCollaboration(state, row.task))
}

export function actorCanDecideReview(state: OsState, review: TaskReviewItem) {
  if (state.perspective !== "client" && state.perspective !== "csm") return false
  if (!hasPermission(state, "approvals")) return false
  if (review.blockedReason || !review.reviewerId) return false
  const actor = actorFor(state)
  if (actor.clientId !== review.task.clientId || actor.id !== review.reviewerId) return false
  const assignee = workspacePerson(state, review.task.assignedTo, review.task.clientId)
  if (assignee?.role === "va" && actor.id === assignee.id) return false
  if (review.approval && actor.id === review.approval.submittedBy) return false
  return review.task.status === "Submitted for Review"
}

export function reviewDeniedReason(state: OsState, review: TaskReviewItem) {
  if (actorCanDecideReview(state, review)) return null
  if (state.perspective === "va") return "A VA cannot approve or request a revision."
  if (state.perspective !== "client" && state.perspective !== "csm") {
    return "Only an authorized Client or CSM reviewer can approve or request revisions."
  }
  if (!hasPermission(state, "approvals")) {
    return "The current role does not have approvals permission in the active workspace configuration."
  }
  if (review.blockedReason) return review.blockedReason
  if (review.task.status !== "Submitted for Review") return "This task is not waiting for review."
  const reviewer = review.reviewerId ? workspacePerson(state, review.reviewerId, review.task.clientId) : null
  if (reviewer) {
    return `Only the designated reviewer, ${reviewer.name}, can approve or request a revision for this submission.`
  }
  return "This reviewer is not authorized to decide the selected submission."
}

function uniqueApprovalId(state: OsState) {
  let value = id("AP")
  while (state.approvals.some((row) => row.id === value)) value = id("AP")
  return value
}

function materializeTaskReview(state: OsState, task: Task, submittedBy: string) {
  const existing = state.approvals.find((row) => row.clientId === task.clientId && row.taskId === task.id && row.status === "Pending Review")
  if (existing) return existing
  const resolved = resolveTaskReviewer(state, task)
  if (!resolved.reviewer) return null
  const previous = state.approvals.filter((row) => row.taskId === task.id)
  const approval: Approval = {
    id: uniqueApprovalId(state),
    clientId: task.clientId,
    dealId: task.dealId ?? "",
    taskId: task.id,
    type: "Task review",
    submittedBy,
    approverId: resolved.reviewer.id,
    version: previous.reduce((max, row) => Math.max(max, row.version), 0) + 1,
    submission: task.evidence ?? "",
    status: "Pending Review",
    submittedAt: state.simulatedNow,
    decidedAt: null,
    comments: [],
  }
  state.approvals.unshift(approval)
  return approval
}

function notifyReviewer(state: OsState, task: Task, approval: Approval, reviewer: Person) {
  notify(state, {
    clientId: task.clientId,
    userId: reviewer.id,
    role: reviewer.role,
    title: "VA submitted completed work",
    body: `${task.id} ${task.title} is ready for review.${approval.submission.trim() ? ` ${approval.submission.trim()}` : ""}`,
    priority: "High",
    actionRequired: true,
    href: "tasks",
    dedupeKey: `approval-pending:${approval.id}:${reviewer.id}`,
  })
}

function uniqueTaskId(state: OsState) {
  let value = id("T")
  while (state.tasks.some((row) => row.id === value)) value = id("T")
  return value
}

function canAssignTasks(perspective: Role) {
  return perspective === "client" || perspective === "csm"
}

function resolveNotifications(state: OsState, prefix: string) {
  for (const row of state.notifications) {
    if (row.dedupeKey.startsWith(prefix)) row.resolved = true
  }
}

function processEscalations(state: OsState) {
  const config = state.configs.find((row) => row.clientId === state.selectedClientId)
  if (!config) return
  const now = Date.parse(state.simulatedNow)
  for (const approval of state.approvals.filter((row) => row.clientId === state.selectedClientId && row.status === "Pending Review")) {
    const elapsedHours = (now - Date.parse(approval.submittedAt)) / 36e5
    const csm = state.people.find((row) => row.clientId === approval.clientId && row.role === "csm")
    const approver = person(state, approval.approverId)
    if (!csm || !approver) continue
    const steps = [
      { hours: config.escalationHours.firstReminder, kind: "first-reminder", user: approver, title: "Approval reminder" },
      { hours: config.escalationHours.secondReminder, kind: "second-reminder", user: approver, title: "Second approval reminder" },
      { hours: config.escalationHours.csm, kind: "csm-escalation", user: csm, title: "Approval overdue" },
      { hours: config.escalationHours.unresolved, kind: "unresolved", user: csm, title: "Unresolved operational dependency" },
    ]
    for (const step of steps) {
      if (elapsedHours < step.hours) continue
      const key = `${step.kind}:${approval.id}:${step.user.id}`
      if (state.reminderLog.some((row) => row.approvalId === approval.id && row.kind === step.kind)) continue
      state.reminderLog.push({ id: id("R"), approvalId: approval.id, kind: step.kind, createdAt: state.simulatedNow })
      notify(state, {
        clientId: approval.clientId,
        userId: step.user.id,
        role: step.user.role,
        title: step.title,
        body: `${approval.id} has been pending for ${Math.floor(elapsedHours)} simulated hours.`,
        priority: "Urgent",
        actionRequired: true,
        href: "approvals",
        dedupeKey: key,
      })
    }
  }
}

function canSeeDeal(state: OsState, dealId: string) {
  const deal = state.deals.find((row) => row.id === dealId)
  return Boolean(deal && deal.clientId === state.selectedClientId)
}

export function isolateRecord(_state: OsState, clientId: string, recordClientId: string) {
  return clientId === recordClientId
}

export function applyAction(current: OsState, action: OsAction): { state: OsState; error?: string; scenario?: ScenarioResult; validation?: StageTransitionEvaluation } {
  if (action.type === "resetSandbox") {
    if (!action.confirm) return { state: current, error: "Reset requires confirmation." }
    return { state: seedOsState() }
  }
  if (mismatchedWorkspaceAction(current.selectedClientId, action as OsAction & { clientId?: string })) {
    return { state: current, error: "Cross-client workspace access rejected." }
  }
  if (current.accessAccountId && (!current.actingPersonId || current.identityMappingStatus === "ambiguous" || current.identityMappingStatus === "unmapped")) {
    return { state: current, error: current.identityMappingReason || "This account is not mapped to a workspace person." }
  }
  const workspace = applyWorkspaceAction(current, action)
  if (workspace) return workspace
  const state = clone(current)
  try {
    if (state.accessAccountId && (!state.actingPersonId || state.identityMappingStatus === "ambiguous" || state.identityMappingStatus === "unmapped")) {
      return { state: current, error: state.identityMappingReason || "This account is not mapped to a workspace person." }
    }
    const actor = actorFor(state)
    if (!workspaceMember(state, state.selectedClientId)) return { state: current, error: "The acting user is outside the selected client workspace." }
    if (action.type === "setPerspective") {
      state.perspective = action.perspective
      return { state }
    }
    if (action.type === "setClient") {
      const client = state.clients.find((row) => row.id === action.clientId)
      if (!client) return { state: current, error: "Unknown client workspace." }
      if (client.archived) return { state: current, error: "This workspace is archived." }
      if (!workspaceMember({ ...state, selectedClientId: action.clientId }, action.clientId, state.perspective)) {
        return { state: current, error: "The acting user is outside the selected client workspace." }
      }
      state.selectedClientId = action.clientId
      return { state }
    }
    if (action.type === "setAutomationMode") {
      state.automationMode = action.mode
      return { state }
    }
    if (action.type === "createTask") {
      if (!canAssignTasks(state.perspective)) return { state: current, error: "Only the client or CSM perspective can assign a task in this sandbox." }
      if (actor.clientId !== state.selectedClientId) return { state: current, error: "The acting user is outside the selected client workspace." }
      if (!hasPermission(state, "tasks")) return { state: current, error: "The current sandbox role does not have tasks permission in the active workspace configuration." }
      const title = action.title.trim()
      const description = action.description.trim()
      const dealId = action.dealId?.trim() ? action.dealId.trim() : null
      const dueAt = action.dueAt.trim()
      if (!title) return { state: current, error: "Task title is required." }
      if (!description) return { state: current, error: "Task description is required." }
      if (!action.assignedTo.trim()) return { state: current, error: "Select a VA in this workspace to assign the task." }
      if (!dueAt || Number.isNaN(Date.parse(dueAt))) return { state: current, error: "A valid task deadline is required." }
      if (!["Low", "Medium", "High", "Urgent"].includes(action.priority)) return { state: current, error: "Task priority is required." }
      if (dealId && !canSeeDeal(state, dealId)) return { state: current, error: "Deal is outside the selected client workspace." }
      const assignee = person(state, action.assignedTo)
      if (!assignee || assignee.clientId !== state.selectedClientId) return { state: current, error: "Assignee is outside the selected client workspace." }
      if (assignee.role !== "va") return { state: current, error: "Tasks can only be assigned to a VA in the selected workspace." }
      const duplicate = state.tasks.find((row) =>
        row.clientId === state.selectedClientId
        && row.title === title
        && row.description === description
        && row.dealId === dealId
        && row.assignedTo === assignee.id
        && row.createdBy === actor.id
        && row.priority === action.priority
        && row.dueAt === dueAt
        && row.status === "Assigned"
        && !row.acknowledged
      )
      if (duplicate) return { state: current, error: `This task was already created as ${duplicate.id}.` }
      const task: Task = {
        id: uniqueTaskId(state),
        clientId: state.selectedClientId,
        dealId,
        title,
        description,
        assignedTo: assignee.id,
        createdBy: actor.id,
        priority: action.priority,
        dueAt,
        status: "Assigned",
        waitingOn: "VA",
        evidence: null,
        acknowledged: false,
        createdAt: state.simulatedNow,
      }
      state.tasks.unshift(task)
      notify(state, {
        clientId: task.clientId,
        userId: assignee.id,
        role: assignee.role,
        title: "New task assigned",
        body: `${task.id} ${task.title}`,
        priority: task.priority,
        actionRequired: true,
        href: "tasks",
        dedupeKey: `task-assigned:${task.id}:${assignee.id}`,
      })
      activity(state, { clientId: task.clientId, dealId: task.dealId, taskId: task.id, actorId: actor.id, text: `${actor.name} assigned ${task.id} to ${assignee.name}.` })
      return { state }
    }
    if (action.type === "acknowledgeTask" || action.type === "startTask" || action.type === "submitTask") {
      const task = state.tasks.find((row) => row.id === action.taskId)
      if (!task || task.clientId !== state.selectedClientId) return { state: current, error: "Task is outside the selected client workspace." }
      if (!hasPermission(state, "tasks")) return { state: current, error: "The current sandbox role does not have tasks permission in the active workspace configuration." }
      const assignee = person(state, task.assignedTo)
      if (state.perspective === "va" && assignee?.role !== "va") {
        return { state: current, error: "This task is not assigned to a VA in the selected workspace." }
      }
      if (state.accessAccountId && state.perspective === "va" && task.assignedTo !== actor.id) {
        return { state: current, error: "This task is assigned to a different VA." }
      }
      if (action.type === "acknowledgeTask") {
        if (task.acknowledged) return { state }
        task.acknowledged = true
        activity(state, { clientId: task.clientId, dealId: task.dealId, taskId: task.id, actorId: actor.id, text: `${actor.name} acknowledged ${task.id}.` })
      }
      if (action.type === "startTask") {
        if (!["Not Started", "Assigned", "Revision Required", "Awaiting VA"].includes(task.status)) {
          return { state: current, error: "This task cannot be started from its current status." }
        }
        task.status = "In Progress"
        task.waitingOn = "VA"
        activity(state, { clientId: task.clientId, dealId: task.dealId, taskId: task.id, actorId: actor.id, text: `${actor.name} started ${task.id}.` })
      }
      if (action.type === "submitTask") {
        if (state.perspective !== "va") return { state: current, error: "Only the VA perspective can submit completed work." }
        if (!["Not Started", "Assigned", "In Progress", "Revision Required", "Awaiting VA"].includes(task.status)) {
          return { state: current, error: "This task cannot be submitted from its current status." }
        }
        const evidence = action.evidence.trim()
        if (!evidence) return { state: current, error: "Submission evidence is required." }
        if (state.approvals.some((row) => row.taskId === task.id && row.status === "Pending Review")) {
          return { state: current, error: "This task is already waiting for review." }
        }
        task.status = "Submitted for Review"
        task.evidence = evidence
        const resolved = resolveTaskReviewer(state, task)
        if (!resolved.reviewer) {
          task.waitingOn = null
          activity(state, { clientId: task.clientId, dealId: task.dealId, taskId: task.id, actorId: actor.id, text: `${actor.name} submitted ${task.id} for review, but no authorized reviewer could be determined.` })
          return { state }
        }
        task.waitingOn = resolved.reviewer.role === "csm" ? "CSM" : "Client"
        const approval = materializeTaskReview(state, task, actor.id)
        if (!approval) {
          task.waitingOn = null
          return { state }
        }
        notifyReviewer(state, task, approval, resolved.reviewer)
        resolveNotifications(state, `task-assigned:${task.id}:`)
        resolveNotifications(state, `task-revision:${task.id}:`)
        evaluateWorkspaceNotifications(state, task.clientId)
        activity(state, { clientId: task.clientId, dealId: task.dealId, taskId: task.id, actorId: actor.id, text: `${actor.name} submitted ${task.id} for review. Submission: ${evidence}` })
      }
      return { state }
    }
    if (action.type === "decideApproval") {
      if (state.perspective !== "client" && state.perspective !== "csm") {
        return { state: current, error: "Only an authorized Client or CSM reviewer can approve or request revisions." }
      }
      if (!hasPermission(state, "approvals")) return { state: current, error: "The current sandbox role does not have approvals permission in the active workspace configuration." }
      let approval = state.approvals.find((row) => row.id === action.approvalId) ?? null
      if (!approval && action.approvalId.startsWith("derived:")) {
        const taskId = action.approvalId.slice("derived:".length)
        const task = state.tasks.find((row) => row.id === taskId && row.clientId === state.selectedClientId)
        if (!task || task.status !== "Submitted for Review") return { state: current, error: "Approval is outside the selected client workspace." }
        approval = materializeTaskReview(state, task, task.assignedTo)
      }
      if (!approval || approval.clientId !== state.selectedClientId) return { state: current, error: "Approval is outside the selected client workspace." }
      if (approval.status !== "Pending Review") return { state: current, error: "This approval already has a decision." }
      const task = state.tasks.find((row) => row.id === approval.taskId) ?? null
      const review = task
        ? pendingTaskReviews(state).find((row) => row.task.id === task.id) ?? {
          task,
          approval,
          approvalId: approval.id,
          reviewerId: approval.approverId,
          blockedReason: null,
          submission: approval.submission,
        }
        : null
      const authorizedReviewerId = review?.reviewerId ?? approval.approverId
      if (actor.id !== authorizedReviewerId) return { state: current, error: "This reviewer is not authorized to decide the selected submission." }
      if (review && !actorCanDecideReview(state, { ...review, approval, approvalId: approval.id, reviewerId: authorizedReviewerId })) {
        return { state: current, error: "This reviewer is not authorized to decide the selected submission." }
      }
      approval.approverId = authorizedReviewerId
      const assignee = task ? person(state, task.assignedTo) : null
      if (actor.id === approval.submittedBy || (assignee?.role === "va" && actor.id === assignee.id)) {
        return { state: current, error: "Self-approval is not allowed." }
      }
      if (approval.clientId !== actor.clientId) return { state: current, error: "Approval is outside the selected client workspace." }
      const comment = action.comment.trim()
      if (action.decision === "Revision Requested" && comment.length < 8) {
        return { state: current, error: "Revision feedback is required." }
      }
      approval.status = action.decision
      approval.decidedAt = state.simulatedNow
      if (comment) approval.comments.push(comment)
      const va = person(state, task?.assignedTo ?? approval.submittedBy)
      if (task) {
        if (action.decision === "Approved") {
          task.status = "Completed"
          task.waitingOn = null
        } else if (action.decision === "Revision Requested") {
          task.status = "Revision Required"
          task.waitingOn = "VA"
        } else {
          task.status = "Cancelled"
          task.waitingOn = null
        }
      }
      if (va) {
        notify(state, {
          clientId: approval.clientId,
          userId: va.id,
          role: va.role,
          title: action.decision === "Approved" ? "Reviewer approved submitted work" : action.decision === "Revision Requested" ? "Reviewer requested revisions" : "Reviewer rejected submitted work",
          body: `${task?.id ?? approval.id} was marked ${action.decision}.${comment ? ` ${comment}` : ""}`,
          priority: "High",
          actionRequired: action.decision !== "Approved",
          href: "tasks",
          dedupeKey: `approval-decision:${approval.id}:${action.decision}:${va.id}`,
        })
        if (action.decision === "Revision Requested" && task) {
          notify(state, {
            clientId: approval.clientId,
            userId: va.id,
            role: va.role,
            title: "Revision required",
            body: `${task.id} needs revision: ${comment}`,
            priority: "High",
            actionRequired: true,
            href: "tasks",
            dedupeKey: `task-revision:${task.id}:${va.id}`,
          })
        }
      }
      resolveNotifications(state, `approval-pending:${approval.id}:`)
      resolveNotifications(state, `first-reminder:${approval.id}:`)
      resolveNotifications(state, `second-reminder:${approval.id}:`)
      resolveNotifications(state, `csm-escalation:${approval.id}:`)
      evaluateWorkspaceNotifications(state, approval.clientId)
      activity(state, {
        clientId: approval.clientId,
        dealId: approval.dealId,
        taskId: approval.taskId,
        actorId: actor.id,
        text: `${actor.name} marked ${approval.id} ${action.decision}.${comment ? ` Feedback: ${comment}` : ""}`,
      })
      return { state }
    }
    if (action.type === "sendMessage") {
      if (!action.body.trim()) return { state: current, error: "Message text is required." }
      if (!hasPermission(state, "records")) return { state: current, error: "The current sandbox role does not have records permission in the active workspace configuration." }
      if (action.internal && state.perspective !== "csm") return { state: current, error: "Internal management notes are limited to the CSM perspective." }
      if (action.internal && !hasPermission(state, "sensitive")) return { state: current, error: "The current sandbox role does not have sensitive permission in the active workspace configuration." }
      if (action.dealId && !canSeeDeal(state, action.dealId)) return { state: current, error: "Deal is outside the selected client workspace." }
      state.messages.unshift({
        id: id("M"),
        clientId: state.selectedClientId,
        dealId: action.dealId,
        taskId: action.taskId,
        approvalId: null,
        fromId: actor.id,
        body: action.body.trim(),
        internal: action.internal,
        createdAt: state.simulatedNow,
        readBy: [actor.id],
      })
      activity(state, { clientId: state.selectedClientId, dealId: action.dealId, taskId: action.taskId, actorId: actor.id, text: `${actor.name} posted a message.` })
      return { state }
    }
    if (action.type === "markRead") {
      const row = state.notifications.find((item) => item.id === action.notificationId)
      if (!row || row.clientId !== state.selectedClientId || !notificationBelongsToActor(state, row)) {
        return { state: current, error: "Notification is outside the selected workspace or assigned person." }
      }
      row.read = true
      return { state }
    }
    if (action.type === "markAllRead") {
      for (const row of state.notifications) {
        if (row.clientId === state.selectedClientId && notificationBelongsToActor(state, row)) row.read = true
      }
      return { state }
    }
    if (action.type === "advanceTime") {
      state.simulatedNow = new Date(Date.parse(state.simulatedNow) + action.hours * 36e5).toISOString()
      processEscalations(state)
      evaluateWorkspaceNotifications(state)
      return { state }
    }
    if (action.type === "evaluateNotifications") {
      processEscalations(state)
      evaluateWorkspaceNotifications(state)
      return { state }
    }
    if (action.type === "resetClock") {
      state.simulatedNow = seedOsState().simulatedNow
      return { state }
    }
    if (action.type === "uploadDocument" || action.type === "registerDocumentFile" || action.type === "uploadDocumentVersion" || action.type === "submitDocument" || action.type === "decideDocumentReview" || action.type === "addDocumentComment" || action.type === "analyzeDocument" || action.type === "reviewContractFinding" || action.type === "decideProposedFollowUp") {
      const documentResult = applyDocumentAction(state, action)
      if (!documentResult) return { state: current, error: "Unknown action." }
      if (documentResult.error) return { state: current, error: documentResult.error }
      return { state }
    }
    if (action.type === "changeStage") {
      if (!hasPermission(state, "records")) return { state: current, error: "The current sandbox role does not have records permission in the active workspace configuration." }
      const deal = state.deals.find((row) => row.id === action.dealId)
      if (!deal || deal.clientId !== state.selectedClientId) return { state: current, error: "Deal is outside the selected client workspace." }
      const validation = evaluateStageTransition(state, deal.id, action.stage)
      if (!validation.allowed) return { state: current, error: validation.error ?? "The stage change was blocked.", validation }
      if (deal.stage === action.stage) return { state }
      deal.stage = action.stage
      activity(state, { clientId: deal.clientId, dealId: deal.id, taskId: null, actorId: actor.id, text: `${actor.name} moved ${deal.id} to ${action.stage}.` })
      return { state, validation }
    }
    if (action.type === "reassignTask") {
      if (!canAssignTasks(state.perspective)) return { state: current, error: "Only the client or CSM perspective can reassign a task." }
      if (!hasPermission(state, "tasks")) return { state: current, error: "The current sandbox role does not have tasks permission in the active workspace configuration." }
      const task = state.tasks.find((row) => row.id === action.taskId)
      const assignee = person(state, action.assignedTo)
      if (!task || task.clientId !== state.selectedClientId || !assignee || assignee.clientId !== state.selectedClientId) {
        return { state: current, error: "Task or assignee is outside the selected client workspace." }
      }
      if (assignee.role !== "va") return { state: current, error: "Tasks can only be assigned to a VA in the selected workspace." }
      if (task.assignedTo === assignee.id) return { state: current, error: "This task is already assigned to the selected VA." }
      const previous = person(state, task.assignedTo)
      task.assignedTo = assignee.id
      activity(state, { clientId: task.clientId, dealId: task.dealId, taskId: task.id, actorId: actor.id, text: `${actor.name} reassigned ${task.id} to ${assignee.name}.` })
      notify(state, {
        clientId: task.clientId,
        userId: assignee.id,
        role: assignee.role,
        title: "New task assigned",
        body: `${task.id} ${task.title}`,
        priority: task.priority,
        actionRequired: true,
        href: "tasks",
        dedupeKey: `task-assigned:${task.id}:${assignee.id}`,
      })
      if (previous && previous.id !== assignee.id) {
        notify(state, {
          clientId: task.clientId,
          userId: previous.id,
          role: previous.role,
          title: "Task reassigned",
          body: `${task.id} ${task.title} was reassigned to ${assignee.name}.`,
          priority: task.priority,
          actionRequired: false,
          href: "tasks",
          dedupeKey: `task-reassigned:${task.id}:${previous.id}:${assignee.id}`,
        })
      }
      return { state }
    }
    if (action.type === "runScenario") {
      return runScenario(state, action.scenario)
    }
    const leadResult = applyLeadAction(state, action)
    if (leadResult) return leadResult.error ? { state: current, error: leadResult.error } : { state }
    return { state: current, error: "Unknown action." }
  } catch (error) {
    return { state: current, error: error instanceof Error ? error.message : "The sandbox action failed." }
  }
}

function runScenario(start: OsState, scenario: "A" | "B" | "C" | "D" | "H"): { state: OsState; scenario: ScenarioResult } {
  let state = clone(start)
  const logs: string[] = []
  const step = (action: OsAction) => {
    const result = applyAction(state, action)
    if (result.error) throw new Error(result.error)
    state = result.state
    logs.push(action.type)
  }
  try {
    if (scenario === "A") {
      step({ type: "setClient", clientId: "purchrock" })
      step({ type: "setPerspective", perspective: "client" })
      step({ type: "createTask", title: "Scenario A packet", description: "Synthetic collaboration task", dealId: "PR-2026-003", assignedTo: "pr-va-acq", priority: "High", dueAt: "2026-12-23T21:00:00.000Z" })
      const task = state.tasks[0]
      step({ type: "setPerspective", perspective: "va" })
      const vaNotice = state.notifications.some((row) => row.userId === "pr-va-acq" && row.dedupeKey === `task-assigned:${task.id}:pr-va-acq`)
      step({ type: "acknowledgeTask", taskId: task.id })
      step({ type: "startTask", taskId: task.id })
      step({ type: "submitTask", taskId: task.id, evidence: "Synthetic completed packet" })
      const approval = state.approvals[0]
      step({ type: "setPerspective", perspective: "client" })
      step({ type: "decideApproval", approvalId: approval.id, decision: "Approved", comment: "Approved in scenario A." })
      step({ type: "setPerspective", perspective: "va" })
      const done = state.tasks.find((row) => row.id === task.id)?.status === "Completed"
      const vaDecision = state.notifications.some((row) => row.userId === "pr-va-acq" && (row.title === "Reviewer approved submitted work" || row.title === "Client approved submitted work"))
      const passed = vaNotice && done && vaDecision
      return { state, scenario: { scenario: "A", status: passed ? "passed" : "failed", expected: "Task completes after client approval and both roles receive notifications.", actual: passed ? "Collaboration loop completed." : "A required notification or status was missing.", logs } }
    }
    if (scenario === "B") {
      step({ type: "setPerspective", perspective: "client" })
      step({ type: "createTask", title: "Scenario B document", description: "Revision loop", dealId: "PR-2026-003", assignedTo: "pr-va-acq", priority: "Medium", dueAt: "2026-12-23T21:00:00.000Z" })
      const task = state.tasks[0]
      step({ type: "setPerspective", perspective: "va" })
      step({ type: "submitTask", taskId: task.id, evidence: "Version 1" })
      const first = state.approvals[0]
      step({ type: "setPerspective", perspective: "client" })
      step({ type: "decideApproval", approvalId: first.id, decision: "Revision Requested", comment: "Please add the fictional repair note." })
      step({ type: "setPerspective", perspective: "va" })
      step({ type: "submitTask", taskId: task.id, evidence: "Version 2 with repair note" })
      const second = state.approvals[0]
      step({ type: "setPerspective", perspective: "client" })
      step({ type: "decideApproval", approvalId: second.id, decision: "Approved", comment: "Revised version approved." })
      const passed = state.tasks.find((row) => row.id === task.id)?.status === "Completed" && second.version === 2
      return { state, scenario: { scenario: "B", status: passed ? "passed" : "failed", expected: "Revision request returns work to the VA, then a new submission can be approved.", actual: passed ? "Revision loop completed." : "Revision loop did not complete.", logs } }
    }
    if (scenario === "C") {
      step({ type: "setPerspective", perspective: "client" })
      step({ type: "createTask", title: "Scenario C approval", description: "Overdue approval", dealId: "PR-2026-004", assignedTo: "pr-va-acq", priority: "Urgent", dueAt: "2026-12-23T21:00:00.000Z" })
      const task = state.tasks[0]
      step({ type: "setPerspective", perspective: "va" })
      step({ type: "submitTask", taskId: task.id, evidence: "Waiting on client" })
      const approval = state.approvals[0]
      step({ type: "advanceTime", hours: 2 })
      step({ type: "advanceTime", hours: 2 })
      step({ type: "advanceTime", hours: 4 })
      const reminded = state.reminderLog.some((row) => row.approvalId === approval.id && row.kind === "first-reminder")
      const escalated = state.reminderLog.some((row) => row.approvalId === approval.id && row.kind === "csm-escalation")
      step({ type: "setPerspective", perspective: "client" })
      step({ type: "decideApproval", approvalId: approval.id, decision: "Approved", comment: "Resolved after escalation." })
      const stopped = state.notifications.filter((row) => row.dedupeKey.includes(approval.id) && row.actionRequired).every((row) => row.resolved)
      const passed = reminded && escalated && stopped
      return { state, scenario: { scenario: "C", status: passed ? "passed" : "failed", expected: "Simulated time creates reminders and a CSM escalation, then resolution stops further action.", actual: `reminded=${reminded}; escalated=${escalated}; stopped=${stopped}`, logs } }
    }
    if (scenario === "D") {
      step({ type: "setPerspective", perspective: "csm" })
      step({ type: "submitConfigReview", clientId: "purchrock" })
      step({ type: "setPerspective", perspective: "client" })
      step({ type: "approveConfig", clientId: "purchrock" })
      step({ type: "setPerspective", perspective: "csm" })
      step({ type: "publishConfig", clientId: "purchrock" })
      const blocked = applyAction(state, { type: "changeStage", dealId: "PR-2026-005", stage: "Due Diligence" })
      const blockedOk = Boolean(blocked.error)
      logs.push(blocked.error ?? "stage change unexpectedly succeeded")
      step({ type: "uploadDocument", dealId: "PR-2026-005", folder: "02_Due_Diligence_&_Inspections", name: "inspection-report.txt", content: "SYNTHETIC inspection report. Roof wear noted." })
      const cleared = state.deals.find((row) => row.id === "PR-2026-005")?.blocked === false
      const moved = applyAction(state, { type: "changeStage", dealId: "PR-2026-005", stage: "Due Diligence" })
      if (moved.error) throw new Error(moved.error)
      state = moved.state
      const passed = blockedOk && cleared && state.deals.find((row) => row.id === "PR-2026-005")?.stage === "Due Diligence"
      return { state, scenario: { scenario: "D", status: passed ? "passed" : "failed", expected: "Blocked deal cannot advance until the missing inspection document is uploaded.", actual: passed ? "Dependency cleared and stage advanced." : "Blocked transaction rules did not hold.", logs } }
    }
    const northlineLead = state.leads.find((row) => row.clientId === "northline")
    const leak = scoped({ ...state, selectedClientId: "purchrock", perspective: "csm" }).leads.some((row) => row.clientId === "northline")
    const isolated = Boolean(northlineLead) && !leak && isolateRecord(state, "purchrock", northlineLead!.clientId) === false
    return { state, scenario: { scenario: "H", status: isolated ? "passed" : "failed", expected: "PurchRock views and isolation checks exclude Northline records.", actual: isolated ? "Client records stayed isolated in the engine." : "A Northline record leaked into PurchRock scope.", logs: ["scoped purchrock", "isolateRecord"] } }
  } catch (error) {
    return { state: start, scenario: { scenario, status: "failed", expected: "Scenario steps complete without error.", actual: error instanceof Error ? error.message : "Scenario failed.", logs } }
  }
}

export function analyzeDocumentWithExtraction(current: OsState, documentId: string, extraction: DocumentExtraction): { state: OsState; error?: string } {
  if (mismatchedWorkspaceAction(current.selectedClientId, { type: "analyzeDocument" })) {
    return { state: current, error: "Cross-client workspace access rejected." }
  }
  if (current.accessAccountId && (!current.actingPersonId || current.identityMappingStatus === "ambiguous" || current.identityMappingStatus === "unmapped")) {
    return { state: current, error: current.identityMappingReason || "This account is not mapped to a workspace person." }
  }
  const state = clone(current)
  try {
    if (state.accessAccountId && (!state.actingPersonId || state.identityMappingStatus === "ambiguous" || state.identityMappingStatus === "unmapped")) {
      return { state: current, error: state.identityMappingReason || "This account is not mapped to a workspace person." }
    }
    actorFor(state)
    if (!workspaceMember(state, state.selectedClientId)) return { state: current, error: "The acting user is outside the selected client workspace." }
    const documentResult = applyDocumentAction(state, { type: "analyzeDocument", documentId }, extraction)
    if (!documentResult) return { state: current, error: "Unknown action." }
    if (documentResult.error) return { state: current, error: documentResult.error }
    return { state }
  } catch (error) {
    return { state: current, error: error instanceof Error ? error.message : "Document analysis failed." }
  }
}

export function visibleNav(role: Role) {
  return visibleNavFor({ ...seedOsState(), perspective: role, selectedClientId: "purchrock" })
}

export function visibleNavFor(state: OsState) {
  const platformRole = state.accessPlatformRole
    ?? (state.perspective === "va" ? "va" : state.perspective === "csm" ? "csm" : "client_admin")
  return visibleRevaPages(navigationContextFromAccess({
    demonstration: !state.accessPlatformRole,
    platformRole: state.accessPlatformRole ?? null,
    products: roleProductCeiling(platformRole),
    osPerspective: state.perspective,
  }, state)).map((page) => page.id)
}
