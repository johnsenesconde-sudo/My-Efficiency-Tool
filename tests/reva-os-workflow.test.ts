import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"
import { applyAction } from "../src/reva-os/engine.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import type { OsState } from "../src/reva-os/types.ts"
import { applicableWorkflowForClient, applicableWorkflowForDeal, evaluateStageTransition, workspacePipelineStages } from "../src/reva-os/workflow.ts"

function clone(state: OsState): OsState {
  return JSON.parse(JSON.stringify(state)) as OsState
}

function asRole(state: OsState, perspective: OsState["perspective"], clientId = state.selectedClientId) {
  return { ...clone(state), selectedClientId: clientId, perspective }
}

function publishWorkspace(start: OsState, clientId: string) {
  let state = asRole(start, "csm", clientId)
  const submitted = applyAction(state, { type: "submitConfigReview", clientId })
  assert.equal(submitted.error, undefined)
  state = applyAction(submitted.state, { type: "setPerspective", perspective: "client" }).state
  const approved = applyAction(state, { type: "approveConfig", clientId })
  assert.equal(approved.error, undefined)
  state = applyAction(approved.state, { type: "setPerspective", perspective: "csm" }).state
  const published = applyAction(state, { type: "publishConfig", clientId })
  assert.equal(published.error, undefined)
  return published.state
}

test("unpublished workspaces cannot change deal stages", () => {
  const start = asRole(seedOsState(), "csm")
  const result = applyAction(start, { type: "changeStage", dealId: "PR-2026-001", stage: "Contact Attempted" })
  assert.match(result.error ?? "", /No published workflow is available/)
  assert.equal(result.state.deals.find((row) => row.id === "PR-2026-001")?.stage, "New Lead")
  assert.equal(applicableWorkflowForDeal(start, "PR-2026-001").available, false)
})

test("complete published requirements allow an authorized transition", () => {
  const published = publishWorkspace(seedOsState(), "purchrock")
  const moved = applyAction(asRole(published, "csm"), { type: "changeStage", dealId: "PR-2026-001", stage: "Contact Attempted" })
  assert.equal(moved.error, undefined)
  assert.equal(moved.state.deals.find((row) => row.id === "PR-2026-001")?.stage, "Contact Attempted")
  assert.equal(moved.state.deals.find((row) => row.id === "PR-2026-001")?.workflowVersion, 1)
})

test("missing required fields block the transition", () => {
  const published = publishWorkspace(seedOsState(), "purchrock")
  const deal = published.deals.find((row) => row.id === "PR-2026-001")!
  deal.address = ""
  const result = applyAction(asRole(published, "csm"), { type: "changeStage", dealId: "PR-2026-001", stage: "Contact Attempted" })
  assert.match(result.error ?? "", /Required field address is missing/)
  assert.equal(result.validation?.missing.some((row) => row.kind === "field" && row.key === "address"), true)
  assert.equal(result.state.deals.find((row) => row.id === "PR-2026-001")?.stage, "New Lead")
})

test("missing required documents block the transition", () => {
  const published = publishWorkspace(seedOsState(), "purchrock")
  const deal = published.deals.find((row) => row.id === "PR-2026-005")!
  deal.blocked = false
  deal.blockedReason = null
  const result = applyAction(asRole(published, "csm"), { type: "changeStage", dealId: "PR-2026-005", stage: "Due Diligence" })
  assert.match(result.error ?? "", /inspection-report\.txt/)
  assert.equal(result.validation?.missing.some((row) => row.kind === "document" && row.key === "inspection-report.txt"), true)
})

