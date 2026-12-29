import { hasPermission, workspaceMember } from "./permissions.ts"
import type {
  Approval,
  Deal,
  DocumentRecord,
  OsState,
  Person,
  Task,
  WorkflowStageConfig,
  WorkspaceConfig,
} from "./types.ts"

export type StageRequirementKind = "field" | "document" | "task" | "approval" | "dependency" | "blocked" | "closing" | "workflow" | "permission" | "transition"

export type StageRequirementItem = {
  kind: StageRequirementKind
  key: string
  label: string
  satisfied: boolean
  responsibleUserId: string | null
  responsibleUserName: string | null
  recordId: string | null
  href: "documents" | "tasks" | "approvals" | "pipeline" | "workspaces" | null
}

export type ApplicableWorkflow = {
  available: boolean
  clientId: string
  dealId: string | null
  workflowVersion: number | null
  publishedVersion: number | null
  configStatus: WorkspaceConfig["status"] | "Missing"
  source: "published-snapshot" | "published-current" | "unavailable"
  reason: string | null
  stages: WorkflowStageConfig[]
}

export type StageTransitionEvaluation = {
  allowed: boolean
  dealId: string
  fromStage: string
  toStage: string
  workflowVersion: number | null
  responsibleUserId: string | null
  responsibleUserName: string | null
  responsibleRole: string | null
  missing: StageRequirementItem[]
  requirements: StageRequirementItem[]
  error: string | null
}

const CRITICAL_STAGES = ["Under Contract", "Due Diligence", "Title and Escrow", "Closing Scheduled", "Closed"]
const DOCUMENT_READY = new Set(["Uploaded", "Approved"])

function workspaceConfig(state: OsState, clientId: string) {
  return state.workspaceConfigs.find((row) => row.clientId === clientId) ?? null
}

function publishedSnapshots(state: OsState, clientId: string, version?: number) {
  return state.configVersions
    .filter((row) => row.clientId === clientId && row.status === "Published" && (version == null || row.version === version))
    .sort((left, right) => right.version - left.version || Date.parse(right.createdAt) - Date.parse(left.createdAt))
}

function activeStages(config: WorkspaceConfig | null | undefined) {
  return (config?.workflow ?? []).filter((row) => !row.archived).sort((left, right) => left.order - right.order)
}

function personName(state: OsState, personId: string | null) {
  if (!personId) return null
  return state.people.find((row) => row.id === personId)?.name ?? personId
}

function responsiblePerson(state: OsState, deal: Deal, stage: WorkflowStageConfig | null): Person | null {
  if (!stage) return null
  const byDeal =
    stage.responsibleRole === "transaction_coordinator"
      ? state.people.find((row) => row.id === deal.coordinatorId && row.clientId === deal.clientId)
      : stage.responsibleRole === "acquisition_specialist" || stage.responsibleRole === "va"
        ? state.people.find((row) => row.id === deal.acquisitionsId && row.clientId === deal.clientId)
          ?? state.people.find((row) => row.id === deal.vaId && row.clientId === deal.clientId)
        : null
  if (byDeal && (byDeal.teamRole === stage.responsibleRole || byDeal.role === "va")) return byDeal
  return state.people.find((row) => row.clientId === deal.clientId && row.teamRole === stage.responsibleRole)
    ?? state.people.find((row) => row.clientId === deal.clientId && row.role === (stage.responsibleRole === "csm" ? "csm" : stage.responsibleRole === "client_admin" || stage.responsibleRole === "client_user" ? "client" : "va"))
    ?? null
}

export function applicableWorkflowForDeal(state: OsState, dealId: string): ApplicableWorkflow {
  const deal = state.deals.find((row) => row.id === dealId) ?? null
  if (!deal) {
    return {
      available: false,
      clientId: "",
      dealId,
      workflowVersion: null,
      publishedVersion: null,
      configStatus: "Missing",
      source: "unavailable",
      reason: "Deal was not found.",
      stages: [],
    }
  }
  return applicableWorkflowForClient(state, deal.clientId, deal.workflowVersion, deal.id)
}

