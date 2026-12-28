import assert from "node:assert/strict"
import test from "node:test"
import { authorizeOsAction, projectOsState, resolveAccess } from "../src/accounts/authorize.ts"
import {
  canAccessModule,
  canAccessPage,
  navigationContextFromAccess,
  notificationHrefAllowed,
  visibleAppModules,
  visibleRevaPages,
} from "../src/accounts/navigation.ts"
import { roleProductCeiling } from "../src/accounts/roles.ts"
import { seedAccountDirectory } from "../src/accounts/seed.ts"
import { applyAction } from "../src/reva-os/engine.ts"
import { seedOsState } from "../src/reva-os/seed.ts"

function bind(directory: ReturnType<typeof seedAccountDirectory>, accountId: string, authUserId: string) {
  const account = directory.accounts.find((row) => row.id === accountId)
  if (!account) throw new Error("missing fixture")
  account.authUserId = authUserId
  return directory
}

function accessFor(accountId: string, authUserId: string) {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  bind(directory, accountId, authUserId)
  return resolveAccess(authUserId, directory)
}

function pagesFor(accountId: string, authUserId: string) {
  const access = accessFor(accountId, authUserId)
  const state = projectOsState(seedOsState(), access)
  return visibleRevaPages(navigationContextFromAccess(access, state)).map((page) => page.id)
}

test("each role receives a deny-by-default navigation set", () => {
  const superAdmin = pagesFor("sim-super-admin", "auth-super")
  const csm = pagesFor("sim-csm", "auth-csm")
  const client = pagesFor("sim-client-pr", "auth-client")
  const team = pagesFor("sim-team-pr", "auth-team")
  const va = pagesFor("sim-va-pr", "auth-va")

  assert.equal(superAdmin.includes("automations"), true)
  assert.equal(superAdmin.includes("workspaces"), true)
  assert.equal(csm.includes("workspaces"), true)
  assert.equal(csm.includes("automations"), true)
  assert.equal(csm.includes("sandbox"), false)
  assert.equal(client.includes("workspaces"), true)
  assert.equal(client.includes("automations"), false)
  assert.equal(client.includes("sandbox"), false)
  assert.equal(client.includes("configuration"), false)
  assert.equal(team.includes("reports"), false)
  assert.equal(team.includes("workspaces"), false)
  assert.equal(team.includes("leads"), true)
  assert.equal(va.includes("tasks"), true)
  assert.equal(va.includes("submissions"), true)
  assert.equal(va.includes("performance"), true)
  assert.equal(va.includes("acquisitions"), true)
  assert.equal(va.includes("transactions"), false)
  assert.equal(va.includes("automations"), true)
  assert.equal(va.includes("reports"), false)
  assert.equal(canAccessPage(navigationContextFromAccess(accessFor("sim-client-pr", "auth-client")), "unknown-module"), false)
})

test("restricted modules stay out of app navigation", () => {
  const client = accessFor("sim-client-pr", "auth-client")
  const va = accessFor("sim-va-pr", "auth-va")
  const csm = accessFor("sim-csm", "auth-csm")
  const admin = accessFor("sim-super-admin", "auth-super")
  assert.deepEqual(visibleAppModules(navigationContextFromAccess(client)), ["reva"])
  assert.deepEqual(visibleAppModules(navigationContextFromAccess(va)), ["reva"])
  assert.deepEqual(visibleAppModules(navigationContextFromAccess(csm)), ["reva"])
  assert.equal(visibleAppModules(navigationContextFromAccess(admin)).includes("command"), true)
  assert.equal(canAccessModule(navigationContextFromAccess(client), "command"), false)
  assert.equal(canAccessModule(navigationContextFromAccess(client), "email"), false)
  assert.equal(canAccessModule(navigationContextFromAccess(csm), "settings"), false)
})

test("direct navigation and APIs deny restricted pages and products", () => {
  const client = accessFor("sim-client-pr", "auth-client")
  const va = accessFor("sim-va-pr", "auth-va")
  const csm = accessFor("sim-csm", "auth-csm")
  assert.equal(canAccessPage(navigationContextFromAccess(client, projectOsState(seedOsState(), client)), "automations"), false)
  assert.equal(canAccessPage(navigationContextFromAccess(va, projectOsState(seedOsState(), va)), "configuration"), false)
  assert.equal(client.products.command_center, false)
  assert.equal(va.products.command_center, false)
  assert.equal(csm.products.email_assistant, false)
  assert.equal(authorizeOsAction(seedOsState(), { type: "setAutomationMode", mode: "connected_test" }, csm), "Sandbox testing controls are not available for this account.")
  assert.equal(authorizeOsAction(seedOsState(), { type: "saveIntegration", clientId: "purchrock", integration: { id: "x", clientId: "purchrock", name: "n8n", state: "mock", notes: "" } }, client), "This account cannot modify integration settings.")
})