test("incomplete required tasks block the transition", () => {
  let state = asRole(seedOsState(), "csm")
  const stage = state.workspaceConfigs.find((row) => row.clientId === "purchrock")!.workflow.find((row) => row.name === "Contact Attempted")!
  const updated = applyAction(state, { type: "updateWorkflowStage", clientId: "purchrock", stage: { ...stage, requiredTasks: ["Confirm seller callback"] } })
  assert.equal(updated.error, undefined)
  state = publishWorkspace(updated.state, "purchrock")
  const blocked = applyAction(asRole(state, "csm"), { type: "changeStage", dealId: "PR-2026-001", stage: "Contact Attempted" })
  assert.match(blocked.error ?? "", /Required task Confirm seller callback is missing/)
  const created = applyAction(asRole(blocked.state, "csm"), {
    type: "createTask",
    title: "Confirm seller callback",
    description: "Synthetic required stage task.",
    dealId: "PR-2026-001",
    assignedTo: "pr-va-acq",
    priority: "High",
    dueAt: "2026-12-23T21:00:00.000Z",
  })
  assert.equal(created.error, undefined)
  const stillOpen = applyAction(asRole(created.state, "csm"), { type: "changeStage", dealId: "PR-2026-001", stage: "Contact Attempted" })
  assert.match(stillOpen.error ?? "", /Confirm seller callback is Assigned/)
  const task = created.state.tasks.find((row) => row.title === "Confirm seller callback")!
  task.status = "Completed"
  const moved = applyAction(asRole(created.state, "csm"), { type: "changeStage", dealId: "PR-2026-001", stage: "Contact Attempted" })
  assert.equal(moved.error, undefined)
})

test("pending or rejected approvals block the transition", () => {
  const published = publishWorkspace(seedOsState(), "purchrock")
  const pendingDeal = published.deals.find((row) => row.id === "PR-2026-003")!
  pendingDeal.stage = "Offer Preparation"
  published.approvals.unshift({
    id: "AP-PEND",
    clientId: "purchrock",
    dealId: "PR-2026-003",
    taskId: null,
    type: "Purchase offer review",
    submittedBy: "pr-va-acq",
    approverId: "pr-client",
    version: 1,
    submission: "Synthetic offer",
    status: "Pending Review",
    submittedAt: published.simulatedNow,
    decidedAt: null,
    comments: [],
  })
  const pending = applyAction(asRole(published, "csm"), { type: "changeStage", dealId: "PR-2026-003", stage: "Offer Submitted" })
  assert.match(pending.error ?? "", /Pending Review/)

  const rejectedState = clone(published)
  rejectedState.approvals = rejectedState.approvals.filter((row) => row.id !== "AP-PEND")
  rejectedState.approvals.unshift({
    id: "AP-REJ",
    clientId: "purchrock",
    dealId: "PR-2026-003",
    taskId: null,
    type: "Purchase offer review",
    submittedBy: "pr-va-acq",
    approverId: "pr-client",
    version: 1,
    submission: "Synthetic offer",
    status: "Rejected",
    submittedAt: rejectedState.simulatedNow,
    decidedAt: rejectedState.simulatedNow,
    comments: ["Rejected in fixture"],
  })
  const rejected = applyAction(asRole(rejectedState, "csm"), { type: "changeStage", dealId: "PR-2026-003", stage: "Offer Submitted" })
  assert.match(rejected.error ?? "", /Rejected/)
})

test("unauthorized transitions and direct handler calls cannot bypass validation", () => {
  const published = publishWorkspace(seedOsState(), "purchrock")
  const va = applyAction(asRole(published, "va"), { type: "changeStage", dealId: "PR-2026-005", stage: "Due Diligence" })
  assert.match(va.error ?? "", /cannot move this deal|inspection-report|blocked/i)
  const outsider = applyAction(asRole(published, "csm", "purchrock"), { type: "changeStage", dealId: "NL-2026-001", stage: "Qualified" })
  assert.equal(outsider.error, "Deal is outside the selected client workspace.")
  const skipped = applyAction(asRole(published, "csm"), { type: "changeStage", dealId: "PR-2026-001", stage: "Offer Submitted" })
  assert.match(skipped.error ?? "", /Move through Offer Preparation/)
  const evaluation = evaluateStageTransition(asRole(published, "csm"), "PR-2026-001", "Offer Submitted")
  assert.equal(evaluation.allowed, false)
})

test("draft changes do not override existing published workflows", () => {
  const published = publishWorkspace(seedOsState(), "purchrock")
  const stage = published.workspaceConfigs.find((row) => row.clientId === "purchrock")!.workflow.find((row) => row.name === "Contact Attempted")!
  const drafted = applyAction(asRole(published, "csm"), {
    type: "updateWorkflowStage",
    clientId: "purchrock",
    stage: { ...stage, requiredDocuments: ["draft-only.txt"] },
  })
  assert.equal(drafted.error, undefined)
  assert.equal(drafted.state.workspaceConfigs.find((row) => row.clientId === "purchrock")?.status, "Draft")
  const moved = applyAction(asRole(drafted.state, "csm"), { type: "changeStage", dealId: "PR-2026-001", stage: "Contact Attempted" })
  assert.equal(moved.error, undefined)
  assert.equal(moved.state.deals.find((row) => row.id === "PR-2026-001")?.workflowVersion, 1)
  assert.equal(applicableWorkflowForDeal(moved.state, "PR-2026-001").workflowVersion, 1)
})

