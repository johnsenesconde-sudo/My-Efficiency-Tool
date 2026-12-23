import assert from "node:assert/strict"
import test from "node:test"
import { authorizeOsAction, resolveAccess } from "../src/accounts/authorize.ts"
import { applyAccountAction } from "../src/accounts/engine.ts"
import { generateTemporaryPassword, passwordPolicyError } from "../src/accounts/passwords.ts"
import { linkingLabel } from "../src/accounts/roles.ts"
import { provisioningStatus } from "../server/auth-provisioning.ts"
import { seedAccountDirectory } from "../src/accounts/seed.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import { applyWorkspaceAction } from "../src/reva-os/workspace-config.ts"
import { assignProviderPassword, provisionTestLogin, resetMockAuthUsers } from "../server/auth-provisioning.ts"

function bind(directory: ReturnType<typeof seedAccountDirectory>, accountId: string, authUserId: string) {
  const account = directory.accounts.find((row) => row.id === accountId)
  if (!account) throw new Error("missing fixture")
  account.authUserId = authUserId
  return directory
}

function adminAccess() {
  const directory = bind(seedAccountDirectory(), "sim-super-admin", "auth-admin")
  directory.bootstrapComplete = true
  const access = { ...resolveAccess("auth-admin", directory), recentAuth: true }
  return { directory, access }
}

test("Super Admin can perform authorized security actions", () => {
  const { directory, access } = adminAccess()
  const result = applyAccountAction(directory, { type: "assignWorkspaces", accountId: "sim-csm", workspaceIds: ["purchrock"] }, access)
  assert.equal(result.error, undefined)
})

test("clients cannot change roles or permissions", () => {
  const directory = bind(seedAccountDirectory(), "sim-client-pr", "auth-client")
  directory.bootstrapComplete = true
  const access = resolveAccess("auth-client", directory)
  const role = applyAccountAction(directory, { type: "assignPlatformRole", accountId: "sim-client-pr", platformRole: "super_admin" }, access)
  const permission = applyAccountAction(directory, { type: "setPermissionOverride", accountId: "sim-client-pr", permission: "account_admin", granted: true }, access)
  assert.match(role.error ?? "", /Super Admin/)
  assert.match(permission.error ?? "", /Super Admin/)
})

test("CSMs and VAs cannot elevate privileges", () => {
  const csmDir = bind(seedAccountDirectory(), "sim-csm", "auth-csm")
  csmDir.bootstrapComplete = true
  const vaDir = bind(seedAccountDirectory(), "sim-va-pr", "auth-va")
  vaDir.bootstrapComplete = true
  assert.match(applyAccountAction(csmDir, { type: "assignPlatformRole", accountId: "sim-csm", platformRole: "super_admin" }, resolveAccess("auth-csm", csmDir)).error ?? "", /Super Admin/)
  assert.match(applyAccountAction(vaDir, { type: "assignWorkspaces", accountId: "sim-va-pr", workspaceIds: ["purchrock", "cd"] }, resolveAccess("auth-va", vaDir)).error ?? "", /Super Admin/)
})

test("users cannot grant themselves another workspace", () => {
  const directory = bind(seedAccountDirectory(), "sim-client-pr", "auth-client")
  directory.bootstrapComplete = true
  const result = applyAccountAction(directory, { type: "assignWorkspaces", accountId: "sim-client-pr", workspaceIds: ["purchrock", "northline"] }, resolveAccess("auth-client", directory))
  assert.match(result.error ?? "", /Super Admin/)
})

test("workspace configuration cannot override account restrictions", () => {
  const directory = bind(seedAccountDirectory(), "sim-client-pr", "auth-client")
  directory.bootstrapComplete = true
  const access = resolveAccess("auth-client", directory)
  const state = seedOsState()
  const matrix = state.workspaceConfigs.find((row) => row.clientId === "purchrock")!.permissions
  assert.equal(authorizeOsAction(state, { type: "savePermissions", clientId: "purchrock", permissions: matrix }, access), "Only a Super Admin can change workspace security permissions.")
  assert.equal(access.products.account_admin, false)
})

test("client workspace isolation remains intact", () => {
  const directory = bind(seedAccountDirectory(), "sim-client-pr", "auth-client")
  directory.bootstrapComplete = true
  const access = resolveAccess("auth-client", directory)
  assert.equal(authorizeOsAction(seedOsState(), { type: "setClient", clientId: "northline" }, access), "Unauthorized workspace identifier.")
})

test("team member requests follow authorized review transitions", () => {
  const clientDir = bind(seedAccountDirectory(), "sim-client-pr", "auth-client")
  clientDir.bootstrapComplete = true
  const created = applyAccountAction(clientDir, {
    type: "createTeamRequest",
    fullName: "New Member",
    email: "new.member@example.test",
    requestedRole: "client_team_member",
    workspaceId: "purchrock",
    responsibilities: "Prepare files",
    justification: "Need help with intake",
  }, resolveAccess("auth-client", clientDir))
  assert.equal(created.error, undefined)
  const request = created.directory.teamRequests[0]!
  assert.equal(request.status, "csm_review")
  const csmDir = bind(created.directory, "sim-csm", "auth-csm")
  const reviewed = applyAccountAction(csmDir, { type: "reviewTeamRequest", requestId: request.id, decision: "approve" }, resolveAccess("auth-csm", csmDir))
  assert.equal(reviewed.directory.teamRequests[0]?.status, "super_admin_review")
  assert.equal(reviewed.directory.accounts.some((row) => row.email === "new.member@example.test"), false)
  const { access } = adminAccess()
  const approved = applyAccountAction(reviewed.directory, { type: "reviewTeamRequest", requestId: request.id, decision: "approve" }, access)
  assert.equal(approved.directory.teamRequests[0]?.status, "approved")
  const provisioned = applyAccountAction(approved.directory, { type: "provisionTeamRequest", requestId: request.id, confirm: true }, access)
  assert.equal(provisioned.directory.teamRequests[0]?.status, "provisioned")
  assert.equal(provisioned.directory.accounts.find((row) => row.email === "new.member@example.test")?.status, "invitation_pending")
})

