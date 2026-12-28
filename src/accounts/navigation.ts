import type { ProductPermission, PlatformRole } from "./types.ts"
import { activePermissionMatrix, permissionGranted, workspaceMember } from "../reva-os/permissions.ts"
import type { OsState, PermissionArea, Role, TeamRole } from "../reva-os/types.ts"

export const NAV_GROUPS = [
  { id: "operations", label: "Operations" },
  { id: "collaboration", label: "Collaboration" },
  { id: "management", label: "Management" },
  { id: "administration", label: "Administration" },
] as const

export type NavGroupId = (typeof NAV_GROUPS)[number]["id"]

export const APP_MODULE_IDS = ["command", "reva", "email", "settings"] as const
export type AppModuleId = (typeof APP_MODULE_IDS)[number]

export const REVA_PAGE_IDS = [
  "overview",
  "workspaces",
  "leads",
  "generation",
  "acquisitions",
  "pipeline",
  "underwriting",
  "transactions",
  "tasks",
  "submissions",
  "approvals",
  "documents",
  "notifications",
  "automations",
  "reports",
  "performance",
  "configuration",
  "sandbox",
  "profile",
  "preferences",
] as const

export type RevaPageId = (typeof REVA_PAGE_IDS)[number]

export type NavigationContext = {
  demonstration: boolean
  platformRole: PlatformRole | null
  products: Record<ProductPermission, boolean>
  perspective?: Role | null
  state?: OsState | null
}

export type NavItem = {
  id: string
  label: string
  group: NavGroupId
  module: AppModuleId
}

const VA_APPROVED_TOOLS: Record<TeamRole, string[]> = {
  client_admin: [],
  client_user: [],
  va: [],
  acquisition_specialist: ["acquisitions-call-analyst", "lead-list-enrichment"],
  transaction_coordinator: [],
  csm: [],
  authorized_approver: [],
}

const SANDBOX_ACTIONS = new Set([
  "setAutomationMode",
  "advanceTime",
  "evaluateNotifications",
  "resetClock",
  "runScenario",
  "resetSandbox",
])

function isAppModuleId(value: string): value is AppModuleId {
  return APP_MODULE_IDS.includes(value as AppModuleId)
}

function isRevaPageId(value: string): value is RevaPageId {
  return REVA_PAGE_IDS.includes(value as RevaPageId)
}

export function effectivePlatformRole(ctx: NavigationContext): PlatformRole | null {
  if (ctx.platformRole) return ctx.platformRole
  if (!ctx.demonstration) return null
  if (ctx.perspective === "va") return "va"
  if (ctx.perspective === "csm") return "csm"
  if (ctx.perspective === "client") return "client_admin"
  return "super_admin"
}

function actingTeamRole(ctx: NavigationContext): TeamRole | null {
  const role = effectivePlatformRole(ctx)
  if (role === "client_team_member") return "client_user"
  if (!ctx.state) {
    if (role === "va") return "acquisition_specialist"
    if (role === "client_admin") return "client_admin"
    if (role === "csm" || role === "super_admin") return "csm"
    return null
  }
  return workspaceMember(ctx.state, ctx.state.selectedClientId)?.teamRole ?? null
}

function areaGranted(ctx: NavigationContext, area: PermissionArea) {
  if (!ctx.state) return true
  const teamRole = actingTeamRole(ctx)
  if (!teamRole) return false
  return permissionGranted(activePermissionMatrix(ctx.state, ctx.state.selectedClientId), teamRole, area)
}

export function approvedAutomationIds(ctx: NavigationContext): string[] | "all" | "none" {
  const role = effectivePlatformRole(ctx)
  if (!role || !ctx.products.real_estate_os) return "none"
  if (role === "super_admin" || role === "csm") return "all"
  if (role === "va") {
    const teamRole = actingTeamRole(ctx) ?? "va"
    return VA_APPROVED_TOOLS[teamRole] ?? []
  }
  return "none"
}

export function canAccessModule(ctx: NavigationContext, moduleId: string) {
  if (!isAppModuleId(moduleId)) return false
  const role = effectivePlatformRole(ctx)
  if (!role) return false
  if (moduleId === "command") return ctx.products.command_center === true && role === "super_admin"
  if (moduleId === "email") return ctx.products.email_assistant === true && role === "super_admin"
  if (moduleId === "reva") return ctx.products.real_estate_os === true
  if (moduleId === "settings") return role === "super_admin" || ctx.demonstration
  return false
}