test("PurchRock and Northline use their own published configuration", () => {
  const purchrock = publishWorkspace(seedOsState(), "purchrock")
  assert.deepEqual(workspacePipelineStages(purchrock, "purchrock").slice(0, 3), ["New Lead", "Contact Attempted", "Seller Interested"])
  const northlineUnpublished = asRole(purchrock, "csm", "northline")
  assert.equal(applicableWorkflowForClient(northlineUnpublished, "northline").available, false)
  const northlineBlocked = applyAction(northlineUnpublished, { type: "changeStage", dealId: "NL-2026-001", stage: "Qualified" })
  assert.match(northlineBlocked.error ?? "", /No published workflow is available/)
  const northline = publishWorkspace(purchrock, "northline")
  const switched = asRole(northline, "csm", "northline")
  assert.deepEqual(workspacePipelineStages(switched, "northline"), ["New Lead", "Qualified", "Offer Submitted", "Under Contract", "Closed"])
  const moved = applyAction(switched, { type: "changeStage", dealId: "NL-2026-001", stage: "Qualified" })
  assert.equal(moved.error, undefined)
  assert.equal(workspacePipelineStages(asRole(moved.state, "csm", "purchrock"), "purchrock").includes("Contact Attempted"), true)
})

test("repeated blocked validation does not create duplicate tasks or notifications", () => {
  const published = publishWorkspace(seedOsState(), "purchrock")
  const beforeTasks = published.tasks.length
  const beforeNotes = published.notifications.length
  const first = applyAction(asRole(published, "csm"), { type: "changeStage", dealId: "PR-2026-005", stage: "Due Diligence" })
  const second = applyAction(asRole(first.state, "csm"), { type: "changeStage", dealId: "PR-2026-005", stage: "Due Diligence" })
  assert.ok(first.error)
  assert.ok(second.error)
  assert.equal(second.state.tasks.length, beforeTasks)
  assert.equal(second.state.notifications.length, beforeNotes)
})

test("blocked-deal and closing protections remain in force", () => {
  const published = publishWorkspace(seedOsState(), "purchrock")
  const blocked = applyAction(asRole(published, "csm"), { type: "changeStage", dealId: "PR-2026-005", stage: "Due Diligence" })
  assert.match(blocked.error ?? "", /Inspection report is missing/)
  const uploaded = applyAction(asRole(published, "csm"), {
    type: "uploadDocument",
    dealId: "PR-2026-005",
    folder: "02_Due_Diligence_&_Inspections",
    name: "inspection-report.txt",
    content: "SYNTHETIC inspection report.",
  })
  assert.equal(uploaded.error, undefined)
  const moved = applyAction(asRole(uploaded.state, "csm"), { type: "changeStage", dealId: "PR-2026-005", stage: "Due Diligence" })
  assert.equal(moved.error, undefined)
})

test("live store clone keeps PurchRock on published version 1 and Northline unpublished", () => {
  const live = JSON.parse(fs.readFileSync(".data/reva-os.json", "utf8")) as OsState
  const purchrock = applicableWorkflowForDeal({ ...live, selectedClientId: "purchrock", perspective: "csm" }, "PR-2026-001")
  assert.equal(purchrock.available, true)
  assert.equal(purchrock.workflowVersion, 1)
  assert.equal(purchrock.source, "published-snapshot")
  assert.equal(live.deals.every((row) => row.workflowVersion === 1), true)
  const northline = applicableWorkflowForDeal({ ...live, selectedClientId: "northline", perspective: "csm" }, "NL-2026-001")
  assert.equal(northline.available, false)
  assert.match(northline.reason ?? "", /never been published|Under Review/)
  assert.equal(workspacePipelineStages({ ...live, selectedClientId: "northline" }, "northline").length, 0)
  assert.equal(workspacePipelineStages({ ...live, selectedClientId: "purchrock" }, "purchrock").includes("Contact Attempted"), true)
})
