import { canManageAccounts, isPlatformRole, isProductPermission, looksLikeEmail, roleProductCeiling } from "./roles.ts"
import { isPermanentTestAccountId, isProtectedSuperAdminAccount } from "./test-accounts.ts"
import type {
  AccessContext,
  AccountAction,
  AccountAuditEvent,
  AccountDirectory,
  AccountProfile,
  ProductPermission,
  TeamMemberRequest,
} from "./types.ts"

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function id(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`
}

function nowIso() {
  return new Date().toISOString()
}

function audit(
  directory: AccountDirectory,
  event: Omit<AccountAuditEvent, "id" | "at">,
) {
  directory.audit.unshift({
    id: id("aud"),
    at: nowIso(),
    ...event,
  })
}

function activeSuperAdmins(directory: AccountDirectory) {
  return directory.accounts.filter((row) => row.platformRole === "super_admin" && row.status === "active")
}

function findAccount(directory: AccountDirectory, accountId: string) {
  return directory.accounts.find((row) => row.id === accountId) ?? null
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

function actorAccount(access: AccessContext) {
  return access.account
}

export function isDesignatedTestAccount(account: AccountProfile) {
  return account.designatedTestAccount === true || account.id.startsWith("sim-")
}

function canRequestTeamMembers(access: AccessContext) {
  return access.platformRole === "client_admin" || access.platformRole === "csm" || access.platformRole === "super_admin" || access.demonstration
}

function workspaceAllowed(access: AccessContext, workspaceId: string) {
  if (access.demonstration || access.allowedClientIds === "all-sandbox") return true
  return access.allowedClientIds.includes(workspaceId)
}

function requestHistory(request: TeamMemberRequest, access: AccessContext, status: TeamMemberRequest["status"], note: string) {
  request.status = status
  request.updatedAt = nowIso()
  request.history.unshift({
    at: request.updatedAt,
    actorAccountId: access.account?.id ?? null,
    status,
    note,
  })
}

export function applyAccountAction(
  current: AccountDirectory,
  action: AccountAction,
  access: AccessContext,
): { directory: AccountDirectory; error?: string } {
  const directory = clone(current)
  directory.teamRequests ??= []
  const actor = actorAccount(access)
  const deny = (detail: string, targetAccountId: string | null = null, workspaceId: string | null = null) => {
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId,
      workspaceId,
      action: action.type,
      outcome: "denied",
      detail,
    })
    return { directory, error: detail }
  }

  if (access.mode === "denied") return deny(access.reason || "Access denied.")
  if (access.passwordChangeRequired && action.type !== "completePasswordChange") {
    return deny("Change the temporary password before continuing.")
  }

  if (action.type === "updateOwnProfile") {
    const self = actor ? findAccount(directory, actor.id) : null
    if (!self) return deny("A linked account is required to update a profile.")
    if (!action.displayName.trim()) return deny("A display name is required.")
    self.displayName = action.displayName.trim()
    self.preferences = {
      ...self.preferences,
      timezone: action.timezone.trim() || self.preferences.timezone,
      workingHours: action.workingHours.trim(),
      notificationPreferences: action.notificationPreferences.trim(),
    }
    self.updatedAt = nowIso()
    audit(directory, {
      actorAccountId: self.id,
      actorAuthUserId: access.userId,
      targetAccountId: self.id,
      workspaceId: null,
      action: "profile.updated",
      outcome: "allowed",
      detail: "Non-security profile details updated.",
    })
    return { directory }
  }

  if (action.type === "completePasswordChange") {
    const self = actor ? findAccount(directory, actor.id) : null
    if (!self) return deny("A linked account is required to complete a password change.")
    if (!self.mustChangePassword) return deny("No password change is pending for this account.")
    self.mustChangePassword = false
    self.passwordSetupStatus = "changed"
    self.updatedAt = nowIso()
    audit(directory, {
      actorAccountId: self.id,
      actorAuthUserId: access.userId,
      targetAccountId: self.id,
      workspaceId: null,
      action: "password.changed",
      outcome: "allowed",
      detail: "Password change recorded after an authenticated provider update. No password was stored.",
    })
    return { directory }
  }

  if (action.type === "createTeamRequest") {
    if (!canRequestTeamMembers(access)) return deny("Only a Client Administrator or assigned Client Services Manager can request a team member.")
    const email = normalizeEmail(action.email)
    if (!action.fullName.trim() || !email.includes("@") || !action.responsibilities.trim() || !action.justification.trim()) {
      return deny("A team request needs a name, email, responsibilities, and business justification.")
    }
    if (!isPlatformRole(action.requestedRole) || action.requestedRole === "super_admin") {
      return deny("That requested role cannot be granted through a team request.")
    }
    if (!workspaceAllowed(access, action.workspaceId)) return deny("Unauthorized workspace identifier.", null, action.workspaceId)
    if (directory.accounts.some((row) => row.email === email) || directory.teamRequests.some((row) => row.email === email && row.status !== "rejected")) {
      return deny("An account or open request already uses that email.")
    }
    const createdAt = nowIso()
    const startStatus = access.platformRole === "csm" || access.platformRole === "super_admin" || access.demonstration
      ? "super_admin_review"
      : "csm_review"
    const request: TeamMemberRequest = {
      id: id("req"),
      fullName: action.fullName.trim(),
      email,
      requestedRole: action.requestedRole,
      workspaceId: action.workspaceId,
      responsibilities: action.responsibilities.trim(),
      justification: action.justification.trim(),
      status: startStatus,
      rejectionReason: null,
      requesterAccountId: actor?.id ?? null,
      requesterAuthUserId: access.userId,
      csmReviewerAccountId: startStatus === "super_admin_review" ? actor?.id ?? null : null,
      superAdminAccountId: null,
      provisionedAccountId: null,
      createdAt,
      updatedAt: createdAt,
      history: [{
        at: createdAt,
        actorAccountId: actor?.id ?? null,
        status: startStatus,
        note: startStatus === "csm_review"
          ? "Request submitted for Client Services Manager review. Access is not granted."
          : "Request submitted for Super Admin review. Access is not granted.",
      }],
    }
    directory.teamRequests.unshift(request)
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: null,
      workspaceId: action.workspaceId,
      action: "team.requested",
      outcome: "allowed",
      detail: "Team member request recorded. No account was provisioned and no email was sent.",
    })
    return { directory }
  }

  if (action.type === "reviewTeamRequest") {
    const request = directory.teamRequests.find((row) => row.id === action.requestId)
    if (!request) return deny("Unknown team request.")
    if (!workspaceAllowed(access, request.workspaceId)) return deny("Unauthorized workspace identifier.", null, request.workspaceId)
    if (action.decision === "reject" && !action.reason?.trim()) return deny("A rejection reason is required.")
    if (request.status === "csm_review" || request.status === "requested") {
      if (access.platformRole !== "csm" && access.platformRole !== "super_admin" && !access.demonstration) {
        return deny("Only an assigned Client Services Manager can complete CSM review.")
      }
      request.csmReviewerAccountId = actor?.id ?? null
      if (action.decision === "reject") {
        request.rejectionReason = action.reason!.trim()
        requestHistory(request, access, "rejected", request.rejectionReason)
      } else {
        requestHistory(request, access, "super_admin_review", "CSM review completed. Access is not granted.")
      }
    } else if (request.status === "super_admin_review") {
      if (!canManageAccounts(access.platformRole, access.demonstration)) {
        return deny("Only a Super Admin can approve requested security permissions.")
      }
      request.superAdminAccountId = actor?.id ?? null
      if (action.decision === "reject") {
        request.rejectionReason = action.reason!.trim()
        requestHistory(request, access, "rejected", request.rejectionReason)
      } else {
        requestHistory(request, access, "approved", "Super Admin approved the requested security permissions. Provisioning is still required.")
      }
    } else {
      return deny("That team request cannot be reviewed in its current status.")
    }
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: request.provisionedAccountId,
      workspaceId: request.workspaceId,
      action: "team.reviewed",
      outcome: "allowed",
      detail: `Team request moved to ${request.status}. Access was not granted by review alone.`,
    })
    return { directory }
  }

  if (action.type === "provisionTeamRequest") {
    if (!canManageAccounts(access.platformRole, access.demonstration)) {
      return deny("Only a Super Admin can provision a requested account.")
    }
    const request = directory.teamRequests.find((row) => row.id === action.requestId)
    if (!request) return deny("Unknown team request.")
    if (!action.confirm) return deny("Confirm provisioning before continuing.")
    if (request.status !== "approved") return deny("Only an approved request can be provisioned.")
    if (directory.accounts.some((row) => row.email === request.email)) return deny("An account with that email already exists.")
    const created: AccountProfile = {
      id: id("acct"),
      authUserId: null,
      email: request.email,
      displayName: request.fullName,
      platformRole: request.requestedRole,
      status: "invitation_pending",
      workspaceIds: [request.workspaceId],
      permissionOverrides: {},
      preferences: { timezone: "America/New_York" },
      createdAt: nowIso(),
      updatedAt: nowIso(),
      kind: "test",
      designatedTestAccount: false,
      passwordSetupStatus: "not_set",
      mustChangePassword: false,
    }
    directory.accounts.push(created)
    directory.invitations.unshift({
      id: id("inv"),
      accountId: created.id,
      email: created.email,
      status: "pending",
      createdAt: created.createdAt,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      simulated: true,
    })
    request.provisionedAccountId = created.id
    requestHistory(request, access, "provisioned", "Account record created as invitation pending. No email was sent and no Auth user was created.")
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: created.id,
      workspaceId: request.workspaceId,
      action: "team.provisioned",
      outcome: "allowed",
      detail: "Approved request provisioned as a local invitation. No email was sent.",
    })
    return { directory }
  }

  if (!canManageAccounts(access.platformRole, access.demonstration)) {
    return deny("Only a Super Admin can manage accounts.")
  }
  if (action.type === "simulateRecovery") {
    const email = normalizeEmail(action.email)
    if (!email.includes("@")) return deny("A valid email is required for recovery simulation.")
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: directory.accounts.find((row) => row.email === email)?.id ?? null,
      workspaceId: null,
      action: "recovery.simulated",
      outcome: "allowed",
      detail: "Password recovery was simulated. No email was sent.",
    })
    return { directory }
  }

  if (action.type === "inviteAccount") {
    const email = normalizeEmail(action.email)
    if (!email.includes("@") || !action.displayName.trim()) return deny("Invitation requires a name and email.")
    if (!isPlatformRole(action.platformRole)) return deny("Unknown platform roles are denied.")
    if (directory.accounts.some((row) => row.email === email)) return deny("An account with that email already exists.")
    if (action.platformRole === "super_admin" && access.platformRole !== "super_admin" && !access.demonstration) {
      return deny("Platform privilege cannot be self-assigned.")
    }
    const created: AccountProfile = {
      id: id("acct"),
      authUserId: null,
      email,
      displayName: action.displayName.trim(),
      platformRole: action.platformRole,
      status: "invitation_pending",
      workspaceIds: [...new Set(action.workspaceIds)],
      permissionOverrides: {},
      preferences: { timezone: "America/New_York" },
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }
    directory.accounts.push(created)
    directory.invitations.unshift({
      id: id("inv"),
      accountId: created.id,
      email,
      status: "pending",
      createdAt: created.createdAt,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      simulated: true,
    })
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: created.id,
      workspaceId: created.workspaceIds[0] ?? null,
      action: "invitation.created",
      outcome: "allowed",
      detail: "Invitation recorded in sandbox simulation. No email was sent and no password was stored.",
    })
    return { directory }
  }

  if (action.type === "simulateActivate") {
    const target = findAccount(directory, action.accountId)
    if (!target) return deny("Unknown account.", action.accountId)
    if (target.status !== "invitation_pending") return deny("Only a pending invitation can be activated.", target.id)
    target.status = "active"
    target.updatedAt = nowIso()
    for (const invitation of directory.invitations) {
      if (invitation.accountId === target.id && invitation.status === "pending") invitation.status = "accepted"
    }
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: target.id,
      workspaceId: target.workspaceIds[0] ?? null,
      action: "account.activated",
      outcome: "allowed",
      detail: "Sandbox activation recorded. No live authentication user was created.",
    })
    return { directory }
  }

  if (action.type === "assignPlatformRole") {
    const target = findAccount(directory, action.accountId)
    if (!target) return deny("Unknown account.", action.accountId)
    if (!isPlatformRole(action.platformRole)) return deny("Unknown platform roles are denied.", target.id)
    if (actor && target.id === actor.id && action.platformRole !== target.platformRole) {
      return deny("Accounts cannot change their own platform role.", target.id)
    }
    if (target.platformRole === "super_admin" && action.platformRole !== "super_admin" && activeSuperAdmins(directory).length <= 1) {
      return deny("The last active Super Admin cannot be removed.", target.id)
    }
    target.platformRole = action.platformRole
    target.updatedAt = nowIso()
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: target.id,
      workspaceId: null,
      action: "role.changed",
      outcome: "allowed",
      detail: `Platform role set to ${action.platformRole}.`,
    })
    return { directory }
  }

  if (action.type === "assignWorkspaces") {
    const target = findAccount(directory, action.accountId)
    if (!target) return deny("Unknown account.", action.accountId)
    target.workspaceIds = [...new Set(action.workspaceIds)]
    target.updatedAt = nowIso()
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: target.id,
      workspaceId: target.workspaceIds[0] ?? null,
      action: "membership.changed",
      outcome: "allowed",
      detail: "Workspace memberships updated.",
    })
    return { directory }
  }

  if (action.type === "assignWorkspaceStaff") {
    const assignment = directory.assignments.find((row) => row.workspaceId === action.workspaceId)
    if (assignment) {
      assignment.csmAccountIds = [...new Set(action.csmAccountIds)]
      assignment.vaAccountIds = [...new Set(action.vaAccountIds)]
    } else {
      directory.assignments.push({
        workspaceId: action.workspaceId,
        csmAccountIds: [...new Set(action.csmAccountIds)],
        vaAccountIds: [...new Set(action.vaAccountIds)],
      })
    }
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: null,
      workspaceId: action.workspaceId,
      action: "workspace.staff.changed",
      outcome: "allowed",
      detail: "Assigned CSMs and VAs updated.",
    })
    return { directory }
  }

  if (action.type === "setPermissionOverride") {
    const target = findAccount(directory, action.accountId)
    if (!target) return deny("Unknown account.", action.accountId)
    if (!isProductPermission(action.permission)) return deny("Unknown permissions are denied.", target.id)
    const ceiling = roleProductCeiling(target.platformRole)
    if (action.granted === true && ceiling[action.permission] !== true) {
      return deny("Permission overrides cannot exceed the role ceiling.", target.id)
    }
    if (action.granted === null) delete target.permissionOverrides[action.permission]
    else target.permissionOverrides[action.permission] = action.granted
    target.updatedAt = nowIso()
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: target.id,
      workspaceId: null,
      action: "permission.changed",
      outcome: "allowed",
      detail: `Override for ${action.permission} updated.`,
    })
    return { directory }
  }

  if (action.type === "suspendAccount") {
    const target = findAccount(directory, action.accountId)
    if (!target) return deny("Unknown account.", action.accountId)
    if (actor && target.id === actor.id) return deny("Accounts cannot suspend themselves.", target.id)
    if (target.platformRole === "super_admin" && target.status === "active" && activeSuperAdmins(directory).length <= 1) {
      return deny("The last active Super Admin cannot be suspended.", target.id)
    }
    target.status = "suspended"
    target.updatedAt = nowIso()
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: target.id,
      workspaceId: null,
      action: "account.suspended",
      outcome: "allowed",
      detail: "Account suspended.",
    })
    return { directory }
  }

  if (action.type === "reactivateAccount") {
    const target = findAccount(directory, action.accountId)
    if (!target) return deny("Unknown account.", action.accountId)
    if (target.status !== "suspended") return deny("Only a suspended account can be reactivated.", target.id)
    target.status = "active"
    target.updatedAt = nowIso()
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: target.id,
      workspaceId: null,
      action: "account.reactivated",
      outcome: "allowed",
      detail: "Account reactivated.",
    })
    return { directory }
  }

  if (action.type === "bindAuthUser") {
    if (!access.demonstration && access.platformRole !== "super_admin") {
      return deny("Only a Super Admin can bind an authenticated user id.")
    }
    const target = findAccount(directory, action.accountId)
    if (!target) return deny("Unknown account.", action.accountId)
    if (!action.authUserId.trim()) return deny("A stable authenticated user id is required.", target.id)
    if (looksLikeEmail(action.authUserId)) return deny("An email address is not proof of identity. Link the verified signed-in account instead.", target.id)
    if (directory.accounts.some((row) => row.authUserId === action.authUserId && row.id !== target.id)) {
      return deny("That authenticated user id is already linked.", target.id)
    }
    target.authUserId = action.authUserId.trim()
    target.updatedAt = nowIso()
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: target.id,
      workspaceId: null,
      action: "auth.bound",
      outcome: "allowed",
      detail: "Authenticated user id bound. Email was not used as the identity key.",
    })
    return { directory }
  }

  if (action.type === "linkAuthenticatedAccount") {
    if (!access.demonstration && access.platformRole !== "super_admin") {
      return deny("Only a Super Admin can link an authenticated account.")
    }
    const target = findAccount(directory, action.accountId)
    if (!target) return deny("Unknown account.", action.accountId)
    if (!action.confirm) return deny("Confirm the account link before continuing.", target.id)
    if (action.source !== "current_session") {
      return deny("Only the current verified sign-in can be linked from this screen.", target.id)
    }
    const authUserId = access.userId.trim()
    if (!authUserId) return deny("A verified authenticated user id is required.", target.id)
    if (looksLikeEmail(authUserId)) return deny("An email address is not proof of identity.", target.id)
    if (directory.accounts.some((row) => row.authUserId === authUserId && row.id !== target.id)) {
      return deny("That authenticated identity is already linked to another account.", target.id)
    }
    target.authUserId = authUserId
    target.updatedAt = nowIso()
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: target.id,
      workspaceId: null,
      action: "auth.linked",
      outcome: "allowed",
      detail: "Current verified sign-in linked. Email was not used as the identity key.",
    })
    return { directory }
  }

  if (action.type === "recordTestProvisioning" || action.type === "recordTemporaryAccess" || action.type === "revokeTemporaryAccess") {
    if (!access.recentAuth) return deny("Sign in again before changing test-account credentials.")
    const target = findAccount(directory, action.accountId)
    if (!target) return deny("Unknown account.", action.accountId)
    if (isProtectedSuperAdminAccount(target)) return deny("The Super Admin account cannot be used as a test account.", target.id)
    if (!isDesignatedTestAccount(target)) return deny("Temporary passwords are limited to designated sandbox test accounts.", target.id)
    if (!action.confirm) return deny("Confirm the target test account before continuing.", target.id)
    if (action.type === "recordTestProvisioning") {
      if (!action.authUserId.trim() || looksLikeEmail(action.authUserId)) {
        return deny("A verified Auth user id from the provider is required.", target.id)
      }
      if (directory.accounts.some((row) => row.authUserId === action.authUserId && row.id !== target.id)) {
        return deny("That authenticated identity is already linked to another account.", target.id)
      }
      target.authUserId = action.authUserId.trim()
      target.kind = "test"
      target.designatedTestAccount = true
      target.status = target.status === "invitation_pending" ? "active" : target.status
    }
    if (action.type === "revokeTemporaryAccess") {
      if (target.authUserId?.startsWith("mock-auth-")) target.authUserId = null
      target.passwordSetupStatus = "revoked"
      target.mustChangePassword = false
      target.temporaryAccessExpiresAt = nowIso()
      target.updatedAt = nowIso()
      audit(directory, {
        actorAccountId: actor?.id ?? null,
        actorAuthUserId: access.userId,
        targetAccountId: target.id,
        workspaceId: null,
        action: "test.access.revoked",
        outcome: "allowed",
        detail: "Temporary test access revoked. No password was stored.",
      })
      return { directory }
    }
    const permanent = Boolean(action.permanent) || isPermanentTestAccountId(target.id)
    target.passwordSetupStatus = permanent ? "changed" : "temporary"
    target.mustChangePassword = !permanent
    target.temporaryAccessExpiresAt = permanent ? null : action.expiresAt
    target.updatedAt = nowIso()
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: target.id,
      workspaceId: null,
      action: action.type === "recordTestProvisioning" ? "test.login.provisioned" : "test.password.assigned",
      outcome: "allowed",
      detail: permanent
        ? "Reusable test access recorded. The password was shown once and was not stored."
        : "Temporary test access recorded. The password was shown once and was not stored.",
    })
    return { directory }
  }

  if (action.type === "completeBootstrap") {
    if (!access.demonstration && access.platformRole !== "super_admin") {
      return deny("Only the local demonstration operator or a Super Admin can complete first-administrator setup.")
    }
    if (!action.confirm) return deny("Confirm first Super Admin setup before continuing.")
    if (directory.bootstrapComplete) return deny("Super Admin bootstrap is already complete.")
    if (directory.accounts.some((row) => row.authUserId === access.userId)) {
      return deny("This signed-in identity is already linked to an account.")
    }
    const created: AccountProfile = {
      id: "owner-super-admin",
      authUserId: access.userId,
      email: action.verifiedEmail?.trim() || "signed-in-administrator",
      displayName: action.displayName.trim() || "First Super Admin",
      platformRole: "super_admin",
      status: "active",
      workspaceIds: [...new Set(directory.assignments.map((row) => row.workspaceId))],
      permissionOverrides: {},
      preferences: { timezone: "America/New_York" },
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }
    if (directory.accounts.some((row) => row.id === created.id)) {
      return deny("The first Super Admin account record already exists.")
    }
    directory.accounts.push(created)
    directory.bootstrapComplete = true
    audit(directory, {
      actorAccountId: actor?.id ?? null,
      actorAuthUserId: access.userId,
      targetAccountId: created.id,
      workspaceId: null,
      action: "bootstrap.completed",
      outcome: "allowed",
      detail: "First Super Admin linked from the verified session. Synthetic personas were not migrated.",
    })
    return { directory }
  }

  if (action.type === "mapAccountPerson") {
    return deny("Account-to-person mapping must be saved through the account directory.")
  }
  return deny("Unknown account action.")
}

export function effectiveProducts(account: AccountProfile): Record<ProductPermission, boolean> {
  const ceiling = roleProductCeiling(account.platformRole)
  const next = { ...ceiling }
  for (const permission of Object.keys(account.permissionOverrides) as ProductPermission[]) {
    const override = account.permissionOverrides[permission]
    if (override === false) next[permission] = false
    if (override === true && ceiling[permission] === true) next[permission] = true
  }
  return next
}

export function publicAccount(account: AccountProfile) {
  return {
    id: account.id,
    authUserId: account.authUserId,
    email: account.email,
    displayName: account.displayName,
    platformRole: account.platformRole,
    status: account.status,
    workspaceIds: account.workspaceIds,
    permissionOverrides: account.permissionOverrides,
    preferences: account.preferences,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
    kind: account.kind ?? (account.id.startsWith("sim-") ? "synthetic" : account.id === "owner-super-admin" ? "administrator" : "test"),
    designatedTestAccount: isDesignatedTestAccount(account),
    passwordSetupStatus: account.passwordSetupStatus ?? (account.authUserId ? "changed" : "not_set"),
    temporaryAccessExpiresAt: account.temporaryAccessExpiresAt ?? null,
    mustChangePassword: Boolean(account.mustChangePassword),
    lastLoginAt: account.lastLoginAt ?? null,
  }
}

export function publicTeamMember(account: AccountProfile) {
  return {
    id: account.id,
    displayName: account.displayName,
    platformRole: account.platformRole,
    status: account.status,
    workspaceIds: account.workspaceIds,
    kind: publicAccount(account).kind,
  }
}

export function visibleTeamRequests(directory: AccountDirectory, access: AccessContext) {
  if (canManageAccounts(access.platformRole, access.demonstration)) return directory.teamRequests
  return directory.teamRequests.filter((row) => workspaceAllowed(access, row.workspaceId) && (
    row.requesterAccountId === access.account?.id || access.platformRole === "csm" || access.platformRole === "client_admin"
  ))
}

export function recordRecoveryRequested(directory: AccountDirectory) {
  audit(directory, {
    actorAccountId: null,
    actorAuthUserId: null,
    targetAccountId: null,
    workspaceId: null,
    action: "recovery.requested",
    outcome: "allowed",
    detail: "A password recovery request was submitted. Delivery was not verified. No email address or token was stored.",
  })
  return directory
}

export function recordRecoveryDenied(directory: AccountDirectory, detail: string) {
  audit(directory, {
    actorAccountId: null,
    actorAuthUserId: null,
    targetAccountId: null,
    workspaceId: null,
    action: "recovery.denied",
    outcome: "denied",
    detail,
  })
  return directory
}

export function recordRecoveryCompleted(directory: AccountDirectory, access: AccessContext) {
  const self = access.account ? findAccount(directory, access.account.id) : null
  if (!self) return { directory, error: "A linked account is required to record password recovery." }
  audit(directory, {
    actorAccountId: self.id,
    actorAuthUserId: access.userId,
    targetAccountId: self.id,
    workspaceId: null,
    action: "password.reset.completed",
    outcome: "allowed",
    detail: "Password recovery completed through the authentication provider. Role, memberships, and account identity were not changed. No password was stored.",
  })
  return { directory }
}

export function recordOwnPasswordChange(directory: AccountDirectory, access: AccessContext) {
  const self = access.account ? findAccount(directory, access.account.id) : null
  if (!self) return { directory, error: "A linked account is required to record a password change." }
  audit(directory, {
    actorAccountId: self.id,
    actorAuthUserId: access.userId,
    targetAccountId: self.id,
    workspaceId: null,
    action: "password.changed",
    outcome: "allowed",
    detail: "Authenticated password change recorded. No password was stored.",
  })
  return { directory }
}

export function searchAccounts(directory: AccountDirectory, query: string, status?: string, role?: string) {
  const needle = query.trim().toLowerCase()
  return directory.accounts.filter((row) => {
    if (status && row.status !== status) return false
    if (role && row.platformRole !== role) return false
    if (!needle) return true
    return [row.displayName, row.email, row.id, row.platformRole].some((value) => value.toLowerCase().includes(needle))
  }).map(publicAccount)
}
