import assert from "node:assert/strict"
import test from "node:test"
import { authorizeOsAction, clientAllowed, projectOsState, resolveAccess } from "../src/accounts/authorize.ts"
import { applyAccountAction, searchAccounts } from "../src/accounts/engine.ts"
import { seedAccountDirectory } from "../src/accounts/seed.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import type { AccessContext } from "../src/accounts/types.ts"

function bind(directory: ReturnType<typeof seedAccountDirectory>, accountId: string, authUserId: string) {
  const account = directory.accounts.find((row) => row.id === accountId)
  if (!account) throw new Error("missing fixture")
  account.authUserId = authUserId
  return directory
}

function accessFor(accountId: string, authUserId: string) {
  const directory = bind(seedAccountDirectory(), accountId, authUserId)
  return { directory, access: resolveAccess(authUserId, directory) }
}

test("account resolution uses the authenticated user id rather than email", () => {
  const directory = bind(seedAccountDirectory(), "sim-csm", "auth-csm")
  const byId = resolveAccess("auth-csm", directory)
  const byEmail = resolveAccess("csm@example.test", directory)
  assert.equal(byId.mode, "account")
  assert.equal(byEmail.mode, "demonstration")
})

test("unmapped signed-in users stay in labeled demonstration mode before bootstrap", () => {
  const access = resolveAccess("live-user-1", seedAccountDirectory())
  assert.equal(access.mode, "demonstration")
  assert.equal(access.demonstration, true)
  assert.equal(access.products.email_assistant, true)
})

test("after bootstrap, unmapped users are denied", () => {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  const access = resolveAccess("live-user-1", directory)
  assert.equal(access.mode, "denied")
})

test("suspended accounts are denied immediately", () => {
  const { access } = accessFor("sim-suspended", "auth-suspended")
  assert.equal(access.mode, "denied")
  assert.match(access.reason ?? "", /suspended/)
})

test("pending invitations cannot open the product", () => {
  const { access } = accessFor("sim-pending", "auth-pending")
  assert.equal(access.mode, "denied")
})

test("CSM access is limited to assigned clients", () => {
  const { access } = accessFor("sim-csm", "auth-csm")
  const projected = projectOsState(seedOsState(), access)
  assert.equal(access.mode, "account")
  assert.equal(clientAllowed(access, "purchrock"), true)
  assert.equal(clientAllowed(access, "cd"), false)
  assert.equal(projected.clients.some((row) => row.id === "cd"), false)
  assert.equal(projected.deals.every((row) => row.clientId !== "cd"), true)
  assert.equal(projected.tasks.every((row) => ["purchrock", "northline"].includes(row.clientId)), true)
})

test("client access is limited to the authorized workspace", () => {
  const { access } = accessFor("sim-client-pr", "auth-client-pr")
  const projected = projectOsState(seedOsState(), access)
  assert.deepEqual(projected.clients.map((row) => row.id), ["purchrock"])
  assert.equal(projected.people.every((row) => row.clientId === "purchrock"), true)
  assert.equal(authorizeOsAction(seedOsState(), { type: "setClient", clientId: "northline" }, access), "Unauthorized workspace identifier.")
})

test("VA cannot switch perspective or reset the sandbox in account mode", () => {
  const { access } = accessFor("sim-va-pr", "auth-va")
  assert.equal(authorizeOsAction(seedOsState(), { type: "setPerspective", perspective: "csm" }, access), "Demonstration perspective switching is disabled in account mode.")
  assert.equal(authorizeOsAction(seedOsState(), { type: "resetSandbox", confirm: true }, access), "Sandbox reset is disabled in account mode.")
  assert.equal(access.products.command_center, false)
  assert.equal(access.products.email_assistant, false)
})

test("multiple workspace memberships stay available to the same account", () => {
  const { access } = accessFor("sim-multi", "auth-multi")
  const projected = projectOsState(seedOsState(), access)
  assert.deepEqual(projected.clients.map((row) => row.id).sort(), ["northline", "purchrock"])
  assert.equal(authorizeOsAction(seedOsState(), { type: "setClient", clientId: "northline" }, access), null)
})

