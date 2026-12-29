import { osPerspectiveFor, roleProductCeiling } from "./roles.ts"
import { effectiveProducts } from "./engine.ts"
import { authorizeNavigationAction, navigationContextFromAccess, projectSensitiveOsFields } from "./navigation.ts"
import { resolvePersonMapping } from "./person-mapping.ts"
import { seedAccountDirectory } from "./seed.ts"
import type { AccessContext, AccountDirectory, ProductPermission } from "./types.ts"
import type { OsAction, OsState } from "../reva-os/types.ts"

const DEMO_PRODUCTS: Record<ProductPermission, boolean> = {
  command_center: true,
  email_assistant: true,
  real_estate_os: true,
  account_admin: true,
  integrations: true,
}

const NO_PRODUCTS: Record<ProductPermission, boolean> = {
  command_center: false,
  email_assistant: false,
  real_estate_os: false,
  account_admin: false,
  integrations: false,
}

export function resolveAccess(userId: string, directory: AccountDirectory): AccessContext {
  const account = directory.accounts.find((row) => row.authUserId === userId) ?? null
  if (account) {
    if (account.status === "suspended") {
      return denied(userId, account, "This account is suspended.")
    }
    if (account.status === "invitation_pending") {
      return denied(userId, account, "This invitation is still pending.")
    }
    if (account.passwordSetupStatus === "revoked") {
      return denied(userId, account, "Temporary test access has been revoked.")
    }
    if (account.temporaryAccessExpiresAt && Date.parse(account.temporaryAccessExpiresAt) <= Date.now() && account.mustChangePassword) {
      return denied(userId, account, "Temporary access has expired.")
    }
    const products = effectiveProducts(account)
    const passwordChangeRequired = Boolean(account.mustChangePassword)
    const allowed = account.platformRole === "super_admin" ? "all-sandbox" : account.workspaceIds
    if (allowed !== "all-sandbox" && allowed.length === 0 && products.real_estate_os) {
      return {
        userId,
        mode: "account",
        demonstration: false,
        account,
        platformRole: account.platformRole,
        allowedClientIds: [],
        osPerspective: osPerspectiveFor(account.platformRole),
        products: passwordChangeRequired ? NO_PRODUCTS : products,
        reason: passwordChangeRequired ? "Change the temporary password before continuing." : "No workspace is assigned to this account.",
        recentAuth: false,
        passwordChangeRequired,
      }
    }
    return {
      userId,
      mode: "account",
      demonstration: false,
      account,
      platformRole: account.platformRole,
      allowedClientIds: allowed,
      osPerspective: osPerspectiveFor(account.platformRole),
      products: passwordChangeRequired ? NO_PRODUCTS : products,
      reason: passwordChangeRequired ? "Change the temporary password before continuing." : null,
      recentAuth: false,
      passwordChangeRequired,
    }
  }

  if (!directory.bootstrapComplete) {
    return {
      userId,
      mode: "demonstration",
      demonstration: true,
      account: null,
      platformRole: null,
      allowedClientIds: "all-sandbox",
      osPerspective: null,
      products: DEMO_PRODUCTS,
      reason: null,
      recentAuth: false,
      passwordChangeRequired: false,
    }
  }

  return denied(userId, null, "This signed-in user has no account assignment.")
}

function denied(userId: string, account: AccessContext["account"], reason: string): AccessContext {
  return {
    userId,
    mode: "denied",
    demonstration: false,
    account,
    platformRole: account?.platformRole ?? null,
    allowedClientIds: [],
    osPerspective: null,
    products: NO_PRODUCTS,
    reason,
    recentAuth: false,
    passwordChangeRequired: false,
  }
}

export function clientAllowed(access: AccessContext, clientId: string) {
  if (access.mode === "denied") return false
  if (access.allowedClientIds === "all-sandbox") return true
  return access.allowedClientIds.includes(clientId)
}

function identityFor(state: OsState, access: AccessContext, selectedClientId: string, directory: AccountDirectory) {
  if (access.mode !== "account" || !access.account) {
    return {
      accessAccountId: null as string | null,
      actingPersonId: null as string | null,
      identityMappingStatus: access.demonstration ? "demonstration" as const : null,
      identityMappingReason: null as string | null,
      identityMappingCandidates: [] as string[],
    }
  }
  const mapping = resolvePersonMapping(directory, access.account, selectedClientId, state.people, state.clients)
  return {
    accessAccountId: access.account.id,
    actingPersonId: mapping.status === "mapped" ? mapping.personId : null,
    identityMappingStatus: mapping.status,
    identityMappingReason: mapping.reason,
    identityMappingCandidates: mapping.candidatePersonIds,
  }
}