test("clients cannot receive AI Automation Center data and VAs only receive approved tools", () => {
  const clientState = projectOsState(seedOsState(), accessFor("sim-client-pr", "auth-client"))
  const vaState = projectOsState(seedOsState(), accessFor("sim-va-pr", "auth-va"))
  const csmState = projectOsState(seedOsState(), accessFor("sim-csm", "auth-csm"))
  assert.deepEqual(clientState.automations, [])
  assert.deepEqual(vaState.automations.map((row) => row.id), ["acquisitions-call-analyst", "lead-list-enrichment"])
  assert.equal(csmState.automations.length > 0, true)
  assert.equal(clientState.workspaceConfigs.every((row) => row.integrations.length === 0), true)
})

test("CSM stays inside assigned clients and team members stay below Client Admin", () => {
  const csm = accessFor("sim-csm", "auth-csm")
  const team = accessFor("sim-team-pr", "auth-team")
  const client = accessFor("sim-client-pr", "auth-client")
  assert.equal(authorizeOsAction(seedOsState(), { type: "setClient", clientId: "cd" }, csm), "Unauthorized workspace identifier.")
  const teamState = projectOsState(seedOsState(), team)
  const clientState = projectOsState(seedOsState(), client)
  assert.equal(teamState.accessPlatformRole, "client_team_member")
  assert.equal(pagesFor("sim-team-pr", "auth-team").includes("reports"), false)
  assert.equal(pagesFor("sim-client-pr", "auth-client").includes("reports"), true)
  assert.equal(clientState.clients.some((row) => row.id === "northline"), false)
})

test("notifications cannot open unauthorized records", () => {
  const client = accessFor("sim-client-pr", "auth-client")
  const va = accessFor("sim-va-pr", "auth-va")
  const clientCtx = navigationContextFromAccess(client, projectOsState(seedOsState(), client))
  const vaCtx = navigationContextFromAccess(va, projectOsState(seedOsState(), va))
  assert.equal(notificationHrefAllowed(clientCtx, "automations"), false)
  assert.equal(notificationHrefAllowed(vaCtx, "workspaces"), false)
  const projected = projectOsState({
    ...seedOsState(),
    notifications: [
      ...seedOsState().notifications,
      { id: "N-AUTO", clientId: "purchrock", userId: "pr-client", role: "client", title: "Automation", body: "internal", priority: "Low", actionRequired: false, read: false, resolved: false, href: "automations", dedupeKey: "auto", createdAt: "2026-12-21T14:00:00.000Z" },
    ],
    messages: [
      ...seedOsState().messages,
      { id: "M-INT", clientId: "purchrock", dealId: "PR-2026-003", taskId: null, approvalId: null, fromId: "pr-csm", body: "Internal REVA note", internal: true, createdAt: "2026-12-21T14:00:00.000Z", readBy: [] },
    ],
  }, client)
  assert.equal(projected.notifications.some((row) => row.href === "automations"), false)
  assert.equal(projected.messages.some((row) => row.internal), false)
})

test("role navigation is stable across repeated resolution", () => {
  assert.deepEqual(pagesFor("sim-csm", "auth-csm"), pagesFor("sim-csm", "auth-csm"))
  assert.deepEqual(pagesFor("sim-va-pr", "auth-va"), pagesFor("sim-va-pr", "auth-va"))
  assert.deepEqual(pagesFor("sim-client-pr", "auth-client"), pagesFor("sim-client-pr", "auth-client"))
})

test("existing task assignment submission revision and approval still work", () => {
  let state = { ...seedOsState(), perspective: "client" as const, selectedClientId: "purchrock" }
  const created = applyAction(state, {
    type: "createTask",
    title: "Confirm fictional packet",
    description: "Synthetic assignment for navigation regression.",
    dealId: "PR-2026-003",
    assignedTo: "pr-va-acq",
    priority: "High",
    dueAt: "2026-12-23T21:00:00.000Z",
  })
  assert.equal(created.error, undefined)
  state = { ...created.state, perspective: "va" }
  const task = state.tasks.find((row) => row.title === "Confirm fictional packet")
  assert.ok(task)
  const submitted = applyAction(state, { type: "submitTask", taskId: task!.id, evidence: "Synthetic VA evidence" })
  assert.equal(submitted.error, undefined)
  state = { ...submitted.state, perspective: "client" }
  const approval = state.approvals.find((row) => row.taskId === task!.id)
  assert.ok(approval)
  const revised = applyAction(state, { type: "decideApproval", approvalId: approval!.id, decision: "Revision Requested", comment: "Please add the missing fictional comps." })
  assert.equal(revised.error, undefined)
  state = { ...revised.state, perspective: "va" }
  const resubmitted = applyAction(state, { type: "submitTask", taskId: task!.id, evidence: "Updated synthetic VA evidence" })
  assert.equal(resubmitted.error, undefined)
  state = { ...resubmitted.state, perspective: "client" }
  const nextApproval = state.approvals.find((row) => row.taskId === task!.id && row.status === "Pending Review")
  assert.ok(nextApproval)
  const approved = applyAction(state, { type: "decideApproval", approvalId: nextApproval!.id, decision: "Approved", comment: "Approved for the sandbox regression." })
  assert.equal(approved.error, undefined)
})

test("unknown products and modules stay denied", () => {
  const ceiling = roleProductCeiling("client_admin")
  assert.equal(ceiling.command_center, false)
  assert.equal(canAccessModule({ demonstration: false, platformRole: "client_admin", products: ceiling }, "not-a-module"), false)
})