test("crafted role escalation and self privilege changes are denied", () => {
  const directory = bind(seedAccountDirectory(), "sim-csm", "auth-csm")
  const access = resolveAccess("auth-csm", directory)
  const denied = applyAccountAction(directory, { type: "assignPlatformRole", accountId: "sim-csm", platformRole: "super_admin" }, access)
  assert.match(denied.error ?? "", /Super Admin/)
  const adminDir = bind(seedAccountDirectory(), "sim-super-admin", "auth-admin")
  const admin = resolveAccess("auth-admin", adminDir)
  const self = applyAccountAction(adminDir, { type: "assignPlatformRole", accountId: "sim-super-admin", platformRole: "csm" }, admin)
  assert.match(self.error ?? "", /their own platform role/)
})

test("cross-client reads are removed from the projected state", () => {
  const { access } = accessFor("sim-client-nl", "auth-nl")
  const projected = projectOsState(seedOsState(), access)
  assert.equal(projected.deals.some((row) => row.clientId === "purchrock"), false)
  assert.equal(projected.workspaceConfigs.some((row) => row.clientId === "purchrock"), false)
})

test("personal Efficiency products stay closed to client accounts", () => {
  const { access } = accessFor("sim-client-pr", "auth-client")
  assert.equal(access.products.command_center, false)
  assert.equal(access.products.email_assistant, false)
  assert.equal(access.products.integrations, false)
})

test("Super Admin can invite in simulation without storing a password", () => {
  const directory = seedAccountDirectory()
  const access = resolveAccess("operator", directory)
  const result = applyAccountAction(directory, {
    type: "inviteAccount",
    email: "new.user@example.test",
    displayName: "New User",
    platformRole: "va",
    workspaceIds: ["purchrock"],
  }, access)
  assert.equal(result.error, undefined)
  const created = result.directory.accounts.find((row) => row.email === "new.user@example.test")
  assert.equal(created?.status, "invitation_pending")
  assert.equal("password" in (created ?? {}), false)
  assert.equal(result.directory.accounts.some((row) => "password" in row), false)
  assert.equal(result.directory.invitations[0]?.simulated, true)
})

test("recovery simulation does not send mail", () => {
  const directory = seedAccountDirectory()
  const access = resolveAccess("operator", directory)
  const result = applyAccountAction(directory, { type: "simulateRecovery", email: "csm@example.test" }, access)
  assert.equal(result.error, undefined)
  assert.equal(result.directory.audit[0]?.action, "recovery.simulated")
})

test("the last active Super Admin cannot be suspended", () => {
  const directory = seedAccountDirectory()
  const access = resolveAccess("operator", directory)
  const result = applyAccountAction(directory, { type: "suspendAccount", accountId: "sim-super-admin" }, access)
  assert.match(result.error ?? "", /last active Super Admin/)
})

test("permission overrides cannot exceed the role ceiling", () => {
  const directory = seedAccountDirectory()
  const access = resolveAccess("operator", directory)
  const result = applyAccountAction(directory, {
    type: "setPermissionOverride",
    accountId: "sim-va-pr",
    permission: "account_admin",
    granted: true,
  }, access)
  assert.match(result.error ?? "", /role ceiling/)
})

test("workspace staff assignment is recorded locally", () => {
  const directory = seedAccountDirectory()
  const access = resolveAccess("operator", directory)
  const result = applyAccountAction(directory, {
    type: "assignWorkspaceStaff",
    workspaceId: "cd",
    csmAccountIds: ["sim-csm"],
    vaAccountIds: ["sim-va-pr"],
  }, access)
  assert.equal(result.error, undefined)
  const assignment = result.directory.assignments.find((row) => row.workspaceId === "cd")
  assert.deepEqual(assignment?.csmAccountIds, ["sim-csm"])
  assert.deepEqual(assignment?.vaAccountIds, ["sim-va-pr"])
})

test("account search filters by role and status", () => {
  const rows = searchAccounts(seedAccountDirectory(), "purchrock", "active", "va")
  assert.equal(rows.some((row) => row.id === "sim-va-pr"), true)
  assert.equal(rows.some((row) => row.id === "sim-csm"), false)
})

