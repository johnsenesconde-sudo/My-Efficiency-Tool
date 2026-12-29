import { evaluateWorkspaceNotifications, notifyWorkspaceEvent } from "./notifications.ts"
import { actingPerson, hasPermission, mismatchedWorkspaceAction, validatePermissionMatrix, workspaceMember } from "./permissions.ts"
import { defaultPeople, starterApprovalRule, starterMasterTemplate, starterNotificationRule, starterWorkflowStage, workspaceConfigFor } from "./workspace-defaults.ts"
import { formatReadinessErrors, isValidApprovalRule, isValidMasterTemplate, isValidNotificationRule, workspaceReadiness } from "./workspace-readiness.ts"
import { workflowStagesForDeal as publishedWorkflowStagesForDeal } from "./workflow.ts"
import type {
  Client,
  ConfigLifecycle,
  OsAction,
  OsState,
  Person,
  SopProposal,
  WorkspaceConfig,
  WorkspaceSummary,
} from "./types.ts"

export { formatReadinessErrors, lifecycleActionReasons, workspaceReadiness } from "./workspace-readiness.ts"

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function id(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`
}

function configFor(state: OsState, clientId: string) {
  return state.workspaceConfigs.find((row) => row.clientId === clientId) ?? null
}

function awaitImportRules() {
  return {
    completeBusinessRules: (rules: WorkspaceConfig["businessRules"]) => {
      const weights = rules?.scoringWeights ?? { geographic: 25, propertyType: 20, estimatedValue: 20, estimatedEquity: 20, ownershipDuration: 15 }
      return {
        leadQualificationCriteria: Array.isArray(rules?.leadQualificationCriteria) ? rules.leadQualificationCriteria : [],
        requiredLeadFields: Array.isArray(rules?.requiredLeadFields) ? rules.requiredLeadFields : [],
        acceptedMarkets: Array.isArray(rules?.acceptedMarkets) ? rules.acceptedMarkets : [],
        propertyTypes: Array.isArray(rules?.propertyTypes) ? rules.propertyTypes : [],
        sellerMotivationCriteria: Array.isArray(rules?.sellerMotivationCriteria) ? rules.sellerMotivationCriteria : [],
        followUpRules: Array.isArray(rules?.followUpRules) ? rules.followUpRules : [],
        contactRestrictions: Array.isArray(rules?.contactRestrictions) ? rules.contactRestrictions : [],
        underwritingParameters: Array.isArray(rules?.underwritingParameters) ? rules.underwritingParameters : [],
        rejectionConditions: Array.isArray(rules?.rejectionConditions) ? rules.rejectionConditions : [],
        escalationConditions: Array.isArray(rules?.escalationConditions) ? rules.escalationConditions : [],
        minValue: rules?.minValue ?? null,
        maxValue: rules?.maxValue ?? null,
        minEquityPercent: rules?.minEquityPercent ?? null,
        minOwnershipYears: rules?.minOwnershipYears ?? null,
        exclusions: Array.isArray(rules?.exclusions) ? rules.exclusions : [],
        scoringWeights: weights,
      }
    },
  }
}

function validateSavedBusinessRules(rules: WorkspaceConfig["businessRules"]) {
  const errors: string[] = []
  if (rules.minValue != null && rules.maxValue != null && rules.minValue > rules.maxValue) errors.push("Minimum estimated value cannot exceed the maximum.")
  const weights = rules.scoringWeights
  const total = weights.geographic + weights.propertyType + weights.estimatedValue + weights.estimatedEquity + weights.ownershipDuration
  if (total !== 100) errors.push("Scoring weights must add up to 100.")
  return errors
}

function personName(state: OsState, personId: string | null) {
  if (!personId) return null
  return state.people.find((row) => row.id === personId)?.name ?? personId
}

function actorFor(state: OsState): Person {
  const match = actingPerson(state)
  if (!match) throw new Error("No sandbox person exists for this client and perspective.")
  return match
}

function requireWorkspace(state: OsState, clientId: string) {
  const client = state.clients.find((row) => row.id === clientId)
  if (!client) return { error: "Unknown client workspace." }
  return { client }
}

function canEditConfiguration(state: OsState) {
  return (state.perspective === "csm" || state.perspective === "client") && hasPermission(state, "configuration")
}

function history(config: WorkspaceConfig, state: OsState, text: string) {
  const actor = actorFor(state)
  config.changeHistory.unshift({ id: id("CHG"), at: state.simulatedNow, actorId: actor.id, text })
}

function markDraft(config: WorkspaceConfig) {
  if (config.status === "Published" || config.status === "Approved" || config.status === "Under Review" || config.status === "Archived") {
    config.version += 1
    config.status = "Draft"
  }
}

function notifyRule(state: OsState, clientId: string, trigger: string, title: string, body: string) {
  notifyWorkspaceEvent(state, clientId, trigger, title, body, { allowUnpublished: true, relatedType: "workspace", relatedId: clientId })
}

export function configurationCompletion(config: WorkspaceConfig | null) {
  return workspaceReadiness(config).percent
}

export function validateWorkspaceConfig(config: WorkspaceConfig) {
  const errors: string[] = []
  if (!config.profile.companyName.trim()) errors.push("Company name is required.")
  if (!config.profile.workspaceCode.trim()) errors.push("Workspace code is required.")
  if (!config.profile.timezone.trim()) errors.push("Time zone is required.")
  if (config.profile.operatingMarkets.length === 0) errors.push("At least one operating market is required.")
  if (!config.profile.businessHours.start || !config.profile.businessHours.end) errors.push("Business hours are required.")
  else if (config.profile.businessHours.start >= config.profile.businessHours.end) errors.push("Business hours start must be earlier than the end time.")
  if (config.profile.operatingDays.length === 0) errors.push("At least one operating day is required.")
  if (!config.workflow.some((row) => !row.archived && row.name.trim())) errors.push("At least one active workflow stage is required.")
  if (config.approvalMatrix.length === 0) errors.push("At least one approval rule is required.")
  else if (!config.approvalMatrix.some(isValidApprovalRule)) errors.push("At least one valid approval rule is required.")
  if (config.notificationRules.length === 0) errors.push("At least one notification rule is required.")
  else if (!config.notificationRules.some(isValidNotificationRule)) errors.push("At least one valid notification rule is required.")
  if (!config.templates.some((row) => row.kind === "master")) errors.push("At least one master document template is required.")
  else if (!config.templates.some(isValidMasterTemplate)) errors.push("At least one named master document template is required.")
  return errors
}

export function workspaceSummaries(state: OsState): WorkspaceSummary[] {
  return state.clients.map((client) => {
    const config = configFor(state, client.id)
    return {
      client,
      assignedVaName: personName(state, client.assignedVaId),
      assignedCsmName: personName(state, client.assignedCsmId),
      configurationCompletion: configurationCompletion(config),
      activeDealCount: state.deals.filter((row) => row.clientId === client.id && !["Closed", "Lost", "Disqualified", "Cancelled"].includes(row.stage)).length,
      activeTaskCount: state.tasks.filter((row) => row.clientId === client.id && row.status !== "Completed" && row.status !== "Cancelled").length,
      configStatus: config?.status ?? "Missing",
    }
  })
}

export function publishedWorkspaceConfig(state: OsState, clientId: string) {
  const current = configFor(state, clientId)
  if (current?.status === "Published") return current
  const published = [...state.configVersions]
    .filter((row) => row.clientId === clientId && row.status === "Published")
    .sort((a, b) => b.version - a.version)[0]
  return published?.snapshot ?? current
}

export function workflowStagesForDeal(state: OsState, dealId: string) {
  return publishedWorkflowStagesForDeal(state, dealId)
}

function syncLegacyConfig(state: OsState, config: WorkspaceConfig) {
  const legacy = state.configs.find((row) => row.clientId === config.clientId)
  const stages = config.workflow.filter((row) => !row.archived).sort((a, b) => a.order - b.order).map((row) => row.name)
  if (legacy) {
    legacy.stages = stages
    legacy.version = config.publishedVersion ?? config.version
    legacy.status = config.status === "Published" ? "Approved" : "Draft"
    legacy.notes = `Workspace configuration ${config.status.toLowerCase()} at version ${config.version}.`
  }
  const client = state.clients.find((row) => row.id === config.clientId)
  if (client) {
    client.name = config.profile.companyName
    client.code = config.profile.workspaceCode
    client.timezone = config.profile.timezone
    client.markets = [...config.profile.operatingMarkets]
    client.assignedCsmId = config.profile.assignedCsmId
  }
}

function snapshot(state: OsState, config: WorkspaceConfig, status: ConfigLifecycle, summary: string) {
  state.configVersions.unshift({
    id: id("VER"),
    clientId: config.clientId,
    version: config.version,
    status,
    createdAt: state.simulatedNow,
    createdBy: actorFor(state).id,
    summary,
    snapshot: clone(config),
  })
}

const SOP_TEXT_MIME = new Set(["", "text/plain", "text/markdown", "text/x-markdown"])
const SOP_TEXT_EXT = /\.(txt|md|markdown)$/i

export function sanitizeSopFileName(fileName: string) {
  const base = fileName.replace(/\\/g, "/").split("/").pop()?.trim() ?? ""
  const cleaned = base.replace(/[^\w.\- ()]/g, "_").slice(0, 120)
  return cleaned || "sop.txt"
}

export function validateSopUpload(sop: { title: string; content: string; fileName: string; mimeType: string; fileSize: number }) {
  if (!sop.title.trim()) return "SOP title is required."
  const content = sop.content.split("\0").join("")
  if (!content.trim()) return "SOP content is required."
  if (content.length > 20000) return "SOP content must be 20,000 characters or fewer."
  const fileName = sanitizeSopFileName(sop.fileName)
  const mime = sop.mimeType.trim().toLowerCase()
  if (!SOP_TEXT_MIME.has(mime)) return "SOP uploads must be plain text or Markdown. Binary files are not stored or executed."
  if (sop.fileName.trim() && !SOP_TEXT_EXT.test(fileName)) return "SOP uploads must use a .txt or .md filename."
  if (!Number.isFinite(sop.fileSize) || sop.fileSize < 0) return "SOP file size is invalid."
  return null
}

function proposeFromUntrustedContent(clientId: string, sopId: string | null, content: string, now: string): SopProposal {
  const text = content.split("\0").join("").slice(0, 4000)
  const lines = text.split(/\r?\n/).map((row) => row.trim()).filter(Boolean).slice(0, 8)
  return {
    id: id("PROP"),
    clientId,
    sopId,
    status: "Draft",
    summary: "Draft proposal generated from untrusted SOP text. It is not published.",
    suggestedRules: lines.slice(0, 4).map((row) => `Review suggested rule: ${row.slice(0, 120)}`),
    suggestedStages: lines.slice(0, 3).map((row) => row.slice(0, 80)),
    sourceExcerpt: text.slice(0, 280),
    createdAt: now,
  }
}

export function applyWorkspaceAction(current: OsState, action: OsAction): { state: OsState; error?: string } | null {
  const workspaceTypes = new Set([
    "createWorkspace", "updateWorkspace", "archiveWorkspace", "openWorkspace", "saveCompanyProfile", "savePermissions",
    "saveBusinessRules", "addWorkflowStage", "updateWorkflowStage", "reorderWorkflowStages", "archiveWorkflowStage",
    "saveSop", "proposeSopConfig", "saveTemplate", "saveApprovalRule", "saveNotificationRule", "saveIntegration",
    "applyStarterConfiguration", "submitConfigReview", "approveConfig", "publishConfig", "archiveConfig", "migrateDealWorkflow",
  ])
  if (!workspaceTypes.has(action.type)) return null

  const state = clone(current)
  try {
    if (mismatchedWorkspaceAction(current.selectedClientId, action)) {
      return { state: current, error: "Cross-client workspace access rejected." }
    }

    if (action.type === "openWorkspace") {
      const found = requireWorkspace(state, action.clientId)
      if (found.error) return { state: current, error: found.error }
      if (!workspaceMember({ ...state, selectedClientId: action.clientId }, action.clientId, state.perspective)) {
        return { state: current, error: "The acting user is outside the selected client workspace." }
      }
      state.selectedClientId = action.clientId
      return { state }
    }

    if (action.type === "createWorkspace") {
      if (state.perspective !== "csm" && state.perspective !== "client") return { state: current, error: "The current sandbox perspective cannot create a workspace." }
      if (!canEditConfiguration(state)) return { state: current, error: "The current sandbox role does not have configuration permission in the active workspace configuration." }
      const name = action.name.trim()
      const code = action.code.trim().toUpperCase()
      if (!name || !code) return { state: current, error: "Workspace name and code are required." }
      if (state.clients.some((row) => row.code === code || row.name.toLowerCase() === name.toLowerCase())) {
        return { state: current, error: "A workspace with that name or code already exists." }
      }
      const clientId = code.toLowerCase().replace(/[^a-z0-9]+/g, "-")
      if (state.clients.some((row) => row.id === clientId)) return { state: current, error: "A workspace with that code already exists." }
      const people = defaultPeople(clientId, name)
      const client: Client = {
        id: clientId,
        name,
        synthetic: true,
        timezone: action.timezone.trim() || "America/New_York",
        markets: action.markets.map((row) => row.trim()).filter(Boolean),
        code,
        archived: false,
        onboardingStatus: "Not started",
        assignedVaId: people.find((row) => row.role === "va")?.id ?? null,
        assignedCsmId: people.find((row) => row.role === "csm")?.id ?? null,
      }
      state.clients.push(client)
      state.people.push(...people)
      state.configs.push({
        clientId,
        version: 1,
        status: "Draft",
        stages: ["New Lead"],
        folders: state.configs[0]?.folders ?? [],
        escalationHours: { firstReminder: 2, secondReminder: 4, csm: 8, unresolved: 16 },
        notes: "New sandbox workspace. Configuration is still a draft.",
      })
      state.workspaceConfigs.push(workspaceConfigFor(client, "new"))
      state.selectedClientId = clientId
      notifyRule(state, clientId, "workspace.created", "Workspace created", `${name} was added as a synthetic sandbox workspace.`)
      return { state }
    }

    if (!("clientId" in action) && action.type !== "migrateDealWorkflow") return { state: current, error: "A workspace id is required." }

    if (action.type === "migrateDealWorkflow") {
      if (state.perspective !== "csm") return { state: current, error: "Only the CSM perspective can migrate a deal workflow version." }
      if (!hasPermission(state, "configuration")) return { state: current, error: "The current sandbox role does not have configuration permission in the active workspace configuration." }
      const deal = state.deals.find((row) => row.id === action.dealId)
      if (!deal || deal.clientId !== state.selectedClientId) return { state: current, error: "Deal is outside the selected client workspace." }
      const version = state.configVersions.find((row) => row.clientId === deal.clientId && row.version === action.version && row.status === "Published")
      if (!version) return { state: current, error: "That published workflow version does not exist for this workspace." }
      if (deal.workflowVersion === action.version) return { state: current, error: "This deal is already on that published workflow version." }
      const targetStages = (version.snapshot.workflow ?? []).filter((row) => !row.archived).map((row) => row.name)
      if (!targetStages.includes(deal.stage)) {
        return { state: current, error: `Cannot migrate ${deal.id} because stage ${deal.stage} is not in published workflow version ${action.version}.` }
      }
      deal.workflowVersion = action.version
      const actor = actorFor(state)
      state.activities.unshift({
        id: id("A"),
        clientId: deal.clientId,
        dealId: deal.id,
        taskId: null,
        actorId: actor.id,
        text: `${actor.name} migrated ${deal.id} to published workflow version ${action.version}.`,
        createdAt: state.simulatedNow,
      })
      const config = configFor(state, deal.clientId)
      if (config) history(config, state, `Migrated ${deal.id} to published workflow version ${action.version}.`)
      return { state }
    }

    const clientId = action.clientId
    if (clientId !== state.selectedClientId) return { state: current, error: "Cross-client workspace access rejected." }
    if (!workspaceMember(state, clientId)) return { state: current, error: "The acting user is outside the selected client workspace." }
    const found = requireWorkspace(state, clientId)
    if (found.error || !found.client) return { state: current, error: found.error }
    if (found.client.archived && action.type !== "archiveWorkspace") return { state: current, error: "This workspace is archived." }
    const config = configFor(state, clientId)
    if (!config && action.type !== "updateWorkspace" && action.type !== "archiveWorkspace") {
      return { state: current, error: "Workspace configuration is missing." }
    }

    if (action.type === "updateWorkspace") {
      if (!canEditConfiguration(state)) return { state: current, error: "The current sandbox perspective cannot edit a workspace." }
      const code = action.code.trim().toUpperCase()
      if (!action.name.trim() || !code) return { state: current, error: "Workspace name and code are required." }
      if (state.clients.some((row) => row.id !== clientId && (row.code === code || row.name.toLowerCase() === action.name.trim().toLowerCase()))) {
        return { state: current, error: "A workspace with that name or code already exists." }
      }
      if (action.assignedVaId && !state.people.some((row) => row.id === action.assignedVaId && row.clientId === clientId)) {
        return { state: current, error: "Assigned VA is outside this workspace." }
      }
      if (action.assignedCsmId && !state.people.some((row) => row.id === action.assignedCsmId && row.clientId === clientId)) {
        return { state: current, error: "Assigned CSM is outside this workspace." }
      }
      found.client.name = action.name.trim()
      found.client.code = code
      found.client.timezone = action.timezone.trim()
      found.client.markets = action.markets.map((row) => row.trim()).filter(Boolean)
      found.client.assignedVaId = action.assignedVaId
      found.client.assignedCsmId = action.assignedCsmId
      found.client.onboardingStatus = action.onboardingStatus
      if (config) {
        markDraft(config)
        config.profile.companyName = found.client.name
        config.profile.workspaceCode = found.client.code
        config.profile.timezone = found.client.timezone
        config.profile.operatingMarkets = [...found.client.markets]
        config.profile.assignedCsmId = found.client.assignedCsmId
        history(config, state, `Updated workspace directory fields for ${found.client.name}.`)
      }
      return { state }
    }

    if (action.type === "archiveWorkspace") {
      if (state.perspective !== "csm") return { state: current, error: "Only the CSM perspective can archive a workspace." }
      if (!hasPermission(state, "configuration")) return { state: current, error: "The current sandbox role does not have configuration permission in the active workspace configuration." }
      if (clientId === "purchrock" || clientId === "northline") return { state: current, error: "The seeded PurchRock and Northline demo workspaces cannot be archived." }
      found.client.archived = true
      if (state.selectedClientId === clientId) {
        state.selectedClientId = state.clients.find((row) => !row.archived)?.id ?? "purchrock"
      }
      if (config) {
        config.status = "Archived"
        history(config, state, `Archived workspace ${found.client.name}.`)
      }
      return { state }
    }

    if (!config) return { state: current, error: "Workspace configuration is missing." }
    if (action.type === "approveConfig") {
      if (state.perspective !== "client" && state.perspective !== "csm") {
        return { state: current, error: "Only the client or CSM perspective can approve configuration." }
      }
      if (!hasPermission(state, "approvals") && !hasPermission(state, "configuration")) {
        return { state: current, error: "The current sandbox role does not have approvals permission in the active workspace configuration." }
      }
    } else if (!canEditConfiguration(state)) {
      return { state: current, error: "The current sandbox perspective cannot change workspace configuration." }
    }

    if (action.type === "saveCompanyProfile") {
      if (!action.profile.companyName.trim() || !action.profile.workspaceCode.trim()) {
        return { state: current, error: "Company name and workspace code are required." }
      }
      markDraft(config)
      config.profile = {
        ...action.profile,
        companyName: action.profile.companyName.trim(),
        workspaceCode: action.profile.workspaceCode.trim().toUpperCase(),
        operatingMarkets: action.profile.operatingMarkets.map((row) => row.trim()).filter(Boolean),
        operatingDays: action.profile.operatingDays.map((row) => row.trim()).filter(Boolean),
      }
      history(config, state, "Saved company profile.")
      return { state }
    }
    if (action.type === "savePermissions") {
      const validated = validatePermissionMatrix(action.permissions)
      if (validated.error || !validated.permissions) return { state: current, error: validated.error ?? "Missing or invalid permissions are denied." }
      markDraft(config)
      config.permissions = validated.permissions
      history(config, state, "Saved the permissions matrix.")
      return { state }
    }
    if (action.type === "saveBusinessRules") {
      const { completeBusinessRules } = awaitImportRules()
      const rules = completeBusinessRules(action.rules)
      const errors = validateSavedBusinessRules(rules)
      if (errors.length) return { state: current, error: errors.join(" ") }
      markDraft(config)
      config.businessRules = rules
      history(config, state, "Saved workspace business rules.")
      return { state }
    }
    if (action.type === "addWorkflowStage") {
      if (!action.stage.name.trim()) return { state: current, error: "Stage name is required." }
      markDraft(config)
      const order = config.workflow.filter((row) => !row.archived).length + 1
      config.workflow.push({ ...action.stage, id: id("STG"), name: action.stage.name.trim(), order, archived: false })
      history(config, state, `Added workflow stage ${action.stage.name.trim()}.`)
      return { state }
    }
    if (action.type === "updateWorkflowStage") {
      const stage = config.workflow.find((row) => row.id === action.stage.id)
      if (!stage) return { state: current, error: "Workflow stage was not found in this workspace." }
      if (!action.stage.name.trim()) return { state: current, error: "Stage name is required." }
      markDraft(config)
      Object.assign(stage, action.stage, { name: action.stage.name.trim() })
      history(config, state, `Updated workflow stage ${stage.name}.`)
      return { state }
    }
    if (action.type === "reorderWorkflowStages") {
      markDraft(config)
      action.stageIds.forEach((stageId, index) => {
        const stage = config.workflow.find((row) => row.id === stageId)
        if (stage) stage.order = index + 1
      })
      history(config, state, "Reordered workflow stages.")
      return { state }
    }
    if (action.type === "archiveWorkflowStage") {
      const stage = config.workflow.find((row) => row.id === action.stageId)
      if (!stage) return { state: current, error: "Workflow stage was not found in this workspace." }
      markDraft(config)
      stage.archived = true
      history(config, state, `Archived workflow stage ${stage.name}.`)
      return { state }
    }
    if (action.type === "saveSop") {
      const uploadError = validateSopUpload(action.sop)
      if (uploadError) return { state: current, error: uploadError }
      markDraft(config)
      const content = action.sop.content.split("\0").join("").slice(0, 20000)
      const fileName = sanitizeSopFileName(action.sop.fileName || "sop.txt")
      const mimeType = action.sop.mimeType.trim() || "text/plain"
      if (action.sop.id) {
        const existing = config.sops.find((row) => row.id === action.sop.id && row.clientId === clientId)
        if (!existing) return { state: current, error: "SOP is outside this workspace." }
        Object.assign(existing, action.sop, { title: action.sop.title.trim(), content, fileName, mimeType, version: existing.version + 1, clientId, fileSize: content.length })
      } else {
        config.sops.unshift({ ...action.sop, id: id("SOP"), clientId, version: 1, title: action.sop.title.trim(), content, fileName, mimeType, fileSize: content.length })
      }
      history(config, state, `Saved SOP ${action.sop.title.trim()} from ${fileName}. Uploaded contents were stored as untrusted text.`)
      return { state }
    }
    if (action.type === "proposeSopConfig") {
      const proposal = proposeFromUntrustedContent(clientId, action.sopId, action.content, state.simulatedNow)
      config.sopProposals.unshift(proposal)
      history(config, state, "Created a draft SOP configuration proposal. No rules were published.")
      notifyRule(state, clientId, "sop.proposal", "SOP draft proposal ready", "A draft configuration proposal is waiting for human review.")
      return { state }
    }
    if (action.type === "saveTemplate") {
      if (!action.template.name.trim()) return { state: current, error: "Template name is required." }
      markDraft(config)
      if (action.template.id) {
        const existing = config.templates.find((row) => row.id === action.template.id && row.clientId === clientId)
        if (!existing) return { state: current, error: "Template is outside this workspace." }
        if (existing.kind === "master" && existing.locked) {
          config.templates.unshift({
            ...existing,
            ...action.template,
            id: id("TMP"),
            clientId,
            version: existing.version + 1,
            kind: "master",
            locked: true,
            content: action.template.content.slice(0, 20000),
          })
          history(config, state, `Created master template version ${existing.version + 1} without modifying the original.`)
          return { state }
        }
        Object.assign(existing, action.template, { version: existing.version + 1, content: action.template.content.slice(0, 20000) })
      } else {
        config.templates.unshift({
          ...action.template,
          id: id("TMP"),
          clientId,
          version: 1,
          locked: action.template.kind === "master",
          content: action.template.content.slice(0, 20000),
        })
      }
      history(config, state, `Saved template ${action.template.name.trim()}.`)
      return { state }
    }
    if (action.type === "saveApprovalRule") {
      if (!action.rule.approvalType.trim()) return { state: current, error: "Approval type is required." }
      markDraft(config)
      if (action.rule.id) {
        const existing = config.approvalMatrix.find((row) => row.id === action.rule.id)
        if (!existing) return { state: current, error: "Approval rule was not found in this workspace." }
        Object.assign(existing, action.rule)
      } else {
        config.approvalMatrix.unshift({ ...action.rule, id: id("APR"), clientId })
      }
      history(config, state, `Saved approval rule ${action.rule.approvalType.trim()}.`)
      return { state }
    }
    if (action.type === "saveNotificationRule") {
      if (!action.rule.eventTrigger.trim()) return { state: current, error: "Notification trigger is required." }
      markDraft(config)
      if (action.rule.id) {
        const existing = config.notificationRules.find((row) => row.id === action.rule.id)
        if (!existing) return { state: current, error: "Notification rule was not found in this workspace." }
        Object.assign(existing, action.rule)
      } else {
        config.notificationRules.unshift({ ...action.rule, id: id("NTF"), clientId })
      }
      history(config, state, `Saved notification rule ${action.rule.eventTrigger.trim()}.`)
      return { state }
    }
    if (action.type === "saveIntegration") {
      if (action.integration.clientId !== clientId) return { state: current, error: "Integration is outside this workspace." }
      markDraft(config)
      const existing = config.integrations.find((row) => row.id === action.integration.id)
      if (!existing) return { state: current, error: "Integration record was not found in this workspace." }
      existing.state = action.integration.state
      existing.notes = action.integration.notes
      history(config, state, `Updated ${existing.name} to ${existing.state}. No credentials were stored.`)
      return { state }
    }
    if (action.type === "applyStarterConfiguration") {
      if (!canEditConfiguration(state)) return { state: current, error: "The current sandbox perspective cannot change workspace configuration." }
      const applied: string[] = []
      if (!config.workflow.some((row) => !row.archived && row.name.trim())) {
        const nextOrder = config.workflow.filter((row) => !row.archived).length + 1
        const starterStage = starterWorkflowStage(clientId)
        config.workflow.push({ ...starterStage, id: id("STG"), order: nextOrder, archived: false })
        applied.push("workflow stage")
      }
      if (!config.approvalMatrix.some(isValidApprovalRule)) {
        config.approvalMatrix.unshift({ ...starterApprovalRule(clientId), id: id("APR") })
        applied.push("approval rule")
      }
      if (!config.notificationRules.some(isValidNotificationRule)) {
        config.notificationRules.unshift({ ...starterNotificationRule(clientId), id: id("NTF") })
        applied.push("notification rule")
      }
      if (!config.templates.some(isValidMasterTemplate)) {
        const stageId = config.workflow.find((row) => !row.archived)?.id ?? null
        config.templates.unshift({
          ...starterMasterTemplate(found.client, stageId),
          id: id("TMP"),
          version: 1,
          locked: true,
        })
        applied.push("master template placeholder")
      }
      if (!config.profile.businessModel.trim()) {
        config.profile.businessModel = "Synthetic sandbox configuration"
        applied.push("business model placeholder")
      }
      if (!config.profile.primaryContact.trim()) {
        config.profile.primaryContact = `${found.client.name} admin`
        applied.push("primary contact placeholder")
      }
      if (applied.length === 0) {
        return { state: current, error: "Starter configuration was not applied because the required records are already present. Existing configuration was left unchanged." }
      }
      markDraft(config)
      history(config, state, `Applied recommended starter configuration (${applied.join(", ")}). These settings require client review and were not published. Existing records were not overwritten.`)
      return { state }
    }
    if (action.type === "submitConfigReview") {
      if (config.status !== "Draft") {
        return { state: current, error: "Only a Draft configuration can be submitted for review. Save a change to create a new draft version before resubmitting a published configuration." }
      }
      const errors = validateWorkspaceConfig(config)
      if (errors.length) return { state: current, error: formatReadinessErrors(errors, "review") }
      config.status = "Under Review"
      snapshot(state, config, "Under Review", "Submitted for review")
      history(config, state, "Submitted configuration for review.")
      notifyRule(state, clientId, "config.review", "Configuration under review", `${found.client.name} configuration is waiting for approval.`)
      return { state }
    }
    if (action.type === "approveConfig") {
      if (config.status !== "Under Review") return { state: current, error: "Only a configuration under review can be approved." }
      config.status = "Approved"
      snapshot(state, config, "Approved", "Approved for publishing")
      history(config, state, "Approved configuration.")
      return { state }
    }
    if (action.type === "publishConfig") {
      if (state.perspective !== "csm") return { state: current, error: "Only the CSM perspective can publish configuration." }
      if (!hasPermission(state, "configuration")) return { state: current, error: "The current sandbox role does not have configuration permission in the active workspace configuration." }
      if (config.status !== "Approved") return { state: current, error: "Publishing requires authorized approval first." }
      const errors = validateWorkspaceConfig(config)
      if (errors.length) return { state: current, error: formatReadinessErrors(errors, "publish") }
      config.status = "Published"
      config.publishedVersion = config.version
      snapshot(state, config, "Published", "Published workspace configuration")
      syncLegacyConfig(state, config)
      found.client.onboardingStatus = "Complete"
      history(config, state, "Published configuration. Existing deals kept their workflow version.")
      notifyRule(state, clientId, "config.published", "Configuration published", `${found.client.name} configuration version ${config.version} is published.`)
      evaluateWorkspaceNotifications(state, clientId)
      return { state }
    }
    if (action.type === "archiveConfig") {
      if (state.perspective !== "csm") return { state: current, error: "Only the CSM perspective can archive configuration." }
      if (!hasPermission(state, "configuration")) return { state: current, error: "The current sandbox role does not have configuration permission in the active workspace configuration." }
      config.status = "Archived"
      snapshot(state, config, "Archived", "Archived workspace configuration")
      history(config, state, "Archived configuration.")
      return { state }
    }
    return { state: current, error: "Unknown workspace action." }
  } catch (error) {
    return { state: current, error: error instanceof Error ? error.message : "The workspace action failed." }
  }
}

export function isolateWorkspaceRecord(clientId: string, recordClientId: string) {
  return clientId === recordClientId
}
