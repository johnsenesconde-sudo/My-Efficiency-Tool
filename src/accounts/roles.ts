import type { PlatformRole, ProductPermission } from "./types.ts"

export const PLATFORM_ROLES: PlatformRole[] = [
  "super_admin",
  "csm",
  "client_admin",
  "client_team_member",
  "va",
]

export const PRODUCT_PERMISSIONS: ProductPermission[] = [
  "command_center",
  "email_assistant",
  "real_estate_os",
  "account_admin",
  "integrations",
]

const ROLE_PRODUCTS: Record<PlatformRole, Record<ProductPermission, boolean>> = {
  super_admin: {
    command_center: true,
    email_assistant: true,
    real_estate_os: true,
    account_admin: true,
    integrations: true,
  },
  csm: {
    command_center: false,
    email_assistant: false,
    real_estate_os: true,
    account_admin: false,
    integrations: false,
  },
  client_admin: {
    command_center: false,
    email_assistant: false,
    real_estate_os: true,
    account_admin: false,
    integrations: false,
  },
  client_team_member: {
    command_center: false,
    email_assistant: false,
    real_estate_os: true,
    account_admin: false,
    integrations: false,
  },
  va: {
    command_center: false,
    email_assistant: false,
    real_estate_os: true,
    account_admin: false,
    integrations: false,
  },
}

export function isPlatformRole(value: string): value is PlatformRole {
  return PLATFORM_ROLES.includes(value as PlatformRole)
}

export function isProductPermission(value: string): value is ProductPermission {
  return PRODUCT_PERMISSIONS.includes(value as ProductPermission)
}

export function roleProductCeiling(role: PlatformRole): Record<ProductPermission, boolean> {
  return { ...ROLE_PRODUCTS[role] }
}

export function osPerspectiveFor(role: PlatformRole): "client" | "va" | "csm" {
  if (role === "va") return "va"
  if (role === "csm" || role === "super_admin") return "csm"
  return "client"
}

export function canManageAccounts(role: PlatformRole | null, demonstration: boolean) {
  return demonstration || role === "super_admin"
}

export const ROLE_LABELS: Record<PlatformRole, string> = {
  super_admin: "Super Admin",
  csm: "Client Services Manager",
  client_admin: "Client Administrator",
  client_team_member: "Client Team Member",
  va: "Virtual Assistant",
}

export const STATUS_LABELS: Record<"active" | "invitation_pending" | "suspended", string> = {
  active: "Active",
  invitation_pending: "Invitation pending",
  suspended: "Suspended",
}

export const PERMISSION_LABELS: Record<ProductPermission, string> = {
  command_center: "Command Center",
  email_assistant: "Email Assistant",
  real_estate_os: "Real Estate OS",
  account_admin: "Account Administration",
  integrations: "Integrations",
}

export function looksLikeEmail(value: string) {
  return value.includes("@")
}

export function isMockAuthUserId(value: string | null | undefined) {
  return Boolean(value?.startsWith("mock-auth-"))
}

export function linkingLabel(authUserId: string | null | undefined) {
  if (!authUserId) return "Not linked"
  if (isMockAuthUserId(authUserId)) return "Mock link, cannot sign in"
  return "Linked"
}
