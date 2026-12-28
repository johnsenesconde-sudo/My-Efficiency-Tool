import assert from "node:assert/strict"
import test from "node:test"
import { authorizeOsAction, prepareAccountOsState, projectOsState, resolveAccess } from "../src/accounts/authorize.ts"
import { applyPersonMapping, migratePersonMappings, resolvePersonMapping } from "../src/accounts/person-mapping.ts"
import { seedAccountDirectory } from "../src/accounts/seed.ts"
import { latestRevisionFeedback } from "../src/reva-os/collaboration.ts"
import { applyAction } from "../src/reva-os/engine.ts"
import { visibleNotifications } from "../src/reva-os/notifications.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import type { OsState } from "../src/reva-os/types.ts"

function bind(directory: ReturnType<typeof seedAccountDirectory>, accountId: string, authUserId: string) {
  const account = directory.accounts.find((row) => row.id === accountId)
  if (!account) throw new Error("missing fixture")
  account.authUserId = authUserId
  directory.bootstrapComplete = true
  return directory
}

function accessFor(accountId: string, authUserId: string, directory = seedAccountDirectory()) {
  bind(directory, accountId, authUserId)
  return { directory, access: resolveAccess(authUserId, directory) }
}

function accountState(accountId: string, authUserId: string, state: OsState = seedOsState(), directory = seedAccountDirectory()) {
  const bound = accessFor(accountId, authUserId, directory)
  return { ...bound, state: prepareAccountOsState(state, bound.access, bound.directory) }
}

function createPayload(title: string, assignedTo = "pr-va-acq") {
  return {
    type: "createTask" as const,
    title,
    description: `${title} description`,
    dealId: "PR-2026-001",
    assignedTo,
    priority: "High" as const,
    dueAt: "2026-12-23T21:00:00.000Z",
  }
}

test("designated accounts map to stable workspace people without rewriting sandbox person ids", () => {
  const os = seedOsState()
  const directory = seedAccountDirectory()
  const client = resolvePersonMapping(directory, directory.accounts.find((row) => row.id === "sim-client-pr")!, "purchrock", os.people, os.clients)
  const va = resolvePersonMapping(directory, directory.accounts.find((row) => row.id === "sim-va-pr")!, "purchrock", os.people, os.clients)
  const csmPurchrock = resolvePersonMapping(directory, directory.accounts.find((row) => row.id === "sim-csm")!, "purchrock", os.people, os.clients)
  const csmNorthline = resolvePersonMapping(directory, directory.accounts.find((row) => row.id === "sim-csm")!, "northline", os.people, os.clients)
  assert.equal(client.personId, "pr-client")
  assert.equal(va.personId, "pr-va-acq")
  assert.equal(csmPurchrock.personId, "pr-csm")
  assert.equal(csmNorthline.personId, "nl-csm")
  assert.equal(os.tasks.find((row) => row.id === "T-1001")?.assignedTo, "pr-va-acq")
  assert.equal(os.tasks.find((row) => row.id === "T-1003")?.assignedTo, "pr-va-tc")
})

test("ambiguous PurchRock mapping for the multi-workspace VA is reported and not guessed", () => {
  const os = seedOsState()
  const directory = seedAccountDirectory()
  const report = resolvePersonMapping(directory, directory.accounts.find((row) => row.id === "sim-multi")!, "purchrock", os.people, os.clients)
  const northline = resolvePersonMapping(directory, directory.accounts.find((row) => row.id === "sim-multi")!, "northline", os.people, os.clients)
  assert.equal(report.status, "ambiguous")
  assert.equal(report.personId, null)
  assert.deepEqual(report.candidatePersonIds.sort(), ["pr-va-acq", "pr-va-tc"])
  assert.match(report.reason ?? "", /not guessed/)
  assert.equal(northline.status, "mapped")
  assert.equal(northline.personId, "nl-va")
})

test("client team member without a workspace person stays unmapped", () => {
  const os = seedOsState()
  const directory = seedAccountDirectory()
  const report = resolvePersonMapping(directory, directory.accounts.find((row) => row.id === "sim-team-pr")!, "purchrock", os.people, os.clients)
  assert.equal(report.status, "unmapped")
  assert.equal(report.personId, null)
})

