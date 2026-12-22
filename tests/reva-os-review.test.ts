import assert from "node:assert/strict"
import test from "node:test"
import { applyAction, metrics, pendingTaskReviews, scoped, visibleTaskReviews } from "../src/reva-os/engine.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import type { OsState } from "../src/reva-os/types.ts"

function withPerspective(state: OsState, perspective: OsState["perspective"], clientId = state.selectedClientId) {
  return { ...state, perspective, selectedClientId: clientId }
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

function assignAndSubmit() {
  const clientCreated = applyAction(withPerspective(seedOsState(), "client"), createPayload("Client review task"))
  const csmCreated = applyAction(withPerspective(clientCreated.state, "csm"), createPayload("CSM review task", "pr-va-tc"))
  const clientTask = clientCreated.state.tasks.find((row) => row.title === "Client review task")!
  const csmTask = csmCreated.state.tasks.find((row) => row.title === "CSM review task")!
  const clientSubmitted = applyAction(withPerspective(csmCreated.state, "va"), { type: "submitTask", taskId: clientTask.id, evidence: "Client task evidence" })
  const bothSubmitted = applyAction(withPerspective(clientSubmitted.state, "va"), { type: "submitTask", taskId: csmTask.id, evidence: "CSM task evidence" })
  return { state: bothSubmitted.state, clientTask, csmTask }
}

test("VA submission persists review records for client-assigned and CSM-assigned tasks", () => {
  const { state, clientTask, csmTask } = assignAndSubmit()
  assert.equal(state.tasks.find((row) => row.id === clientTask.id)?.status, "Submitted for Review")
  assert.equal(state.tasks.find((row) => row.id === csmTask.id)?.status, "Submitted for Review")
  assert.equal(state.tasks.find((row) => row.id === clientTask.id)?.createdBy, "pr-client")
  assert.equal(state.tasks.find((row) => row.id === csmTask.id)?.createdBy, "pr-csm")
  const clientApproval = state.approvals.find((row) => row.taskId === clientTask.id && row.status === "Pending Review")
  const csmApproval = state.approvals.find((row) => row.taskId === csmTask.id && row.status === "Pending Review")
  assert.equal(clientApproval?.approverId, "pr-client")
  assert.equal(csmApproval?.approverId, "pr-csm")
  assert.equal(state.tasks.find((row) => row.id === clientTask.id)?.waitingOn, "Client")
  assert.equal(state.tasks.find((row) => row.id === csmTask.id)?.waitingOn, "CSM")
})

test("authorized client and CSM reviewers see the correct submissions", () => {
  const { state, clientTask, csmTask } = assignAndSubmit()
  const clientReviews = visibleTaskReviews(withPerspective(state, "client"))
  const csmReviews = visibleTaskReviews(withPerspective(state, "csm"))
  assert.equal(clientReviews.some((row) => row.task.id === clientTask.id), true)
  assert.equal(clientReviews.some((row) => row.task.id === csmTask.id), false)
  assert.equal(csmReviews.some((row) => row.task.id === csmTask.id), true)
  assert.equal(csmReviews.some((row) => row.task.id === clientTask.id), false)
})

test("unrelated reviewers cannot approve another reviewer's submission", () => {
  const { state, clientTask, csmTask } = assignAndSubmit()
  const clientApproval = state.approvals.find((row) => row.taskId === clientTask.id)!
  const csmApproval = state.approvals.find((row) => row.taskId === csmTask.id)!
  const csmOnClient = applyAction(withPerspective(state, "csm"), { type: "decideApproval", approvalId: clientApproval.id, decision: "Approved", comment: "CSM should not approve client work." })
  const clientOnCsm = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: csmApproval.id, decision: "Approved", comment: "Client should not approve CSM work." })
  const vaAttempt = applyAction(withPerspective(state, "va"), { type: "decideApproval", approvalId: clientApproval.id, decision: "Approved", comment: "VA cannot approve." })
  assert.equal(csmOnClient.error, "This reviewer is not authorized to decide the selected submission.")
  assert.equal(clientOnCsm.error, "This reviewer is not authorized to decide the selected submission.")
  assert.equal(vaAttempt.error, "Only an authorized Client or CSM reviewer can approve or request revisions.")
})

test("approval center eligibility, overview counters, and notifications follow the reviewer", () => {
  const before = metrics(seedOsState()).pendingApprovals
  const { state, clientTask, csmTask } = assignAndSubmit()
  assert.equal(metrics(state).pendingApprovals, before + 2)
  assert.equal(pendingTaskReviews(state).some((row) => row.task.id === clientTask.id && row.reviewerId === "pr-client"), true)
  assert.equal(pendingTaskReviews(state).some((row) => row.task.id === csmTask.id && row.reviewerId === "pr-csm"), true)
  assert.equal(state.notifications.some((row) => row.userId === "pr-client" && row.body.includes(clientTask.id) && row.href === "tasks"), true)
  assert.equal(state.notifications.some((row) => row.userId === "pr-csm" && row.body.includes(csmTask.id) && row.href === "tasks"), true)
  assert.equal(state.notifications.filter((row) => row.dedupeKey.startsWith("approval-pending:") && row.body.includes(clientTask.id)).length, 1)
})