export function applicableWorkflowForClient(state: OsState, clientId: string, workflowVersion?: number | null, dealId: string | null = null): ApplicableWorkflow {
  const current = workspaceConfig(state, clientId)
  const version = workflowVersion ?? current?.publishedVersion ?? null
  const snapshot = version != null ? publishedSnapshots(state, clientId, version)[0] : publishedSnapshots(state, clientId)[0]
  if (snapshot?.snapshot) {
    return {
      available: true,
      clientId,
      dealId,
      workflowVersion: snapshot.version,
      publishedVersion: current?.publishedVersion ?? snapshot.version,
      configStatus: current?.status ?? snapshot.status,
      source: "published-snapshot",
      reason: null,
      stages: activeStages(snapshot.snapshot),
    }
  }
  if (current?.status === "Published" && (version == null || current.version === version)) {
    return {
      available: true,
      clientId,
      dealId,
      workflowVersion: current.version,
      publishedVersion: current.publishedVersion ?? current.version,
      configStatus: current.status,
      source: "published-current",
      reason: null,
      stages: activeStages(current),
    }
  }
  const assigned = version != null ? `workflow version ${version}` : "this workspace"
  const status = current?.status ?? "Missing"
  return {
    available: false,
    clientId,
    dealId,
    workflowVersion: version,
    publishedVersion: current?.publishedVersion ?? null,
    configStatus: status,
    source: "unavailable",
    reason: current
      ? `No published workflow is available for ${assigned}. Current configuration is ${status}${current.publishedVersion ? ` with published version ${current.publishedVersion}` : " and has never been published"}.`
      : "Workspace configuration is missing.",
    stages: [],
  }
}

export function workflowStagesForDeal(state: OsState, dealId: string) {
  return applicableWorkflowForDeal(state, dealId).stages
}

export function workspacePipelineStages(state: OsState, clientId = state.selectedClientId) {
  const deals = state.deals.filter((row) => row.clientId === clientId)
  const names: string[] = []
  for (const deal of deals) {
    for (const stage of workflowStagesForDeal(state, deal.id)) {
      if (!names.includes(stage.name)) names.push(stage.name)
    }
  }
  if (names.length) return names
  return applicableWorkflowForClient(state, clientId).stages.map((row) => row.name)
}

function fieldValue(state: OsState, deal: Deal, field: string) {
  const dealRecord = deal as unknown as Record<string, unknown>
  if (field in dealRecord) return dealRecord[field]
  const lead = state.leads.find((row) => row.dealId === deal.id && row.clientId === deal.clientId)
  if (lead && field in lead) return (lead as unknown as Record<string, unknown>)[field]
  return undefined
}

function fieldSatisfied(value: unknown) {
  if (value == null) return false
  if (typeof value === "string") return value.trim().length > 0
  if (typeof value === "number") return Number.isFinite(value)
  if (typeof value === "boolean") return true
  return true
}

function matchingDocument(state: OsState, deal: Deal, name: string): DocumentRecord | undefined {
  const matches = state.documents.filter((row) => row.clientId === deal.clientId && row.dealId === deal.id && row.name === name)
  return matches.find((row) => DOCUMENT_READY.has(row.status)) ?? matches[0]
}

function matchingTask(state: OsState, deal: Deal, title: string): Task | undefined {
  const needle = title.trim().toLowerCase()
  return state.tasks.find((row) => row.clientId === deal.clientId && row.dealId === deal.id && row.title.trim().toLowerCase() === needle)
}

function dealApprovals(state: OsState, deal: Deal) {
  return state.approvals.filter((row) => row.clientId === deal.clientId && row.dealId === deal.id)
}

function approvalSatisfied(approvals: Approval[]) {
  if (approvals.some((row) => row.status === "Pending Review" || row.status === "Rejected" || row.status === "Revision Requested")) return false
  return approvals.some((row) => row.status === "Approved")
}

function actorMayAdvance(actor: Person, stage: WorkflowStageConfig) {
  if (actor.role === "csm" || actor.role === "client") return true
  return actor.teamRole === stage.responsibleRole
}

function item(partial: StageRequirementItem): StageRequirementItem {
  return partial
}

export function stageRequirementsForDeal(state: OsState, dealId: string, stageName?: string): StageRequirementItem[] {
  const deal = state.deals.find((row) => row.id === dealId)
  if (!deal) return []
  const workflow = applicableWorkflowForDeal(state, dealId)
  if (!workflow.available) {
    return [item({
      kind: "workflow",
      key: "published-workflow",
      label: workflow.reason ?? "Published workflow is unavailable.",
      satisfied: false,
      responsibleUserId: null,
      responsibleUserName: null,
      recordId: null,
      href: "workspaces",
    })]
  }
  const stage = workflow.stages.find((row) => row.name === (stageName ?? deal.stage)) ?? null
  if (!stage) return []
  return collectRequirements(state, deal, stage, workflow.stages, deal.stage)
}

