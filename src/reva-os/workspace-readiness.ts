import { INTEGRATION_NAMES, PERMISSION_AREAS, TEAM_ROLES } from "./workspace-defaults.ts"
import type { ApprovalRule, ConfigLifecycle, DocumentTemplate, NotificationRule, WorkspaceConfig } from "./types.ts"

export type ReadinessSectionId =
  | "profile"
  | "team"
  | "rules"
  | "workflow"
  | "sops"
  | "templates"
  | "approvals"
  | "notifications"
  | "integrations"

export type ReadinessItemStatus = "complete" | "missing" | "invalid"

export type ReadinessItem = {
  id: string
  section: ReadinessSectionId
  sectionLabel: string
  required: boolean
  status: ReadinessItemStatus
  label: string
  explanation: string
}

export type WorkspaceReadiness = {
  status: ConfigLifecycle | "Missing"
  version: number | null
  publishedVersion: number | null
  lifecycleLabel: string
  percent: number
  requiredTotal: number
  requiredComplete: number
  readyToSubmit: boolean
  items: ReadinessItem[]
  completed: ReadinessItem[]
  missing: ReadinessItem[]
  invalid: ReadinessItem[]
  optionalIncomplete: ReadinessItem[]
  errors: string[]
}

const SECTION_LABELS: Record<ReadinessSectionId, string> = {
  profile: "Company Profile",
  team: "Team and Permissions",
  rules: "Business Rules",
  workflow: "Workflow Builder",
  sops: "SOP Library",
  templates: "Document Templates",
  approvals: "Approval Matrix",
  notifications: "Notifications",
  integrations: "Integrations",
}

function item(
  id: string,
  section: ReadinessSectionId,
  required: boolean,
  status: ReadinessItemStatus,
  label: string,
  explanation: string,
): ReadinessItem {
  return { id, section, sectionLabel: SECTION_LABELS[section], required, status, label, explanation }
}

function present(value: string | null | undefined) {
  return Boolean(value && value.trim())
}

export function isValidApprovalRule(rule: ApprovalRule) {
  return present(rule.approvalType)
    && rule.requestingRoles.length > 0
    && rule.approvingRoles.length > 0
    && Number.isFinite(rule.reviewDeadlineHours)
    && rule.reviewDeadlineHours > 0
}

export function isValidNotificationRule(rule: NotificationRule) {
  return present(rule.eventTrigger)
    && rule.recipients.length > 0
    && Number.isFinite(rule.reminderIntervalHours)
    && rule.reminderIntervalHours > 0
}

export function isValidMasterTemplate(template: DocumentTemplate) {
  return template.kind === "master" && present(template.name)
}

function requiredStatus(complete: boolean, invalid: boolean): ReadinessItemStatus {
  if (complete) return "complete"
  if (invalid) return "invalid"
  return "missing"
}