test("demonstration state projection keeps sandbox workspaces for the local operator", () => {
  const access: AccessContext = resolveAccess("operator", seedAccountDirectory())
  const projected = projectOsState(seedOsState(), access)
  assert.equal(projected.clients.length >= 2, true)
})

test("empty account linking input is rejected", () => {
  const directory = seedAccountDirectory()
  const access = resolveAccess("operator", directory)
  const result = applyAccountAction(directory, { type: "bindAuthUser", accountId: "sim-csm", authUserId: "" }, access)
  assert.equal(result.error, "A stable authenticated user id is required.")
  assert.equal(result.directory.accounts.find((row) => row.id === "sim-csm")?.authUserId, null)
})

test("an email address is rejected as account-linking proof", () => {
  const directory = seedAccountDirectory()
  const access = resolveAccess("operator", directory)
  const result = applyAccountAction(directory, { type: "bindAuthUser", accountId: "sim-csm", authUserId: "csm@example.test" }, access)
  assert.match(result.error ?? "", /email address is not proof/)
})

test("current verified identity can be linked with confirmation", () => {
  const directory = seedAccountDirectory()
  const access = resolveAccess("auth-owner", directory)
  const denied = applyAccountAction(directory, { type: "linkAuthenticatedAccount", accountId: "sim-super-admin", confirm: false, source: "current_session" }, access)
  assert.match(denied.error ?? "", /Confirm the account link/)
  const linked = applyAccountAction(directory, { type: "linkAuthenticatedAccount", accountId: "sim-super-admin", confirm: true, source: "current_session" }, access)
  assert.equal(linked.error, undefined)
  assert.equal(linked.directory.accounts.find((row) => row.id === "sim-super-admin")?.authUserId, "auth-owner")
})

test("duplicate authenticated identities are rejected", () => {
  const directory = bind(seedAccountDirectory(), "sim-super-admin", "auth-owner")
  const access = resolveAccess("auth-owner", directory)
  const result = applyAccountAction(directory, { type: "linkAuthenticatedAccount", accountId: "sim-csm", confirm: true, source: "current_session" }, access)
  assert.match(result.error ?? "", /already linked/)
})

test("unauthorized bootstrap is rejected for a CSM account", () => {
  const { directory, access } = accessFor("sim-csm", "auth-csm")
  const result = applyAccountAction(directory, { type: "completeBootstrap", confirm: true, displayName: "First Super Admin", verifiedEmail: "csm@example.test" }, access)
  assert.match(result.error ?? "", /Super Admin/)
})

test("safe first administrator setup uses the verified session", () => {
  const directory = seedAccountDirectory()
  const access = resolveAccess("auth-owner", directory)
  const result = applyAccountAction(directory, { type: "completeBootstrap", confirm: true, displayName: "First Super Admin", verifiedEmail: "owner@example.test" }, access)
  assert.equal(result.error, undefined)
  assert.equal(result.directory.bootstrapComplete, true)
  const owner = result.directory.accounts.find((row) => row.id === "owner-super-admin")
  assert.equal(owner?.authUserId, "auth-owner")
  assert.equal(owner?.platformRole, "super_admin")
  assert.equal(result.directory.accounts.find((row) => row.id === "sim-csm")?.authUserId, null)
  const after = resolveAccess("auth-owner", result.directory)
  assert.equal(after.mode, "account")
  assert.equal(after.platformRole, "super_admin")
  assert.equal(resolveAccess("someone-else", result.directory).mode, "denied")
})

test("repeated bootstrap is prevented", () => {
  const directory = seedAccountDirectory()
  const access = resolveAccess("auth-owner", directory)
  const first = applyAccountAction(directory, { type: "completeBootstrap", confirm: true, displayName: "First Super Admin", verifiedEmail: "owner@example.test" }, access)
  const second = applyAccountAction(first.directory, { type: "completeBootstrap", confirm: true, displayName: "First Super Admin", verifiedEmail: "owner@example.test" }, access)
  assert.match(second.error ?? "", /already complete/)
})

test("demonstration access remains available before bootstrap", () => {
  const access = resolveAccess("unmapped-operator", seedAccountDirectory())
  assert.equal(access.mode, "demonstration")
  assert.equal(access.products.account_admin, true)
})