function collectRequirements(state: OsState, deal: Deal, target: WorkflowStageConfig, stages: WorkflowStageConfig[], fromStage: string) {
  const responsible = responsiblePerson(state, deal, target)
  const responsibleUserId = responsible?.id ?? null
  const responsibleUserName = responsible?.name ?? null
  const requirements: StageRequirementItem[] = []
  const current = stages.find((row) => row.name === fromStage) ?? null

  if (target.dependencies.length) {
    const dependencyStages = target.dependencies
      .map((id) => stages.find((row) => row.id === id) ?? null)
      .filter((row): row is WorkflowStageConfig => Boolean(row))
    const satisfied = Boolean(current && (current.id === target.id || target.dependencies.includes(current.id) || current.order > target.order))
    requirements.push(item({
      kind: "dependency",
      key: target.dependencies.join(","),
      label: satisfied
        ? `Stage dependency satisfied from ${fromStage}.`
        : `Move through ${dependencyStages.map((row) => row.name).join(", ") || "the previous configured stage"} before ${target.name}.`,
      satisfied,
      responsibleUserId,
      responsibleUserName,
      recordId: current?.id ?? null,
      href: "pipeline",
    }))
  }

  for (const field of target.requiredFields) {
    const value = fieldValue(state, deal, field)
    requirements.push(item({
      kind: "field",
      key: field,
      label: fieldSatisfied(value) ? `Required field ${field} is recorded.` : `Required field ${field} is missing.`,
      satisfied: fieldSatisfied(value),
      responsibleUserId,
      responsibleUserName,
      recordId: deal.id,
      href: "pipeline",
    }))
  }

  for (const name of target.requiredDocuments) {
    const document = matchingDocument(state, deal, name)
    const satisfied = Boolean(document && DOCUMENT_READY.has(document.status))
    requirements.push(item({
      kind: "document",
      key: name,
      label: satisfied ? `Required document ${name} is ${document!.status}.` : `Required document ${name} is missing.`,
      satisfied,
      responsibleUserId: document?.uploadedBy ?? responsibleUserId,
      responsibleUserName: personName(state, document?.uploadedBy ?? responsibleUserId),
      recordId: document?.id ?? null,
      href: "documents",
    }))
  }

  for (const title of target.requiredTasks) {
    const task = matchingTask(state, deal, title)
    const satisfied = task?.status === "Completed"
    requirements.push(item({
      kind: "task",
      key: title,
      label: !task
        ? `Required task ${title} is missing.`
        : satisfied
          ? `Required task ${title} is completed.`
          : `Required task ${title} is ${task.status}.`,
      satisfied,
      responsibleUserId: task?.assignedTo ?? responsibleUserId,
      responsibleUserName: personName(state, task?.assignedTo ?? responsibleUserId),
      recordId: task?.id ?? null,
      href: "tasks",
    }))
  }

  if (target.approvalRequired) {
    const approvals = dealApprovals(state, deal)
    const pending = approvals.find((row) => row.status === "Pending Review")
    const rejected = approvals.find((row) => row.status === "Rejected" || row.status === "Revision Requested")
    const approved = approvals.find((row) => row.status === "Approved")
    const satisfied = approvalSatisfied(approvals)
    requirements.push(item({
      kind: "approval",
      key: "approvalRequired",
      label: satisfied
        ? `Required approval ${approved!.id} is Approved.`
        : pending
          ? `Approval ${pending.id} is still Pending Review.`
          : rejected
            ? `Approval ${rejected.id} is ${rejected.status}.`
            : `Approval is required before ${target.name}.`,
      satisfied,
      responsibleUserId: pending?.approverId ?? rejected?.approverId ?? approved?.approverId ?? responsibleUserId,
      responsibleUserName: personName(state, pending?.approverId ?? rejected?.approverId ?? approved?.approverId ?? responsibleUserId),
      recordId: pending?.id ?? rejected?.id ?? approved?.id ?? null,
      href: "approvals",
    }))
  }

  return requirements
}

