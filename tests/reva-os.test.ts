import assert from "node:assert/strict"
import test from "node:test"
import { applyAction, isolateRecord, metrics, scoped } from "../src/reva-os/engine.ts"
import { seedOsState } from "../src/reva-os/seed.ts"

test("overview metrics are calculated from sandbox records", () => {
  const state = seedOsState()
  const figures = metrics(state)
  assert.equal(figures.activeLeads, state.leads.filter((row) => row.clientId === "purchrock" && !["Closed", "Lost", "Disqualified", "Cancelled"].includes(row.stage)).length)
  assert.equal(figures.blockedTransactions, 1)
  assert.equal(figures.closed, 1)
})

test("client isolation keeps Northline records out of PurchRock scope", () => {
  const state = seedOsState()
  const purchrock = scoped({ ...state, selectedClientId: "purchrock", perspective: "csm" })
  assert.equal(purchrock.leads.some((row) => row.clientId === "northline"), false)
  assert.equal(isolateRecord(state, "purchrock", "northline"), false)
})

test("VA cannot approve a client decision", () => {
  const state = { ...seedOsState(), perspective: "va" as const }
  const result = applyAction(state, { type: "decideApproval", approvalId: "AP-1001", decision: "Approved", comment: "no" })
  assert.equal(result.error, "Only the client perspective can approve or request revisions.")
})

test("collaboration loop creates notifications and completes the task", () => {
  const result = applyAction(seedOsState(), { type: "runScenario", scenario: "A" })
  assert.equal(result.scenario?.status, "passed")
})

test("blocked deal cannot advance until the missing document is uploaded", () => {
  const result = applyAction(seedOsState(), { type: "runScenario", scenario: "D" })
  assert.equal(result.scenario?.status, "passed")
})

test("reading a notification does not complete its task", () => {
  const state = seedOsState()
  const result = applyAction(state, { type: "markRead", notificationId: "N-2" })
  assert.equal(result.state.notifications.find((row) => row.id === "N-2")?.read, true)
  assert.equal(result.state.tasks.find((row) => row.id === "T-1001")?.status, "Assigned")
})

test("reset requires confirmation", () => {
  const result = applyAction(seedOsState(), { type: "resetSandbox", confirm: false })
  assert.equal(result.error, "Reset requires confirmation.")
})