export function canAccessPage(ctx: NavigationContext, pageId: string) {
  if (!isRevaPageId(pageId)) return false
  if (!canAccessModule(ctx, "reva") && pageId !== "profile" && pageId !== "preferences") return false
  const role = effectivePlatformRole(ctx)
  if (!role) return false

  if (pageId === "profile" || pageId === "preferences" || pageId === "overview" || pageId === "notifications") return true
  if (pageId === "sandbox") return ctx.demonstration
  if (pageId === "automations") {
    const approved = approvedAutomationIds(ctx)
    return approved === "all" || (Array.isArray(approved) && approved.length > 0)
  }
  if (pageId === "workspaces") return role === "super_admin" || role === "csm" || role === "client_admin" || (role === "client_team_member" && areaGranted(ctx, "configuration"))
  if (pageId === "configuration") return (role === "super_admin" || role === "csm") && areaGranted(ctx, "configuration")
  if (pageId === "reports") return (role === "super_admin" || role === "csm" || role === "client_admin") && areaGranted(ctx, "reporting")
  if (pageId === "performance") return role === "va"
  if (pageId === "submissions") return role === "va" && areaGranted(ctx, "tasks")
  if (pageId === "tasks") return areaGranted(ctx, "tasks")
  if (pageId === "approvals") return role !== "va" && areaGranted(ctx, "approvals")
  if (pageId === "documents") return areaGranted(ctx, "documents")
  if (pageId === "leads" || pageId === "generation" || pageId === "pipeline") return areaGranted(ctx, "records") && vaOperationalAllowed(ctx, pageId)
  if (pageId === "acquisitions" || pageId === "underwriting") return areaGranted(ctx, "records") && vaOperationalAllowed(ctx, pageId)
  if (pageId === "transactions") return areaGranted(ctx, "records") && vaOperationalAllowed(ctx, pageId)
  return false
}

function vaOperationalAllowed(ctx: NavigationContext, pageId: RevaPageId) {
  const role = effectivePlatformRole(ctx)
  if (role !== "va") return true
  const teamRole = actingTeamRole(ctx)
  if (teamRole === "acquisition_specialist") return ["leads", "generation", "acquisitions", "pipeline", "underwriting"].includes(pageId)
  if (teamRole === "transaction_coordinator") return ["pipeline", "transactions"].includes(pageId)
  return false
}

export function pageLabel(ctx: NavigationContext, pageId: string) {
  const role = effectivePlatformRole(ctx)
  if (pageId === "workspaces") {
    if (role === "client_admin" || role === "client_team_member") return "Company Profile"
    if (role === "csm") return "Assigned Client Workspaces"
    return "Client Workspaces"
  }
  if (pageId === "configuration") return role === "csm" ? "Authorized Client Configuration" : "Client Configuration"
  if (pageId === "automations") return role === "va" ? "AI Tools" : "AI Automation Center"
  if (pageId === "tasks" && role === "va") return "My Tasks"
  if (pageId === "submissions") return "My Submissions"
  if (pageId === "performance") return "My Performance"
  if (pageId === "profile") return "My Profile"
  if (pageId === "preferences") return "Personal Settings"
  const labels: Record<string, string> = {
    overview: "Overview",
    leads: "Lead Management",
    generation: "Lead Generation Center",
    acquisitions: "Acquisitions",
    pipeline: "Deal Pipeline",
    underwriting: "Underwriting",
    transactions: "Transaction Coordination",
    tasks: "Tasks and Collaboration",
    approvals: "Approval Center",
    documents: "Document Center",
    notifications: "Notifications",
    reports: "Reports and Analytics",
    sandbox: "Sandbox and Testing",
  }
  return labels[pageId] ?? pageId
}

function pageGroup(pageId: RevaPageId): NavGroupId {
  if (["overview", "workspaces", "leads", "generation", "acquisitions", "pipeline", "underwriting", "transactions"].includes(pageId)) return "operations"
  if (["tasks", "submissions", "approvals", "documents", "notifications"].includes(pageId)) return "collaboration"
  if (["automations", "reports", "performance", "configuration"].includes(pageId)) return "management"
  return "administration"
}

