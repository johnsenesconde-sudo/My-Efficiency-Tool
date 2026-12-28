import type { AccessContext } from "../accounts/types.ts"
import { clientAllowed } from "../accounts/authorize.ts"

export function canUseLeadEnrichment(access: AccessContext, clientId: string) {
  if (access.mode === "denied") return access.reason || "Access denied."
  if (access.passwordChangeRequired) return "Change the temporary password before continuing."
  if (!access.products.real_estate_os) return "This account cannot open Real Estate OS."
  if (!clientId) return "A workspace is required."
  if (!clientAllowed(access, clientId)) return "Unauthorized workspace identifier."
  const role = access.platformRole
  if (access.demonstration) return null
  if (role === "super_admin" || role === "csm" || role === "client_admin" || role === "client_team_member" || role === "va") return null
  return "This account cannot use Lead Enrichment."
}

export function canReviewLeadEnrichment(access: AccessContext) {
  if (access.demonstration) return true
  return access.platformRole === "super_admin" || access.platformRole === "csm" || access.platformRole === "client_admin"
}

export function canConfigureLeadEnrichment(access: AccessContext) {
  return access.demonstration || access.platformRole === "super_admin"
}

export function canViewAutomationSecrets(access: AccessContext) {
  return access.platformRole === "super_admin"
}