test("reviewer requests revision, VA resubmits, and reviewer approves", () => {
  const { state, clientTask } = assignAndSubmit()
  const first = state.approvals.find((row) => row.taskId === clientTask.id)!
  const missingFeedback = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: first.id, decision: "Revision Requested", comment: "no" })
  assert.equal(missingFeedback.error, "Revision feedback is required.")
  const revised = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: first.id, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  assert.equal(revised.error, undefined)
  assert.equal(revised.state.tasks.find((row) => row.id === clientTask.id)?.status, "Revision Required")
  assert.equal(revised.state.approvals.find((row) => row.id === first.id)?.comments.includes("Please add the fictional repair note."), true)
  assert.equal(revised.state.notifications.some((row) => row.userId === "pr-va-acq" && row.body.includes("Please add the fictional repair note.")), true)
  const resubmitted = applyAction(withPerspective(revised.state, "va"), { type: "submitTask", taskId: clientTask.id, evidence: "Repair note added" })
  assert.equal(resubmitted.state.tasks.find((row) => row.id === clientTask.id)?.status, "Submitted for Review")
  const second = resubmitted.state.approvals.find((row) => row.taskId === clientTask.id && row.status === "Pending Review")!
  assert.equal(second.version, 2)
  assert.equal(visibleTaskReviews(withPerspective(resubmitted.state, "client")).some((row) => row.task.id === clientTask.id), true)
  const approved = applyAction(withPerspective(resubmitted.state, "client"), { type: "decideApproval", approvalId: second.id, decision: "Approved", comment: "Revised work approved." })
  assert.equal(approved.state.tasks.find((row) => row.id === clientTask.id)?.status, "Completed")
  assert.equal(approved.state.approvals.find((row) => row.id === first.id)?.status, "Revision Requested")
  assert.equal(approved.state.notifications.some((row) => row.userId === "pr-va-acq" && row.title === "Reviewer approved submitted work"), true)
})

test("duplicate submissions and duplicate decisions are rejected", () => {
  const { state, clientTask } = assignAndSubmit()
  const duplicateSubmit = applyAction(withPerspective(state, "va"), { type: "submitTask", taskId: clientTask.id, evidence: "Second submit" })
  assert.equal(duplicateSubmit.error, "This task cannot be submitted from its current status.")
  const approval = state.approvals.find((row) => row.taskId === clientTask.id)!
  const firstDecision = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Approved", comment: "Approved once." })
  const secondDecision = applyAction(withPerspective(firstDecision.state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Approved", comment: "Approved twice." })
  assert.equal(firstDecision.error, undefined)
  assert.equal(secondDecision.error, "This approval already has a decision.")
})

test("workspace switching and Northline isolation hide PurchRock submissions", () => {
  const { state, clientTask } = assignAndSubmit()
  const switched = applyAction(state, { type: "setClient", clientId: "northline" })
  const northline = withPerspective(switched.state, "csm", "northline")
  assert.equal(visibleTaskReviews(northline).some((row) => row.task.id === clientTask.id), false)
  assert.equal(scoped(northline).tasks.some((row) => row.id === clientTask.id), false)
  const northlineDecide = applyAction(northline, { type: "decideApproval", approvalId: state.approvals.find((row) => row.taskId === clientTask.id)!.id, decision: "Approved", comment: "Northline cannot approve." })
  assert.equal(northlineDecide.error, "Approval is outside the selected client workspace.")
})

test("submitted tasks remain visible after a persistence round trip", () => {
  const { state, clientTask, csmTask } = assignAndSubmit()
  const restored = JSON.parse(JSON.stringify(state)) as OsState
  assert.equal(visibleTaskReviews(withPerspective(restored, "client")).some((row) => row.task.id === clientTask.id), true)
  assert.equal(visibleTaskReviews(withPerspective(restored, "csm")).some((row) => row.task.id === csmTask.id), true)
})

test("existing submitted tasks without a new VA submit remain discoverable from persisted records", () => {
  const seeded = seedOsState()
  const submitted = {
    ...seeded,
    tasks: seeded.tasks.map((row) => row.id === "T-1001" ? { ...row, status: "Submitted for Review" as const, waitingOn: "Client" as const, evidence: "Synthetic completed work", acknowledged: true } : row),
  }
  const reviews = pendingTaskReviews(submitted)
  const discovered = reviews.find((row) => row.task.id === "T-1001")
  assert.equal(Boolean(discovered), true)
  assert.equal(discovered?.approval, null)
  assert.equal(discovered?.reviewerId, "pr-client")
  assert.equal(visibleTaskReviews(withPerspective(submitted, "client")).some((row) => row.task.id === "T-1001"), true)
  const decided = applyAction(withPerspective(submitted, "client"), { type: "decideApproval", approvalId: "derived:T-1001", decision: "Approved", comment: "Approved from derived review." })
  assert.equal(decided.error, undefined)
  assert.equal(decided.state.tasks.find((row) => row.id === "T-1001")?.status, "Completed")
})
