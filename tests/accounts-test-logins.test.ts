import assert from "node:assert/strict"
import test from "node:test"
import { authorizeOsAction, projectOsState, resolveAccess } from "../src/accounts/authorize.ts"
import { applyAccountAction } from "../src/accounts/engine.ts"
import { passwordPolicyError } from "../src/accounts/passwords.ts"
import { seedAccountDirectory } from "../src/accounts/seed.ts"
import { isPermanentTestAccountId, isProtectedSuperAdminAccount } from "../src/accounts/test-accounts.ts"
import { provisioningStatus, provisioningTargetUrl } from "../server/auth-provisioning.ts"
import { applyAction } from "../src/reva-os/engine.ts"
import { seedOsState } from "../src/reva-os/seed.ts"

function bind(directory: ReturnType<typeof seedAccountDirectory>, accountId: string, authUserId: string) {
  const account = directory.accounts.find((row) => row.id === accountId)
  if (!account) throw new Error("missing fixture")
  account.authUserId = authUserId
  return directory
}

test("the three designated test accounts resolve independent roles from Auth ids", () => {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  bind(directory, "sim-csm", "auth-csm-test")
  bind(directory, "sim-va-pr", "auth-va-test")
  bind(directory, "sim-client-pr", "auth-client-test")
  const csm = resolveAccess("auth-csm-test", directory)
  const va = resolveAccess("auth-va-test", directory)
  const client = resolveAccess("auth-client-test", directory)
  assert.equal(csm.platformRole, "csm")
  assert.equal(va.platformRole, "va")
  assert.equal(client.platformRole, "client_admin")
  assert.deepEqual(csm.allowedClientIds, ["purchrock", "northline"])
  assert.deepEqual(va.allowedClientIds, ["purchrock"])
  assert.deepEqual(client.allowedClientIds, ["purchrock"])
  assert.equal(csm.products.real_estate_os, true)
  assert.equal(va.products.command_center, false)
  assert.equal(client.products.email_assistant, false)
  assert.equal(csm.products.account_admin, false)
  assert.equal(authorizeOsAction(seedOsState(), { type: "setPerspective", perspective: "client" }, va), "Demonstration perspective switching is disabled in account mode.")
})

test("VA and Client accounts cannot open Northline", () => {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  bind(directory, "sim-va-pr", "auth-va-test")
  bind(directory, "sim-client-pr", "auth-client-test")
  assert.equal(authorizeOsAction(seedOsState(), { type: "setClient", clientId: "northline" }, resolveAccess("auth-va-test", directory)), "Unauthorized workspace identifier.")
  assert.equal(authorizeOsAction(seedOsState(), { type: "setClient", clientId: "northline" }, resolveAccess("auth-client-test", directory)), "Unauthorized workspace identifier.")
  const projected = projectOsState(seedOsState(), resolveAccess("auth-client-test", directory))
  assert.equal(projected.clients.some((row) => row.id === "northline"), false)
})

test("CSM account can open both assigned workspaces", () => {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  bind(directory, "sim-csm", "auth-csm-test")
  const access = resolveAccess("auth-csm-test", directory)
  assert.equal(authorizeOsAction(seedOsState(), { type: "setClient", clientId: "purchrock" }, access), null)
  assert.equal(authorizeOsAction(seedOsState(), { type: "setClient", clientId: "northline" }, access), null)
})

test("live project provisioning stays unavailable without the service credential", () => {
  const status = provisioningStatus({
    VITE_SUPABASE_URL: "https://live.example.test",
    ACCOUNT_PROVISIONING_APPROVED: "true",
    ACCOUNT_LIVE_PROJECT_TEST_ACCOUNTS_APPROVED: "true",
  })
  assert.equal(status.liveAvailable, false)
  assert.match(status.reason, /privileged credential/)
})

test("approved live project can provision only after the service credential is present", () => {
  const env = {
    VITE_SUPABASE_URL: "https://live.example.test",
    SUPABASE_SERVICE_ROLE_KEY: "server-only-fixture",
    ACCOUNT_PROVISIONING_APPROVED: "true",
    ACCOUNT_LIVE_PROJECT_TEST_ACCOUNTS_APPROVED: "true",
  }
  const status = provisioningStatus(env)
  assert.equal(status.liveAvailable, true)
  assert.equal(status.target, "live-project")
  assert.equal(provisioningTargetUrl(env), "https://live.example.test")
})