export function evaluateStageTransition(state: OsState, dealId: string, toStage: string): StageTransitionEvaluation {
  const deal = state.deals.find((row) => row.id === dealId)
  const empty = (error: string, extras: Partial<StageTransitionEvaluation> = {}): StageTransitionEvaluation => ({
    allowed: false,
    dealId,
    fromStage: deal?.stage ?? "",
    toStage,
    workflowVersion: deal?.workflowVersion ?? null,
    responsibleUserId: null,
    responsibleUserName: null,
    responsibleRole: null,
    missing: [],
    requirements: [],
    error,
    ...extras,
  })
  if (!deal) return empty("Deal was not found.")
  if (deal.clientId !== state.selectedClientId) return empty("Deal is outside the selected client workspace.")
  const actor = workspaceMember(state, deal.clientId)
  if (!actor) return empty("The acting user is outside the selected client workspace.")
  if (!hasPermission(state, "records", deal.clientId)) {
    return empty("The current sandbox role does not have records permission in the active workspace configuration.")
  }

  const workflow = applicableWorkflowForDeal(state, deal.id)
  if (!workflow.available) {
    const missing = stageRequirementsForDeal(state, deal.id)
    return empty(workflow.reason ?? "Published workflow is unavailable.", { missing, requirements: missing, workflowVersion: deal.workflowVersion })
  }

  if (deal.stage === toStage) {
    return {
      allowed: true,
      dealId,
      fromStage: deal.stage,
      toStage,
      workflowVersion: deal.workflowVersion,
      responsibleUserId: actor.id,
      responsibleUserName: actor.name,
      responsibleRole: actor.teamRole,
      missing: [],
      requirements: [],
      error: null,
    }
  }

  const target = workflow.stages.find((row) => row.name === toStage) ?? null
  if (!target) {
    return empty(`${toStage} is not a stage in the published workflow version ${workflow.workflowVersion} for this deal.`, {
      workflowVersion: workflow.workflowVersion,
    })
  }

  const responsible = responsiblePerson(state, deal, target)
  const requirements = collectRequirements(state, deal, target, workflow.stages, deal.stage)
  const missing = requirements.filter((row) => !row.satisfied)

  if (CRITICAL_STAGES.includes(toStage) && deal.blocked) {
    missing.unshift(item({
      kind: "blocked",
      key: "blocked",
      label: deal.blockedReason ?? "This deal is blocked.",
      satisfied: false,
      responsibleUserId: responsible?.id ?? null,
      responsibleUserName: responsible?.name ?? null,
      recordId: deal.id,
      href: "pipeline",
    }))
  }

  if (toStage === "Closed") {
    const missingDocs = state.documents.filter((row) => row.dealId === deal.id && row.status === "Missing")
    const pending = state.approvals.filter((row) => row.dealId === deal.id && row.status === "Pending Review")
    if (missingDocs.length || pending.length) {
      missing.push(item({
        kind: "closing",
        key: "closing",
        label: "Closing requires missing documents and pending approvals to be cleared.",
        satisfied: false,
        responsibleUserId: responsible?.id ?? null,
        responsibleUserName: responsible?.name ?? null,
        recordId: missingDocs[0]?.id ?? pending[0]?.id ?? deal.id,
        href: missingDocs.length ? "documents" : "approvals",
      }))
    }
  }

  if (!actorMayAdvance(actor, target)) {
    missing.unshift(item({
      kind: "permission",
      key: target.responsibleRole,
      label: `${actor.name} cannot move this deal to ${target.name}. Responsible role: ${target.responsibleRole}${responsible ? ` (${responsible.name})` : ""}.`,
      satisfied: false,
      responsibleUserId: responsible?.id ?? null,
      responsibleUserName: responsible?.name ?? null,
      recordId: responsible?.id ?? null,
      href: "pipeline",
    }))
  }

  const allowed = missing.length === 0
  const error = allowed
    ? null
    : `Cannot move ${deal.id} to ${toStage}. ${missing.map((row) => row.label).join(" ")}${responsible ? ` Responsible: ${responsible.name}.` : ""} Workflow version ${deal.workflowVersion}.`
  return {
    allowed,
    dealId,
    fromStage: deal.stage,
    toStage,
    workflowVersion: deal.workflowVersion,
    responsibleUserId: responsible?.id ?? null,
    responsibleUserName: responsible?.name ?? null,
    responsibleRole: target.responsibleRole,
    missing,
    requirements,
    error,
  }
}

export function formatStageValidationError(evaluation: StageTransitionEvaluation) {
  return evaluation.error ?? "The stage change was blocked."
}