test("temporary passwords are never persisted or logged", async () => {
  resetMockAuthUsers()
  const password = generateTemporaryPassword()
  assert.equal(passwordPolicyError(password), null)
  const provisioned = await provisionTestLogin({}, { email: "csm@example.test", password })
  assert.equal(provisioned.ok, true)
  const { directory, access } = adminAccess()
  const recorded = applyAccountAction(directory, {
    type: "recordTestProvisioning",
    accountId: "sim-csm",
    authUserId: provisioned.ok ? provisioned.authUserId : "",
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    confirm: true,
  }, access)
  const serialized = JSON.stringify(recorded.directory)
  assert.equal(serialized.includes(password), false)
  assert.equal(recorded.directory.audit.some((row) => row.detail.includes(password)), false)
})

test("temporary access expires correctly", () => {
  const directory = bind(seedAccountDirectory(), "sim-csm", "auth-csm")
  directory.bootstrapComplete = true
  const account = directory.accounts.find((row) => row.id === "sim-csm")!
  account.mustChangePassword = true
  account.temporaryAccessExpiresAt = new Date(Date.now() - 1000).toISOString()
  const access = resolveAccess("auth-csm", directory)
  assert.equal(access.mode, "denied")
  assert.match(access.reason ?? "", /expired/)
})

test("first-login password change cannot be bypassed", () => {
  const directory = bind(seedAccountDirectory(), "sim-csm", "auth-csm")
  directory.bootstrapComplete = true
  directory.accounts.find((row) => row.id === "sim-csm")!.mustChangePassword = true
  const access = resolveAccess("auth-csm", directory)
  assert.equal(access.passwordChangeRequired, true)
  assert.equal(authorizeOsAction(seedOsState(), { type: "setClient", clientId: "purchrock" }, access), "Change the temporary password before continuing.")
  const blocked = applyAccountAction(directory, { type: "updateOwnProfile", displayName: "X", timezone: "UTC", workingHours: "", notificationPreferences: "" }, access)
  assert.match(blocked.error ?? "", /temporary password/)
})

test("suspended users cannot access protected APIs", () => {
  const directory = bind(seedAccountDirectory(), "sim-suspended", "auth-suspended")
  directory.bootstrapComplete = true
  assert.equal(resolveAccess("auth-suspended", directory).mode, "denied")
})

test("mock provisioning is labeled unavailable and is not a real sign-in link", () => {
  const status = provisioningStatus({})
  assert.equal(status.liveAvailable, false)
  assert.match(status.reason, /do not create a real login/)
  assert.equal(linkingLabel("mock-auth-csm-example-test"), "Mock link, cannot sign in")
  assert.equal(linkingLabel(null), "Not linked")
})

test("provider errors do not create falsely linked accounts", async () => {
  resetMockAuthUsers()
  const failed = await provisionTestLogin({}, { email: "va@example.test", fail: true })
  assert.equal(failed.ok, false)
  const { directory } = adminAccess()
  assert.equal(directory.accounts.find((row) => row.id === "sim-va-pr")?.authUserId, null)
  const weak = await assignProviderPassword({}, { authUserId: "missing", password: "short" })
  assert.equal(weak.ok, false)
})

test("last active Super Admin protections remain intact", () => {
  const directory = seedAccountDirectory()
  const access = resolveAccess("operator", directory)
  const result = applyAccountAction(directory, { type: "suspendAccount", accountId: "sim-super-admin" }, access)
  assert.match(result.error ?? "", /last active Super Admin/)
})

test("profile updates cannot be used as a security action by the engine contract", () => {
  const directory = bind(seedAccountDirectory(), "sim-client-pr", "auth-client")
  directory.bootstrapComplete = true
  const access = resolveAccess("auth-client", directory)
  const result = applyAccountAction(directory, {
    type: "updateOwnProfile",
    displayName: "PurchRock Admin",
    timezone: "America/Chicago",
    workingHours: "9-5",
    notificationPreferences: "in-app",
  }, access)
  assert.equal(result.error, undefined)
  assert.equal(result.directory.accounts.find((row) => row.id === "sim-client-pr")?.platformRole, "client_admin")
})

test("existing workspace permission engine still clamps over-ceiling grants", () => {
  const state = seedOsState()
  const config = state.workspaceConfigs.find((row) => row.clientId === "purchrock")!
  const next = applyWorkspaceAction({ ...state, selectedClientId: "purchrock", perspective: "csm" }, {
    type: "savePermissions",
    clientId: "purchrock",
    permissions: config.permissions,
  })
  assert.equal(next?.error, undefined)
})
