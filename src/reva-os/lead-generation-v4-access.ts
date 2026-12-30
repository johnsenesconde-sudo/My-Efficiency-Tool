import type { AccessContext } from "../accounts/types.ts"
import { clientAllowed } from "../accounts/authorize.ts"

export function canUseLeadGeneration(access: AccessContext, clientId: string) {
  if (access.mode === "denied") return access.reason || "Access denied."
  if (access.passwordChangeRequired) return "Change the temporary password before continuing."
  if (!access.products.real_estate_os) return "This account cannot open Real Estate OS."
  if (!clientId) return "A workspace is required."
  if (!clientAllowed(access, clientId)) return "Unauthorized workspace identifier."
  return null
}

export function canRunLeadGeneration(access: AccessContext) {
  if (access.demonstration) return true
  return access.platformRole === "super_admin" || access.platformRole === "csm" || access.platformRole === "client_admin" || access.platformRole === "client_team_member"
}

export function canReviewLeadGeneration(access: AccessContext) {
  if (access.demonstration) return true
  return access.platformRole === "super_admin" || access.platformRole === "csm" || access.platformRole === "client_admin"
}

export function canTestLeadGeneration(access: AccessContext) {
  return access.platformRole === "super_admin"
}