export function workspaceReadiness(config: WorkspaceConfig | null): WorkspaceReadiness {
  if (!config) {
    const missing = item("config-missing", "profile", true, "missing", "Workspace configuration", "This workspace has no persisted configuration record.")
    return {
      status: "Missing",
      version: null,
      publishedVersion: null,
      lifecycleLabel: "Missing",
      percent: 0,
      requiredTotal: 1,
      requiredComplete: 0,
      readyToSubmit: false,
      items: [missing],
      completed: [],
      missing: [missing],
      invalid: [],
      optionalIncomplete: [],
      errors: ["Workspace configuration is missing."],
    }
  }

  const validApprovals = config.approvalMatrix.filter(isValidApprovalRule)
  const validNotifications = config.notificationRules.filter(isValidNotificationRule)
  const validMasters = config.templates.filter(isValidMasterTemplate)
  const activeStages = config.workflow.filter((row) => !row.archived && present(row.name))
  const hoursPresent = present(config.profile.businessHours.start) && present(config.profile.businessHours.end)
  const hoursInvalid = hoursPresent && config.profile.businessHours.start >= config.profile.businessHours.end
  const permissionRoles = TEAM_ROLES.filter((role) => {
    const row = config.permissions[role]
    return row && PERMISSION_AREAS.every((area) => typeof row[area] === "boolean")
  })

  const items: ReadinessItem[] = [
    item(
      "company-name",
      "profile",
      true,
      present(config.profile.companyName) ? "complete" : "missing",
      "Company name",
      present(config.profile.companyName) ? "Company name is saved." : "Company name is required.",
    ),
    item(
      "workspace-code",
      "profile",
      true,
      present(config.profile.workspaceCode) ? "complete" : "missing",
      "Workspace code",
      present(config.profile.workspaceCode) ? "Workspace code is saved." : "Workspace code is required.",
    ),
    item(
      "timezone",
      "profile",
      true,
      present(config.profile.timezone) ? "complete" : "missing",
      "Time zone",
      present(config.profile.timezone) ? "Time zone is saved." : "Time zone is required.",
    ),
    item(
      "operating-markets",
      "profile",
      true,
      config.profile.operatingMarkets.some((row) => present(row)) ? "complete" : "missing",
      "Operating markets",
      config.profile.operatingMarkets.some((row) => present(row)) ? "At least one operating market is saved." : "At least one operating market is required.",
    ),
    item(
      "business-hours",
      "profile",
      true,
      requiredStatus(hoursPresent && !hoursInvalid, hoursInvalid),
      "Business hours",
      !hoursPresent
        ? "Business hours are required."
        : hoursInvalid
          ? "Business hours start must be earlier than the end time."
          : "Business hours are saved.",
    ),
    item(
      "operating-days",
      "profile",
      true,
      config.profile.operatingDays.some((row) => present(row)) ? "complete" : "missing",
      "Operating days",
      config.profile.operatingDays.some((row) => present(row)) ? "At least one operating day is saved." : "At least one operating day is required.",
    ),
    item(
      "workflow-stage",
      "workflow",
      true,
      activeStages.length > 0 ? "complete" : config.workflow.length > 0 ? "invalid" : "missing",
      "Active workflow stage",
      activeStages.length > 0
        ? "At least one active workflow stage is saved."
        : config.workflow.length > 0
          ? "Saved workflow stages are archived or unnamed. Add or restore at least one active named stage."
          : "At least one active workflow stage is required.",
    ),
    item(
      "approval-rule",
      "approvals",
      true,
      requiredStatus(validApprovals.length > 0, config.approvalMatrix.length > 0),
      "Approval rule",
      validApprovals.length > 0
        ? "At least one valid approval rule is saved."
        : config.approvalMatrix.length > 0
          ? "Saved approval rules are incomplete. Each rule needs an approval type, requesting roles, approving roles, and a review deadline greater than zero."
          : "At least one approval rule is required.",
    ),
    item(
      "notification-rule",
      "notifications",
      true,
      requiredStatus(validNotifications.length > 0, config.notificationRules.length > 0),
      "Notification rule",
      validNotifications.length > 0
        ? "At least one valid notification rule is saved."
        : config.notificationRules.length > 0
          ? "Saved notification rules are incomplete. Each rule needs a trigger, at least one recipient, and a reminder interval greater than zero."
          : "At least one notification rule is required.",
    ),
    item(
      "master-template",
      "templates",
      true,
      requiredStatus(validMasters.length > 0, config.templates.some((row) => row.kind === "master")),
      "Master document template",
      validMasters.length > 0
        ? "At least one named master document template is saved."
        : config.templates.some((row) => row.kind === "master")
          ? "A master template exists but has no name. Save a named master template."
          : "At least one master document template is required.",
    ),
    item(
      "business-model",
      "profile",
      false,
      present(config.profile.businessModel) ? "complete" : "missing",
      "Business model",
      present(config.profile.businessModel) ? "Business model is saved." : "Optional. Business model is used for configuration completion, not submit validation.",
    ),
    item(
      "primary-contact",
      "profile",
      false,
      present(config.profile.primaryContact) ? "complete" : "missing",
      "Primary contact",
      present(config.profile.primaryContact) ? "Primary contact is saved." : "Optional. Primary contact is used for configuration completion, not submit validation.",
    ),
    item(
      "permissions",
      "team",
      false,
      permissionRoles.length === TEAM_ROLES.length ? "complete" : "invalid",
      "Permissions matrix",
      permissionRoles.length === TEAM_ROLES.length
        ? "All supported team roles have a saved permissions row."
        : "The saved permissions matrix is incomplete for one or more supported roles.",
    ),
    item(
      "business-rules",
      "rules",
      false,
      config.businessRules.acceptedMarkets.length > 0 && config.businessRules.requiredLeadFields.length > 0 ? "complete" : "missing",
      "Business rules",
      config.businessRules.acceptedMarkets.length > 0 && config.businessRules.requiredLeadFields.length > 0
        ? "Accepted markets and required lead fields are saved."
        : "Optional for submit. Accepted markets and required lead fields are still empty.",
    ),
    item(
      "sops",
      "sops",
      false,
      config.sops.some((row) => present(row.title)) ? "complete" : "missing",
      "SOP records",
      config.sops.some((row) => present(row.title)) ? "At least one SOP is saved." : "Optional for submit. No SOP is saved yet. Text files can be uploaded and stored as untrusted content.",
    ),
    item(
      "integrations",
      "integrations",
      false,
      config.integrations.length === INTEGRATION_NAMES.length ? "complete" : "missing",
      "Integration records",
      config.integrations.length === INTEGRATION_NAMES.length
        ? "Sandbox integration labels are saved. These records do not store credentials or call vendors."
        : "Optional sandbox integration labels are incomplete.",
    ),
  ]

  const required = items.filter((row) => row.required)
  const requiredComplete = required.filter((row) => row.status === "complete").length
  const missing = items.filter((row) => row.status === "missing")
  const invalid = items.filter((row) => row.status === "invalid")
  const completed = items.filter((row) => row.status === "complete")
  const optionalIncomplete = items.filter((row) => !row.required && row.status !== "complete")
  const errors = required.filter((row) => row.status !== "complete").map((row) => {
    if (row.status === "missing") {
      if (row.id === "approval-rule") return "At least one approval rule is required."
      if (row.id === "notification-rule") return "At least one notification rule is required."
      if (row.id === "master-template") return "At least one master document template is required."
      if (row.id === "workflow-stage") return "At least one active workflow stage is required."
    }
    if (row.status === "invalid") {
      if (row.id === "approval-rule") return "At least one valid approval rule is required."
      if (row.id === "notification-rule") return "At least one valid notification rule is required."
      if (row.id === "master-template") return "At least one named master document template is required."
      if (row.id === "workflow-stage") return "At least one active workflow stage is required."
      if (row.id === "business-hours") return "Business hours start must be earlier than the end time."
    }
    return row.explanation
  })
  const lifecycleLabel = config.status === "Published"
    ? `Published configuration, version ${config.publishedVersion ?? config.version}`
    : config.publishedVersion
      ? `Draft configuration, version ${config.version}. Published version ${config.publishedVersion} remains the operational snapshot.`
      : `${config.status} configuration, version ${config.version}. This workspace has never been published.`

  return {
    status: config.status,
    version: config.version,
    publishedVersion: config.publishedVersion,
    lifecycleLabel,
    percent: Math.round((requiredComplete / required.length) * 100),
    requiredTotal: required.length,
    requiredComplete,
    readyToSubmit: errors.length === 0,
    items,
    completed,
    missing,
    invalid,
    optionalIncomplete,
    errors,
  }
}