test("the live project is refused unless the owner approves it for the three test accounts", () => {
  const status = provisioningStatus({
    VITE_SUPABASE_URL: "https://live.example.test",
    SUPABASE_SERVICE_ROLE_KEY: "server-only-fixture",
    ACCOUNT_PROVISIONING_APPROVED: "true",
  })
  assert.equal(status.liveAvailable, false)
})

test("only the three designated accounts are permanent test logins", () => {
  assert.equal(isPermanentTestAccountId("sim-csm"), true)
  assert.equal(isPermanentTestAccountId("sim-va-pr"), true)
  assert.equal(isPermanentTestAccountId("sim-client-pr"), true)
  assert.equal(isPermanentTestAccountId("sim-multi"), false)
  assert.equal(isPermanentTestAccountId("owner-super-admin"), false)
})

test("the existing Super Admin account is protected from test-account actions", () => {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  directory.accounts.push({
    id: "owner-super-admin",
    authUserId: "auth-owner",
    email: "johnsen.esconde@revaglobal.com",
    displayName: "First Super Admin",
    platformRole: "super_admin",
    status: "active",
    workspaceIds: ["purchrock", "northline", "cd"],
    permissionOverrides: {},
    preferences: { timezone: "America/New_York" },
    createdAt: "2026-12-23T12:00:00.000Z",
    updatedAt: "2026-12-23T12:00:00.000Z",
  })
  const owner = directory.accounts.find((row) => row.id === "owner-super-admin")!
  assert.equal(isProtectedSuperAdminAccount(owner), true)
  const access = { ...resolveAccess("auth-owner", directory), recentAuth: true }
  const result = applyAccountAction(directory, {
    type: "recordTestProvisioning",
    accountId: "owner-super-admin",
    authUserId: "auth-other",
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    confirm: true,
  }, access)
  assert.match(result.error ?? "", /Super Admin/)
  assert.equal(result.directory.accounts.find((row) => row.id === "owner-super-admin")?.authUserId, "auth-owner")
  assert.equal(result.directory.accounts.find((row) => row.id === "owner-super-admin")?.email, "johnsen.esconde@revaglobal.com")
})

test("permanent test passwords must meet the existing policy and are not stored", () => {
  assert.equal(passwordPolicyError("short"), "Use at least 12 characters.")
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  bind(directory, "sim-super-admin", "auth-admin")
  const access = { ...resolveAccess("auth-admin", directory), recentAuth: true }
  const recorded = applyAccountAction(directory, {
    type: "recordTestProvisioning",
    accountId: "sim-csm",
    authUserId: "auth-csm-test",
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    confirm: true,
    permanent: true,
  }, access)
  assert.equal(recorded.error, undefined)
  const account = recorded.directory.accounts.find((row) => row.id === "sim-csm")!
  assert.equal(account.mustChangePassword, false)
  assert.equal(account.temporaryAccessExpiresAt, null)
  assert.equal(JSON.stringify(recorded.directory).includes("ReusablePass1!"), false)
})

test("client assignment, VA submission, revision, and notifications stay on isolated fixtures", () => {
  let state = seedOsState()
  state = { ...state, selectedClientId: "purchrock", perspective: "client" }
  const created = applyAction(state, {
    type: "createTask",
    title: "Prepare isolated test packet",
    description: "Fixture task for account login tests.",
    assignedTo: "pr-va-acq",
    dealId: "PR-2026-001",
    priority: "High",
    dueAt: "2026-12-24T21:00:00.000Z",
  })
  assert.equal(created.error, undefined)
  const task = created.state.tasks.find((row) => row.title === "Prepare isolated test packet")
  assert.ok(task)
  assert.equal(task?.assignedTo, "pr-va-acq")
  const vaState = { ...created.state, perspective: "va" as const }
  const submitted = applyAction(vaState, {
    type: "submitTask",
    taskId: task!.id,
    evidence: "Isolated fixture evidence",
  })
  assert.equal(submitted.error, undefined)
  const approval = submitted.state.approvals.find((row) => row.taskId === task!.id)
  assert.ok(approval)
  const clientState = { ...submitted.state, perspective: "client" as const }
  const revised = applyAction(clientState, {
    type: "decideApproval",
    approvalId: approval!.id,
    decision: "Revision Requested",
    comment: "Please add the missing note.",
  })
  assert.equal(revised.error, undefined)
  const vaNotice = revised.state.notifications.find((row) => row.userId === "pr-va-acq" && row.body.includes("missing note"))
  assert.ok(vaNotice)
  assert.equal(revised.state.approvals.find((row) => row.id === approval!.id)?.comments.includes("Please add the missing note."), true)
})