test("VA account sees only tasks and notices assigned to the mapped person", () => {
  const { access, directory, state } = accountState("sim-va-pr", "auth-va")
  const projected = projectOsState(seedOsState(), access, directory)
  assert.equal(state.actingPersonId, "pr-va-acq")
  assert.equal(projected.tasks.every((row) => row.assignedTo === "pr-va-acq"), true)
  assert.equal(projected.tasks.some((row) => row.id === "T-1003"), false)
  assert.equal(projected.notifications.every((row) => row.userId === "pr-va-acq"), true)
  assert.equal(visibleNotifications(projected).every((row) => row.userId === "pr-va-acq"), true)
})

test("account-mode collaboration lifecycle reaches the mapped VA and authorized reviewer", () => {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  bind(directory, "sim-client-pr", "auth-client")
  bind(directory, "sim-va-pr", "auth-va")
  const clientAccess = resolveAccess("auth-client", directory)
  const vaAccess = resolveAccess("auth-va", directory)

  const created = applyAction(prepareAccountOsState(seedOsState(), clientAccess, directory), createPayload("Identity lifecycle task"))
  assert.equal(created.error, undefined)
  const task = created.state.tasks.find((row) => row.title === "Identity lifecycle task")!
  assert.equal(task.assignedTo, "pr-va-acq")
  assert.equal(task.createdBy, "pr-client")
  assert.equal(created.state.notifications.some((row) => row.userId === "pr-va-acq" && row.title === "New task assigned" && row.body.includes(task.id)), true)

  const vaPrepared = prepareAccountOsState(created.state, vaAccess, directory)
  assert.equal(visibleNotifications(projectOsState(created.state, vaAccess, directory)).some((row) => row.body.includes(task.id)), true)
  const submitted = applyAction(vaPrepared, { type: "submitTask", taskId: task.id, evidence: "Synthetic packet v1" })
  assert.equal(submitted.error, undefined)
  const approval = submitted.state.approvals.find((row) => row.taskId === task.id && row.status === "Pending Review")!
  assert.equal(approval.approverId, "pr-client")

  const revised = applyAction(prepareAccountOsState(submitted.state, clientAccess, directory), {
    type: "decideApproval",
    approvalId: approval.id,
    decision: "Revision Requested",
    comment: "Please add the fictional repair note.",
  })
  assert.equal(revised.error, undefined)
  const vaView = projectOsState(revised.state, vaAccess, directory)
  const current = vaView.tasks.find((row) => row.id === task.id)!
  assert.equal(current.status, "Revision Required")
  assert.equal(latestRevisionFeedback(vaView, current)?.message, "Please add the fictional repair note.")
  assert.equal(visibleNotifications(vaView).some((row) => row.title === "Revision required" && row.body.includes("fictional repair note")), true)

  const resubmitted = applyAction(prepareAccountOsState(revised.state, vaAccess, directory), { type: "submitTask", taskId: task.id, evidence: "Synthetic packet v2" })
  assert.equal(resubmitted.error, undefined)
  const nextApproval = resubmitted.state.approvals.find((row) => row.taskId === task.id && row.status === "Pending Review")!
  const approved = applyAction(prepareAccountOsState(resubmitted.state, clientAccess, directory), {
    type: "decideApproval",
    approvalId: nextApproval.id,
    decision: "Approved",
    comment: "Looks complete.",
  })
  assert.equal(approved.error, undefined)
  assert.equal(approved.state.tasks.find((row) => row.id === task.id)?.status, "Completed")
  const restored = JSON.parse(JSON.stringify(approved.state)) as OsState
  assert.equal(restored.tasks.find((row) => row.id === task.id)?.status, "Completed")
  assert.equal(restored.approvals.some((row) => row.taskId === task.id && row.comments.includes("Please add the fictional repair note.")), true)
})

test("VA cannot submit another VA's task or read that person's notices", () => {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  bind(directory, "sim-va-pr", "auth-va")
  const vaAccess = resolveAccess("auth-va", directory)
  const prepared = prepareAccountOsState(seedOsState(), vaAccess, directory)
  const denied = applyAction(prepared, { type: "submitTask", taskId: "T-1003", evidence: "Should not submit Priya's task" })
  assert.match(denied.error ?? "", /different VA|outside|not assigned/)
  const projected = projectOsState(seedOsState(), vaAccess, directory)
  assert.equal(projected.notifications.some((row) => row.userId === "pr-va-tc"), false)
})

