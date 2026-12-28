export type PlatformRole =
  | "super_admin"
  | "csm"
  | "client_admin"
  | "client_team_member"
  | "va"

export type AccountStatus = "active" | "invitation_pending" | "suspended"

export type AccountKind = "administrator" | "synthetic" | "test"

export type PasswordSetupStatus = "not_set" | "temporary" | "changed" | "revoked"

export type TeamRequestStatus =
  | "requested"
  | "csm_review"
  | "super_admin_review"
  | "approved"
  | "rejected"
  | "provisioned"

export type ProductPermission =
  | "command_center"
  | "email_assistant"
  | "real_estate_os"
  | "account_admin"
  | "integrations"

export type AccountProfile = {
  id: string
  authUserId: string | null
  email: string
  displayName: string
  platformRole: PlatformRole
  status: AccountStatus
  workspaceIds: string[]
  permissionOverrides: Partial<Record<ProductPermission, boolean>>
  preferences: {
    timezone: string
    selectedClientId?: string
    workingHours?: string
    notificationPreferences?: string
  }
  createdAt: string
  updatedAt: string
  kind?: AccountKind
  designatedTestAccount?: boolean
  passwordSetupStatus?: PasswordSetupStatus
  temporaryAccessExpiresAt?: string | null
  mustChangePassword?: boolean
  lastLoginAt?: string | null
}

export type WorkspaceAssignment = {
  workspaceId: string
  csmAccountIds: string[]
  vaAccountIds: string[]
}

export type PersonMappingSource = "explicit" | "unique_legacy" | "designated_test"

export type PersonMapping = {
  accountId: string
  workspaceId: string
  personId: string
  source: PersonMappingSource
}

export type PersonMappingReport = {
  accountId: string
  workspaceId: string
  status: "mapped" | "ambiguous" | "unmapped"
  personId: string | null
  source: PersonMappingSource | null
  candidatePersonIds: string[]
  reason: string | null
}

export type InvitationRecord = {
  id: string
  accountId: string
  email: string
  status: "pending" | "accepted" | "revoked" | "expired"
  createdAt: string
  expiresAt: string
  simulated: true
}

export type AccountAuditEvent = {
  id: string
  at: string
  actorAccountId: string | null
  actorAuthUserId: string | null
  targetAccountId: string | null
  workspaceId: string | null
  action: string
  outcome: "allowed" | "denied"
  detail: string
}

export type TeamMemberRequest = {
  id: string
  fullName: string
  email: string
  requestedRole: PlatformRole
  workspaceId: string
  responsibilities: string
  justification: string
  status: TeamRequestStatus
  rejectionReason: string | null
  requesterAccountId: string | null
  requesterAuthUserId: string
  csmReviewerAccountId: string | null
  superAdminAccountId: string | null
  provisionedAccountId: string | null
  createdAt: string
  updatedAt: string
  history: { at: string; actorAccountId: string | null; status: TeamRequestStatus; note: string }[]
}

export type AccountDirectory = {
  version: 1
  environment: "sandbox"
  bootstrapComplete: boolean
  accounts: AccountProfile[]
  assignments: WorkspaceAssignment[]
  invitations: InvitationRecord[]
  teamRequests: TeamMemberRequest[]
  personMappings?: PersonMapping[]
  audit: AccountAuditEvent[]
}

export type AccountAction =
  | { type: "inviteAccount"; email: string; displayName: string; platformRole: PlatformRole; workspaceIds: string[] }
  | { type: "simulateActivate"; accountId: string }
  | { type: "assignPlatformRole"; accountId: string; platformRole: PlatformRole }
  | { type: "assignWorkspaces"; accountId: string; workspaceIds: string[] }
  | { type: "assignWorkspaceStaff"; workspaceId: string; csmAccountIds: string[]; vaAccountIds: string[] }
  | { type: "setPermissionOverride"; accountId: string; permission: ProductPermission; granted: boolean | null }
  | { type: "suspendAccount"; accountId: string }
  | { type: "reactivateAccount"; accountId: string }
  | { type: "simulateRecovery"; email: string }
  | { type: "bindAuthUser"; accountId: string; authUserId: string }
  | { type: "linkAuthenticatedAccount"; accountId: string; confirm: boolean; source: "current_session" }
  | { type: "completeBootstrap"; confirm: boolean; displayName: string; verifiedEmail: string | null }
  | { type: "updateOwnProfile"; displayName: string; timezone: string; workingHours: string; notificationPreferences: string }
  | { type: "completePasswordChange" }
  | { type: "createTeamRequest"; fullName: string; email: string; requestedRole: PlatformRole; workspaceId: string; responsibilities: string; justification: string }
  | { type: "reviewTeamRequest"; requestId: string; decision: "approve" | "reject"; reason?: string }
  | { type: "provisionTeamRequest"; requestId: string; confirm: boolean }
  | { type: "recordTestProvisioning"; accountId: string; authUserId: string; expiresAt: string; confirm: boolean; permanent?: boolean }
  | { type: "recordTemporaryAccess"; accountId: string; expiresAt: string; confirm: boolean; permanent?: boolean }
  | { type: "revokeTemporaryAccess"; accountId: string; confirm: boolean }
  | { type: "mapAccountPerson"; accountId: string; workspaceId: string; personId: string }

export type AccessMode = "demonstration" | "account" | "denied"

export type AccessContext = {
  userId: string
  mode: AccessMode
  demonstration: boolean
  account: AccountProfile | null
  platformRole: PlatformRole | null
  allowedClientIds: string[] | "all-sandbox"
  osPerspective: "client" | "va" | "csm" | null
  products: Record<ProductPermission, boolean>
  reason: string | null
  recentAuth: boolean
  passwordChangeRequired: boolean
}
