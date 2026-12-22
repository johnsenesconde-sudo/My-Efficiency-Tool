import assert from "node:assert/strict"
import test from "node:test"
import { applyAction, eligibleTaskAssignees, scoped } from "../src/reva-os/engine.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import type { OsState } from "../src/reva-os/types.ts"

function withPerspective(state: OsState, perspective: OsState["perspective"], clientId = state.selectedClientId) {
  return { ...state, perspective, selectedClientId: clientId }
}

function createPayload(overrides: Partial<{
  title: string
  description: string
  dealId: string | null
  assignedTo: string
  priority: "Low" | "Medium" | "High" | "Urgent"
  dueAt: string
}> = {}) {
  return {
    type: "createTask" as const,
    title: "Synthetic assignment check",
    description: "Created by the task assignment regression test.",
    dealId: "PR-2026-003",
    assignedTo: "pr-va-acq",
    priority: "High" as const,
    dueAt: "2026-12-23T21:00:00.000Z",
    ...overrides,
  }
}

test("eligible assignees are VAs in the selected workspace only", () => {
  const purchrock = eligibleTaskAssignees(seedOsState(), "purchrock")
  assert.deepEqual(purchrock.map((row) => row.id).sort(), ["pr-va-acq", "pr-va-tc"])
  assert.equal(purchrock.every((row) => row.role === "va" && row.clientId === "purchrock"), true)
  const northline = eligibleTaskAssignees({ ...seedOsState(), selectedClientId: "northline" })
  assert.deepEqual(northline.map((row) => row.id), ["nl-va"])
})

test("client can assign a PurchRock task to a workspace VA", () => {
  const result = applyAction(withPerspective(seedOsState(), "client"), createPayload({ title: "Client PurchRock assignment" }))
  assert.equal(result.error, undefined)
  const task = result.state.tasks[0]
  assert.equal(task.title, "Client PurchRock assignment")
  assert.equal(task.clientId, "purchrock")
  assert.equal(task.createdBy, "pr-client")
  assert.equal(task.assignedTo, "pr-va-acq")
  assert.equal(task.status, "Assigned")
  assert.equal(task.dealId, "PR-2026-003")
  assert.equal(task.priority, "High")
  assert.equal(result.state.notifications.some((row) => row.userId === "pr-va-acq" && row.dedupeKey === `task-assigned:${task.id}:pr-va-acq`), true)
})

test("CSM can assign a PurchRock task to a second workspace VA", () => {
  const result = applyAction(withPerspective(seedOsState(), "csm"), createPayload({
    title: "CSM PurchRock assignment",
    assignedTo: "pr-va-tc",
  }))
  assert.equal(result.error, undefined)
  const task = result.state.tasks[0]
  assert.equal(task.createdBy, "pr-csm")
  assert.equal(task.assignedTo, "pr-va-tc")
  assert.equal(task.clientId, "purchrock")
  assert.equal(result.state.notifications.some((row) => row.userId === "pr-va-tc" && row.title === "New task assigned" && row.body.includes(task.id)), true)
})

test("VA perspective sees both newly assigned PurchRock tasks and their notifications", () => {
  const clientCreated = applyAction(withPerspective(seedOsState(), "client"), createPayload({ title: "Client queue task" }))
  const csmCreated = applyAction(withPerspective(clientCreated.state, "csm"), createPayload({
    title: "CSM queue task",
    assignedTo: "pr-va-tc",
  }))
  const vaView = withPerspective(csmCreated.state, "va")
  const visible = scoped(vaView).tasks.filter((row) => row.title === "Client queue task" || row.title === "CSM queue task")
  assert.equal(visible.length, 2)
  const notices = scoped(vaView).notifications.filter((row) => row.title === "New task assigned" && (row.body.includes("Client queue task") || row.body.includes("CSM queue task")))
  assert.equal(notices.length, 2)
  assert.equal(notices.every((row) => row.role === "va" && row.clientId === "purchrock"), true)
})

test("created tasks survive a JSON persistence round trip", () => {
  const clientCreated = applyAction(withPerspective(seedOsState(), "client"), createPayload({ title: "Persisted client task" }))
  const csmCreated = applyAction(withPerspective(clientCreated.state, "csm"), createPayload({ title: "Persisted CSM task", assignedTo: "pr-va-tc" }))
  const restored = JSON.parse(JSON.stringify(csmCreated.state)) as OsState
  assert.equal(restored.tasks.some((row) => row.title === "Persisted client task" && row.createdBy === "pr-client"), true)
  assert.equal(restored.tasks.some((row) => row.title === "Persisted CSM task" && row.createdBy === "pr-csm" && row.assignedTo === "pr-va-tc"), true)
})

test("Northline scope does not include PurchRock assigned tasks", () => {
  const created = applyAction(withPerspective(seedOsState(), "client"), createPayload({ title: "PurchRock only task" }))
  const northline = scoped(withPerspective(created.state, "csm", "northline"))
  assert.equal(northline.tasks.some((row) => row.title === "PurchRock only task"), false)
  assert.equal(northline.tasks.every((row) => row.clientId === "northline"), true)
})

test("cross-workspace assignment is rejected", () => {
  const result = applyAction(withPerspective(seedOsState(), "csm"), createPayload({ assignedTo: "nl-va" }))
  assert.equal(result.error, "Assignee is outside the selected client workspace.")
  assert.equal(result.state.tasks.some((row) => row.title === "Synthetic assignment check"), false)
})

test("a stale deal from another workspace is rejected", () => {
  const switched = applyAction(withPerspective(seedOsState(), "client"), { type: "setClient", clientId: "northline" })
  const result = applyAction(switched.state, createPayload({
    title: "Stale deal assignment",
    dealId: "PR-2026-001",
    assignedTo: "nl-va",
  }))
  assert.equal(result.error, "Deal is outside the selected client workspace.")
})

test("missing required fields return meaningful errors", () => {
  const state = withPerspective(seedOsState(), "client")
  assert.equal(applyAction(state, createPayload({ title: "   " })).error, "Task title is required.")
  assert.equal(applyAction(state, createPayload({ description: "" })).error, "Task description is required.")
  assert.equal(applyAction(state, createPayload({ assignedTo: "" })).error, "Select a VA in this workspace to assign the task.")
  assert.equal(applyAction(state, createPayload({ dueAt: "" })).error, "A valid task deadline is required.")
})

test("repeated identical submissions do not create a duplicate task", () => {
  const first = applyAction(withPerspective(seedOsState(), "client"), createPayload({ title: "Duplicate guard task" }))
  const second = applyAction(withPerspective(first.state, "client"), createPayload({ title: "Duplicate guard task" }))
  assert.equal(second.error, `This task was already created as ${first.state.tasks[0].id}.`)
  assert.equal(second.state.tasks.filter((row) => row.title === "Duplicate guard task").length, 1)
})

test("VA still cannot assign a task and existing collaboration still works", () => {
  const denied = applyAction(withPerspective(seedOsState(), "va"), createPayload({ title: "VA cannot assign" }))
  assert.equal(denied.error, "Only the client or CSM perspective can assign a task in this sandbox.")
  const scenario = applyAction(seedOsState(), { type: "runScenario", scenario: "A" })
  assert.equal(scenario.scenario?.status, "passed")
})
