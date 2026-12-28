import { defaultPermissions, PERMISSION_AREAS, TEAM_ROLES } from "./workspace-defaults.ts"
import type { OsState, PermissionArea, PermissionMatrix, Person, Role, TeamRole } from "./types.ts"

const ROLE_CEILING = defaultPermissions()

function isTeamRole(value: string): value is TeamRole {
  return TEAM_ROLES.includes(value as TeamRole)
}

function isPermissionArea(value: string): value is PermissionArea {
  return PERMISSION_AREAS.includes(value as PermissionArea)
}

export function actingPerson(state: OsState, clientId = state.selectedClientId): Person | null {
  const client = state.clients.find((row) => row.id === clientId)
  if (!client || client.archived) return null
  if (state.actingPersonId) {
    const mapped = state.people.find((row) => row.id === state.actingPersonId && row.clientId === clientId) ?? null
    if (!mapped) return null
    if (mapped.role !== state.perspective && !(state.accessPlatformRole === "super_admin" && mapped.role === "csm")) return null
    return mapped
  }
  if (state.accessAccountId) return null
  return state.people.find((row) => row.clientId === clientId && row.role === state.perspective) ?? null
}

export function workspaceMember(state: OsState, clientId: string, perspective: Role = state.perspective): Person | null {
  const client = state.clients.find((row) => row.id === clientId)
  if (!client || client.archived) return null
  if (state.actingPersonId || state.accessAccountId) {
    const mapped = actingPerson({ ...state, selectedClientId: clientId, perspective }, clientId)
    if (!mapped) return null
    if (perspective === "csm" && client.assignedCsmId && client.assignedCsmId !== mapped.id && state.accessPlatformRole !== "super_admin") return null
    return mapped
  }
  const person = state.people.find((row) => row.clientId === clientId && row.role === perspective) ?? null
  if (!person) return null
  if (perspective === "csm" && client.assignedCsmId && client.assignedCsmId !== person.id) return null
  return person
}

export function activePermissionMatrix(state: OsState, clientId: string): PermissionMatrix | null {
  const current = state.workspaceConfigs.find((row) => row.clientId === clientId) ?? null
  if (!current) return null
  if (current.status === "Published") return current.permissions
  const published = [...state.configVersions]
    .filter((row) => row.clientId === clientId && row.status === "Published")
    .sort((left, right) => right.version - left.version)[0]
  if (published?.snapshot?.permissions) return published.snapshot.permissions
  return current.permissions
}

export function permissionGranted(matrix: PermissionMatrix | null, teamRole: string, area: string) {
  if (!matrix || !isTeamRole(teamRole) || !isPermissionArea(area)) return false
  if (ROLE_CEILING[teamRole][area] !== true) return false
  return matrix[teamRole]?.[area] === true
}

export function actingTeamRole(state: OsState, clientId = state.selectedClientId) {
  if (state.accessPlatformRole === "client_team_member") return "client_user" as const
  return workspaceMember(state, clientId)?.teamRole ?? null
}

export function hasPermission(state: OsState, area: PermissionArea, clientId = state.selectedClientId) {
  const actor = workspaceMember(state, clientId)
  if (!actor || actor.clientId !== state.selectedClientId) return false
  const teamRole = actingTeamRole(state, clientId)
  if (!teamRole) return false
  return permissionGranted(activePermissionMatrix(state, clientId), teamRole, area)
}

export function permissionDeniedReason(state: OsState, area: PermissionArea, clientId = state.selectedClientId) {
  if (!workspaceMember(state, clientId)) return "The acting user is outside the selected client workspace."
  if (!hasPermission(state, area, clientId)) return `The current sandbox role does not have ${area} permission in the active workspace configuration.`
  return null
}

export function clampPermissionMatrix(matrix: PermissionMatrix): PermissionMatrix {
  const next = defaultPermissions()
  for (const role of TEAM_ROLES) {
    for (const area of PERMISSION_AREAS) {
      next[role][area] = matrix[role]?.[area] === true && ROLE_CEILING[role][area] === true
    }
  }
  return next
}

export function validatePermissionMatrix(input: unknown): { permissions?: PermissionMatrix; error?: string } {
  if (!input || typeof input !== "object") return { error: "A permissions matrix is required." }
  const source = input as Record<string, unknown>
  const unknownRoles = Object.keys(source).filter((role) => !isTeamRole(role))
  if (unknownRoles.length) return { error: "Unknown permission roles are denied." }
  const permissions = {} as PermissionMatrix
  for (const role of TEAM_ROLES) {
    const row = source[role]
    if (!row || typeof row !== "object") return { error: "Each team role must include a complete permission row." }
    const values = row as Record<string, unknown>
    const unknownAreas = Object.keys(values).filter((area) => !isPermissionArea(area))
    if (unknownAreas.length) return { error: "Unknown permission areas are denied." }
    permissions[role] = {
      records: false,
      tasks: false,
      documents: false,
      configuration: false,
      reporting: false,
      approvals: false,
      sensitive: false,
    }
    for (const area of PERMISSION_AREAS) {
      if (typeof values[area] !== "boolean") return { error: "Missing or invalid permissions are denied." }
      if (values[area] === true && ROLE_CEILING[role][area] !== true) {
        return { error: "Permission configuration cannot grant authority beyond the role limit." }
      }
      permissions[role][area] = values[area] === true
    }
  }
  return { permissions }
}

export function actionClientId(action: { type: string; clientId?: string }) {
  return typeof action.clientId === "string" ? action.clientId : null
}

export function mismatchedWorkspaceAction(selectedClientId: string, action: { type: string; clientId?: string }) {
  if (action.type === "setClient" || action.type === "openWorkspace" || action.type === "createWorkspace") return false
  const clientId = actionClientId(action)
  return Boolean(clientId && clientId !== selectedClientId)
}