export function projectOsState(state: OsState, access: AccessContext, directory: AccountDirectory = seedAccountDirectory()): OsState {
  if (access.demonstration) return state
  const allowed = access.allowedClientIds === "all-sandbox"
    ? state.clients.map((row) => row.id)
    : access.allowedClientIds
  const preferred = access.account?.preferences.selectedClientId
  const selected = preferred && allowed.includes(preferred)
    ? preferred
    : allowed.includes(state.selectedClientId) ? state.selectedClientId : (allowed[0] ?? "")
  const perspective = access.osPerspective ?? state.perspective
  const identity = identityFor(state, access, selected, directory)
  const inScope = <T extends { clientId: string }>(rows: T[]) => rows.filter((row) => allowed.includes(row.clientId))
  const scopedTasks = inScope(state.tasks)
  const tasks = perspective === "va"
    ? (identity.actingPersonId ? scopedTasks.filter((row) => row.assignedTo === identity.actingPersonId) : [])
    : scopedTasks
  const taskIds = new Set(tasks.map((row) => row.id))
  const projected = {
    ...state,
    selectedClientId: selected,
    perspective,
    clients: state.clients.filter((row) => allowed.includes(row.id)),
    people: inScope(state.people),
    leads: inScope(state.leads),
    contacts: inScope(state.contacts ?? []),
    properties: inScope(state.properties ?? []),
    leadSources: inScope(state.leadSources ?? []),
    campaigns: inScope(state.campaigns ?? []),
    opportunities: perspective === "va"
      ? inScope(state.opportunities ?? []).filter((row) => Boolean(identity.actingPersonId) && row.assignedVaId === identity.actingPersonId)
      : inScope(state.opportunities ?? []),
    discoveryRuns: inScope(state.discoveryRuns ?? []),
    discoverySchedules: inScope(state.discoverySchedules ?? []),
    datasetImports: inScope(state.datasetImports ?? []),
    adapterUsage: inScope(state.adapterUsage ?? []),
    deals: inScope(state.deals),
    tasks,
    messages: inScope(state.messages),
    documents: inScope(state.documents),
    approvals: perspective === "va" ? inScope(state.approvals).filter((row) => Boolean(row.taskId && taskIds.has(row.taskId))) : inScope(state.approvals),
    notifications: inScope(state.notifications).filter((row) => identity.actingPersonId ? row.userId === identity.actingPersonId : false),
    activities: inScope(state.activities),
    automations: state.automations,
    configs: inScope(state.configs),
    workspaceConfigs: inScope(state.workspaceConfigs),
    configVersions: inScope(state.configVersions),
    reminderLog: state.reminderLog.filter((row) => {
      const approval = state.approvals.find((item) => item.id === row.approvalId)
      return Boolean(approval && allowed.includes(approval.clientId))
    }),
    accessPlatformRole: access.platformRole,
    ...identity,
  }
  return projectSensitiveOsFields(projected, navigationContextFromAccess(access, projected))
}