test("cross-workspace access and permission escalation stay denied", () => {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  bind(directory, "sim-client-pr", "auth-client")
  bind(directory, "sim-va-pr", "auth-va")
  const client = resolveAccess("auth-client", directory)
  const va = resolveAccess("auth-va", directory)
  assert.equal(authorizeOsAction(seedOsState(), { type: "setClient", clientId: "northline" }, client, directory), "Unauthorized workspace identifier.")
  assert.equal(authorizeOsAction(seedOsState(), { type: "setClient", clientId: "northline" }, va, directory), "Unauthorized workspace identifier.")
  assert.equal(authorizeOsAction(seedOsState(), { type: "savePermissions", clientId: "purchrock", permissions: seedOsState().workspaceConfigs[0].permissions }, client, directory), "Only a Super Admin can change workspace security permissions.")
  assert.equal(authorizeOsAction(seedOsState(), { type: "savePermissions", clientId: "purchrock", permissions: seedOsState().workspaceConfigs[0].permissions }, va, directory), "Only a Super Admin can change workspace security permissions.")
  const mapped = applyPersonMapping(directory, { accountId: "sim-va-pr", workspaceId: "purchrock", personId: "pr-va-tc" }, va, seedOsState().people, seedOsState().clients)
  assert.match(mapped.error ?? "", /Super Admin/)
})

test("CSM account can act in both assigned workspaces as the mapped CSM person", () => {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  bind(directory, "sim-csm", "auth-csm")
  const access = resolveAccess("auth-csm", directory)
  const purchrock = prepareAccountOsState(seedOsState(), access, directory)
  assert.equal(purchrock.actingPersonId, "pr-csm")
  access.account!.preferences.selectedClientId = "northline"
  const northline = prepareAccountOsState(seedOsState(), access, directory)
  assert.equal(northline.selectedClientId, "northline")
  assert.equal(northline.actingPersonId, "nl-csm")
  const projected = projectOsState(seedOsState(), access, directory)
  assert.equal(projected.clients.some((row) => row.id === "cd"), false)
})

test("ambiguous account actions are denied until an explicit mapping is saved", () => {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  bind(directory, "sim-multi", "auth-multi")
  bind(directory, "sim-super-admin", "auth-admin")
  const multi = resolveAccess("auth-multi", directory)
  const admin = resolveAccess("auth-admin", directory)
  const prepared = prepareAccountOsState(seedOsState(), multi, directory)
  assert.equal(prepared.identityMappingStatus, "ambiguous")
  const denied = applyAction(prepared, { type: "acknowledgeTask", taskId: "T-1001" })
  assert.match(denied.error ?? "", /not guessed|not mapped/)
  const mapped = applyPersonMapping(directory, { accountId: "sim-multi", workspaceId: "purchrock", personId: "pr-va-tc" }, admin, seedOsState().people, seedOsState().clients)
  assert.equal(mapped.error, undefined)
  const remapped = prepareAccountOsState(seedOsState(), resolveAccess("auth-multi", mapped.directory), mapped.directory)
  assert.equal(remapped.actingPersonId, "pr-va-tc")
})

test("legacy mapping migration preserves existing records and credentials fields", () => {
  const os = seedOsState()
  const directory = seedAccountDirectory()
  directory.personMappings = []
  const beforeTasks = os.tasks.map((row) => row.id)
  const migrated = migratePersonMappings(directory, os.people, os.clients)
  assert.equal(migrated.changed, true)
  assert.equal(migrated.directory.accounts.find((row) => row.id === "sim-va-pr")?.email, "purchrock.va@example.test")
  assert.equal(migrated.directory.personMappings?.some((row) => row.accountId === "sim-va-pr" && row.personId === "pr-va-acq"), true)
  assert.equal(migrated.directory.personMappings?.some((row) => row.accountId === "sim-multi" && row.workspaceId === "purchrock"), false)
  assert.deepEqual(os.tasks.map((row) => row.id), beforeTasks)
})

test("demonstration sandbox still uses role personas for backward compatibility", () => {
  const created = applyAction({ ...seedOsState(), perspective: "client" }, createPayload("Sandbox persona task"))
  assert.equal(created.error, undefined)
  const submitted = applyAction({ ...created.state, perspective: "va" }, { type: "submitTask", taskId: created.state.tasks[0].id, evidence: "Sandbox evidence" })
  assert.equal(submitted.error, undefined)
})