export function visibleRevaPages(ctx: NavigationContext): NavItem[] {
  return REVA_PAGE_IDS.filter((id) => canAccessPage(ctx, id)).map((id) => ({
    id,
    label: pageLabel(ctx, id),
    group: pageGroup(id),
    module: "reva",
  }))
}

export function visibleNavGroups(ctx: NavigationContext) {
  const pages = visibleRevaPages(ctx)
  return NAV_GROUPS
    .map((group) => ({
      ...group,
      items: pages.filter((page) => page.group === group.id),
    }))
    .filter((group) => group.items.length > 0)
}

export function visibleAppModules(ctx: NavigationContext): AppModuleId[] {
  return APP_MODULE_IDS.filter((id) => canAccessModule(ctx, id))
}

export function landingModule(ctx: NavigationContext): AppModuleId {
  if (canAccessModule(ctx, "command")) return "command"
  if (canAccessModule(ctx, "reva")) return "reva"
  if (canAccessModule(ctx, "settings")) return "settings"
  return "reva"
}

export function pageDeniedReason(ctx: NavigationContext, pageId: string) {
  if (canAccessPage(ctx, pageId)) return null
  return "This page is not available for this account."
}

export function moduleDeniedReason(ctx: NavigationContext, moduleId: string) {
  if (canAccessModule(ctx, moduleId)) return null
  return "This module is not available for this account."
}

export function notificationHrefAllowed(ctx: NavigationContext, href: string) {
  const page = href === "deals" ? "pipeline" : href
  return canAccessPage(ctx, page)
}

export function canRunAutomationConsoles(ctx: NavigationContext) {
  return effectivePlatformRole(ctx) === "super_admin" && ctx.products.command_center === true
}

export function canManageSandboxControls(ctx: NavigationContext) {
  return ctx.demonstration === true
}

export function authorizeNavigationAction(ctx: NavigationContext, actionType: string) {
  if (SANDBOX_ACTIONS.has(actionType) && !canManageSandboxControls(ctx)) {
    return "Sandbox testing controls are not available for this account."
  }
  if (actionType === "saveIntegration" && effectivePlatformRole(ctx) !== "super_admin") {
    return "This account cannot modify integration settings."
  }
  if (actionType === "createWorkspace" && effectivePlatformRole(ctx) !== "super_admin" && effectivePlatformRole(ctx) !== "csm") {
    return "This account cannot create a workspace."
  }
  return null
}

export function redactAutomations(state: OsState, ctx: NavigationContext) {
  const approved = approvedAutomationIds(ctx)
  if (approved === "none") return []
  const rows = approved === "all" ? state.automations : state.automations.filter((row) => approved.includes(row.id))
  if (effectivePlatformRole(ctx) === "super_admin") return rows
  return rows.map((row) => ({
    ...row,
    required: "Signed-in operational status only.",
    blockers: row.implemented ? row.testingStatus : "Not Implemented",
  }))
}

export function projectSensitiveOsFields(state: OsState, ctx: NavigationContext): OsState {
  const role = effectivePlatformRole(ctx)
  const hideInternal = role === "client_admin" || role === "client_team_member" || role === "va"
  const hideIntegrations = role !== "super_admin" && role !== "csm"
  return {
    ...state,
    messages: hideInternal ? state.messages.filter((row) => !row.internal) : state.messages,
    automations: redactAutomations(state, ctx),
    workspaceConfigs: hideIntegrations
      ? state.workspaceConfigs.map((config) => ({ ...config, integrations: [] }))
      : state.workspaceConfigs,
    configVersions: hideIntegrations
      ? state.configVersions.map((row) => ({
          ...row,
          snapshot: row.snapshot ? { ...row.snapshot, integrations: [] } : row.snapshot,
        }))
      : state.configVersions,
    notifications: state.notifications.filter((row) => notificationHrefAllowed(ctx, row.href)),
  }
}

export function navigationContextFromAccess(access: {
  demonstration: boolean
  platformRole: PlatformRole | null
  products: Record<ProductPermission, boolean>
  osPerspective: Role | null
}, state?: OsState | null): NavigationContext {
  return {
    demonstration: access.demonstration,
    platformRole: access.platformRole,
    products: access.products,
    perspective: access.osPerspective,
    state: state ?? null,
  }
}