export function authorizeOsAction(state: OsState, action: OsAction, access: AccessContext, directory: AccountDirectory = seedAccountDirectory()): string | null {
  if (access.mode === "denied") return access.reason || "Access denied."
  if (access.passwordChangeRequired) return "Change the temporary password before continuing."
  if (!access.products.real_estate_os) return "This account cannot open Real Estate OS."
  if (access.mode === "account") {
    if (action.type === "setPerspective") return "Demonstration perspective switching is disabled in account mode."
    if (action.type === "resetSandbox") return "Sandbox reset is disabled in account mode."
    if (action.type === "setClient" || action.type === "openWorkspace" || action.type === "createWorkspace") {
      if (action.type !== "createWorkspace" && !clientAllowed(access, action.clientId)) {
        return "Unauthorized workspace identifier."
      }
      if (action.type === "createWorkspace" && access.platformRole !== "super_admin" && access.platformRole !== "csm") {
        return "This account cannot create a workspace."
      }
    }
    const clientId = "clientId" in action && typeof action.clientId === "string" ? action.clientId : null
    if (clientId && !clientAllowed(access, clientId)) return "Unauthorized workspace identifier."
    if ("dealId" in action && typeof action.dealId === "string" && action.dealId) {
      const deal = state.deals.find((row) => row.id === action.dealId)
      if (deal && !clientAllowed(access, deal.clientId)) return "Unauthorized workspace identifier."
    }
    if ("taskId" in action && typeof action.taskId === "string") {
      const task = state.tasks.find((row) => row.id === action.taskId)
      if (task && !clientAllowed(access, task.clientId)) return "Unauthorized workspace identifier."
    }
    if ("documentId" in action && typeof action.documentId === "string") {
      const document = state.documents.find((row) => row.id === action.documentId)
      if (document && !clientAllowed(access, document.clientId)) return "Unauthorized workspace identifier."
    }
    if ("leadId" in action && typeof action.leadId === "string") {
      const lead = state.leads.find((row) => row.id === action.leadId)
      if (lead && !clientAllowed(access, lead.clientId)) return "Unauthorized workspace identifier."
    }
    if ("campaignId" in action && typeof action.campaignId === "string") {
      const campaign = (state.campaigns ?? []).find((row) => row.id === action.campaignId)
      if (campaign && !clientAllowed(access, campaign.clientId)) return "Unauthorized workspace identifier."
    }
    if ("sourceId" in action && typeof action.sourceId === "string") {
      const source = (state.leadSources ?? []).find((row) => row.id === action.sourceId)
      if (source && !clientAllowed(access, source.clientId)) return "Unauthorized workspace identifier."
    }
    if ("opportunityId" in action && typeof action.opportunityId === "string") {
      const opportunity = (state.opportunities ?? []).find((row) => row.id === action.opportunityId)
      if (opportunity && !clientAllowed(access, opportunity.clientId)) return "Unauthorized workspace identifier."
    }
    if (access.allowedClientIds !== "all-sandbox" && access.allowedClientIds.length === 0) {
      return "No workspace is assigned to this account."
    }
    if (action.type === "savePermissions" && access.platformRole !== "super_admin") {
      return "Only a Super Admin can change workspace security permissions."
    }
    if (access.account && access.mode === "account") {
      const selected = "clientId" in action && typeof action.clientId === "string" && (action.type === "setClient" || action.type === "openWorkspace")
        ? action.clientId
        : (access.account.preferences.selectedClientId && clientAllowed(access, access.account.preferences.selectedClientId)
          ? access.account.preferences.selectedClientId
          : state.selectedClientId)
      if (selected && clientAllowed(access, selected) && action.type !== "setClient" && action.type !== "openWorkspace") {
        const mapping = resolvePersonMapping(directory, access.account, selected, state.people, state.clients)
        if (mapping.status !== "mapped") return mapping.reason || "This account is not mapped to a workspace person."
      }
    }
    const navigationError = authorizeNavigationAction(navigationContextFromAccess(access), action.type)
    if (navigationError) return navigationError
  }
  return null
}

export function prepareAccountOsState(state: OsState, access: AccessContext, directory: AccountDirectory = seedAccountDirectory()): OsState {
  if (access.mode !== "account") return state
  const projected = projectOsState(state, access, directory)
  return {
    ...state,
    selectedClientId: projected.selectedClientId || state.selectedClientId,
    perspective: access.osPerspective ?? state.perspective,
    accessPlatformRole: access.platformRole,
    accessAccountId: projected.accessAccountId ?? access.account?.id ?? null,
    actingPersonId: projected.actingPersonId ?? null,
    identityMappingStatus: projected.identityMappingStatus ?? null,
    identityMappingReason: projected.identityMappingReason ?? null,
    identityMappingCandidates: projected.identityMappingCandidates ?? [],
  }
}

export function publicAccess(access: AccessContext) {
  return {
    mode: access.mode,
    demonstration: access.demonstration,
    platformRole: access.platformRole,
    allowedClientIds: access.allowedClientIds,
    osPerspective: access.osPerspective,
    products: access.products,
    reason: access.reason,
    recentAuth: access.recentAuth,
    passwordChangeRequired: access.passwordChangeRequired,
    account: access.account
      ? {
          id: access.account.id,
          email: access.account.email,
          displayName: access.account.displayName,
          status: access.account.status,
          platformRole: access.account.platformRole,
          workspaceIds: access.account.workspaceIds,
          timezone: access.account.preferences.timezone,
          workingHours: access.account.preferences.workingHours ?? "",
          notificationPreferences: access.account.preferences.notificationPreferences ?? "",
        }
      : null,
  }
}

export function defaultProductsForRole(role: AccessContext["platformRole"]) {
  return role ? roleProductCeiling(role) : NO_PRODUCTS
}
