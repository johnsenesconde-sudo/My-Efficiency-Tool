import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"
import { latestRevisionFeedback } from "../src/reva-os/collaboration.ts"
import { applyAction } from "../src/reva-os/engine.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import { filterWorkspaceTasks, resolveNotificationTaskId, taskKpis, taskRecordKey, uniqueWorkspaceTasks } from "../src/reva-os/task-workspace.ts"
import type { OsState } from "../src/reva-os/types.ts"

function withPerspective(state: OsState, perspective: OsState["perspective"], clientId = state.selectedClientId) {
  return { ...state, perspective, selectedClientId: clientId }
}

function createPayload(title: string, dealId = "PR-2026-001") {
  return {
    type: "createTask" as const,
    title,
    description: `${title} description`,
    dealId,
    assignedTo: "pr-va-acq",
    priority: "High" as const,
    dueAt: "2026-12-30T21:00:00.000Z",
  }
}

test("workspace task list keeps independent records that share a deal or title", () => {
  const first = applyAction(withPerspective(seedOsState(), "client"), { ...createPayload("Shared title task"), description: "First independent record." })
  const second = applyAction(first.state, { ...createPayload("Shared title task"), description: "Second independent record." })
  const tasks = uniqueWorkspaceTasks(withPerspective(second.state, "client"))
  const created = tasks.filter((row) => row.title === "Shared title task")
  assert.equal(first.error, undefined)
  assert.equal(second.error, undefined)
  assert.equal(created.length, 2)
  assert.notEqual(created[0]?.id, created[1]?.id)
  assert.equal(created[0]?.dealId, created[1]?.dealId)
  assert.equal(new Set(tasks.map(taskRecordKey)).size, tasks.length)
})

test("duplicate task presentations collapse to one workspace record", () => {
  const state = seedOsState()
  const clone = { ...state, tasks: [...state.tasks, state.tasks[0]!] }
  const unique = uniqueWorkspaceTasks(clone)
  assert.equal(unique.filter((row) => row.id === state.tasks[0]?.id).length, 1)
})

test("filters, search, and KPI counts use unique visible tasks", () => {
  const created = applyAction(withPerspective(seedOsState(), "client"), createPayload("Filter search task", "PR-2026-003"))
  const submitted = applyAction(withPerspective(created.state, "va"), { type: "submitTask", taskId: created.state.tasks[0]!.id, evidence: "Packet" })
  const client = withPerspective(submitted.state, "client")
  const reviewRows = filterWorkspaceTasks(client, { filter: "review", search: "", assigneeId: "", priority: "", sort: "due" })
  const searchRows = filterWorkspaceTasks(client, { filter: "all", search: "Filter search task", assigneeId: "", priority: "", sort: "title" })
  const kpis = taskKpis(client)
  assert.equal(reviewRows.some((row) => row.title === "Filter search task"), true)
  assert.equal(searchRows.length, 1)
  assert.equal(kpis.review >= 1, true)
  assert.equal(filterWorkspaceTasks(client, { filter: "active", search: "", assigneeId: "", priority: "", sort: "due" }).every((row) => row.status !== "Completed"), true)
})

test("revision comments stay on the intended task", () => {
  const first = applyAction(withPerspective(seedOsState(), "client"), createPayload("Revision owner task"))
  const second = applyAction(first.state, createPayload("Unrelated sibling task"))
  const firstId = first.state.tasks.find((row) => row.title === "Revision owner task")!.id
  const secondId = second.state.tasks.find((row) => row.title === "Unrelated sibling task")!.id
  const submitted = applyAction(withPerspective(second.state, "va"), { type: "submitTask", taskId: firstId, evidence: "First packet" })
  const approval = submitted.state.approvals.find((row) => row.taskId === firstId && row.status === "Pending Review")!
  const revised = applyAction(withPerspective(submitted.state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  const owner = revised.state.tasks.find((row) => row.id === firstId)!
  const sibling = revised.state.tasks.find((row) => row.id === secondId)!
  assert.equal(revised.error, undefined)
  assert.equal(latestRevisionFeedback(withPerspective(revised.state, "va"), owner)?.message, "Please add the fictional repair note.")
  assert.equal(latestRevisionFeedback(withPerspective(revised.state, "va"), sibling), null)
})

test("VA sees only assigned unique tasks and Northline stays isolated", () => {
  const created = applyAction(withPerspective(seedOsState(), "csm"), createPayload("CSM assigned unique task"))
  const va = { ...created.state, perspective: "va" as const, actingPersonId: "pr-va-acq" }
  const northline = withPerspective(created.state, "csm", "northline")
  assert.equal(uniqueWorkspaceTasks(va).every((row) => row.assignedTo === "pr-va-acq"), true)
  assert.equal(uniqueWorkspaceTasks(northline).some((row) => row.title === "CSM assigned unique task"), false)
})

test("notification related ids resolve to the matching task", () => {
  const created = applyAction(withPerspective(seedOsState(), "client"), createPayload("Notification target task"))
  const task = created.state.tasks.find((row) => row.title === "Notification target task")!
  const submitted = applyAction(withPerspective(created.state, "va"), { type: "submitTask", taskId: task.id, evidence: "Packet" })
  const approval = submitted.state.approvals.find((row) => row.taskId === task.id)!
  assert.equal(resolveNotificationTaskId(submitted.state, task.id), task.id)
  assert.equal(resolveNotificationTaskId(submitted.state, approval.id), task.id)
})

test("tasks workspace source uses unique rows, filters, and a details drawer", () => {
  const workspace = fs.readFileSync(new URL("../src/reva-os/tasks-workspace.tsx", import.meta.url), "utf8")
  const page = fs.readFileSync(new URL("../src/reva-os/reva-os.tsx", import.meta.url), "utf8")
  const form = fs.readFileSync(new URL("../src/reva-os/review-form.tsx", import.meta.url), "utf8")
  assert.match(workspace, /taskRecordKey/)
  assert.match(workspace, /Open Details/)
  assert.match(workspace, /For my review/)
  assert.match(workspace, /Waiting on others/)
  assert.match(workspace, /TaskDetailsDrawer/)
  assert.doesNotMatch(page, /TaskReviewQueue/)
  assert.doesNotMatch(page, /function TaskCard/)
  assert.match(form, /Waiting for/)
  assert.match(form, /Request Revision/)
  assert.match(page, /resolveNotificationTaskId/)
})