export function formatReadinessErrors(errors: string[], action: "review" | "publish") {
  if (errors.length === 0) return ""
  const prefix = action === "publish"
    ? "Configuration is not ready to publish."
    : "Configuration is not ready for review."
  return `${prefix} ${errors.join(" ")}`
}

export function lifecycleActionReasons(input: {
  readiness: WorkspaceReadiness
  canConfigure: boolean
  canApprove: boolean
  perspective: "client" | "va" | "csm"
}) {
  const { readiness, canConfigure, canApprove, perspective } = input
  const submit = !canConfigure
    ? "The current sandbox role does not have configuration permission in the active workspace configuration."
      : readiness.status === "Archived"
      ? "Archived configuration cannot be submitted."
      : readiness.status !== "Draft"
        ? "Only a Draft configuration can be submitted for review. Save a change to create a new draft version before resubmitting a published configuration."
        : !readiness.readyToSubmit
          ? formatReadinessErrors(readiness.errors, "review")
          : null
  const approve = perspective === "va"
    ? "The VA perspective cannot approve configuration."
    : !canApprove
      ? "The current sandbox role does not have approvals permission in the active workspace configuration."
      : readiness.status !== "Under Review"
        ? "Only a configuration under review can be approved."
        : null
  const publish = perspective !== "csm"
    ? "Only the CSM perspective can publish configuration."
    : !canConfigure
      ? "The current sandbox role does not have configuration permission in the active workspace configuration."
      : readiness.status !== "Approved"
        ? "Publishing requires authorized approval first."
        : !readiness.readyToSubmit
          ? formatReadinessErrors(readiness.errors, "publish")
          : null
  return { submit, approve, publish }
}
