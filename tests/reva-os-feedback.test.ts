import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import { canViewTaskCollaboration, clientOutstandingTasks, latestDecisionFeedback, latestRevisionFeedback, latestVaSubmission, overviewReviewRow, overviewTaskRow, submittedTasksWaitingOnCsm, taskFeedbackHistory, visibleRevisionTasks } from "../src/reva-os/collaboration.ts"
import { actorCanDecideReview, applyAction, metrics, scoped, visibleTaskReviews, workspaceVisiblePendingReviews } from "../src/reva-os/engine.ts"
import { migrateOsState } from "../src/reva-os/migrate.ts"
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

function assignSubmitAndReview(reviewer: "client" | "csm", title: string, assignedTo = "pr-va-acq") {
  const created = applyAction(withPerspective(seedOsState(), reviewer), createPayload(title, assignedTo))
  const task = created.state.tasks.find((row) => row.title === title)!
  const submitted = applyAction(withPerspective(created.state, "va"), { type: "submitTask", taskId: task.id, evidence: `${title} evidence` })
  const approval = submitted.state.approvals.find((row) => row.taskId === task.id && row.status === "Pending Review")!
  return { state: submitted.state, task, approval }
}

test("client revision feedback is visible to the assigned VA from the approval record", () => {
  const { state, task, approval } = assignSubmitAndReview("client", "Client revision visibility")
  const revised = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  const vaState = withPerspective(revised.state, "va")
  const current = vaState.tasks.find((row) => row.id === task.id)!
  const feedback = latestRevisionFeedback(vaState, current)
  assert.equal(revised.error, undefined)
  assert.equal(current.status, "Revision Required")
  assert.equal(feedback?.message, "Please add the fictional repair note.")
  assert.equal(feedback?.actorId, "pr-client")
  assert.equal(feedback?.recipientId, "pr-va-acq")
  assert.equal(feedback?.relatedTaskId, task.id)
  assert.equal(feedback?.relatedApprovalId, approval.id)
  assert.equal(feedback?.relatedDealId, "PR-2026-001")
  assert.equal(feedback?.workspaceId, "purchrock")
  assert.equal(feedback?.nextAction, "Update the evidence and resubmit.")
  assert.equal(visibleRevisionTasks(vaState).some((row) => row.id === task.id), true)
})

test("CSM revision feedback is visible to the assigned VA from the approval record", () => {
  const { state, task, approval } = assignSubmitAndReview("csm", "CSM revision visibility", "pr-va-tc")
  const revised = applyAction(withPerspective(state, "csm"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "Please attach the fictional inspection summary." })
  const vaState = withPerspective(revised.state, "va")
  const current = vaState.tasks.find((row) => row.id === task.id)!
  const feedback = latestRevisionFeedback(vaState, current)
  assert.equal(revised.error, undefined)
  assert.equal(feedback?.message, "Please attach the fictional inspection summary.")
  assert.equal(feedback?.actorId, "pr-csm")
  assert.equal(feedback?.recipientId, "pr-va-tc")
})

test("existing revision records become visible without another revision request", () => {
  const seeded = seedOsState()
  const existing: OsState = {
    ...seeded,
    perspective: "va",
    tasks: [
      {
        id: "T-7yw69s",
        clientId: "purchrock",
        dealId: "PR-2026-001",
        title: "Review fictional repair notes",
        description: "Created from the sandbox task form.",
        assignedTo: "pr-va-acq",
        createdBy: "pr-client",
        priority: "High",
        dueAt: "2026-12-24T02:00:00.000Z",
        status: "Revision Required",
        waitingOn: "VA",
        evidence: "Synthetic completed work",
        acknowledged: true,
        createdAt: "2026-12-21T14:00:00.000Z",
      },
      ...seeded.tasks,
    ],
    approvals: [
      {
        id: "AP-xrg0wi",
        clientId: "purchrock",
        dealId: "PR-2026-001",
        taskId: "T-7yw69s",
        type: "Task review",
        submittedBy: "pr-va-acq",
        approverId: "pr-client",
        version: 1,
        submission: "Synthetic completed work",
        status: "Revision Requested",
        submittedAt: "2026-12-21T14:00:00.000Z",
        decidedAt: "2026-12-21T14:00:00.000Z",
        comments: ["needs more revision"],
      },
      ...seeded.approvals,
    ],
  }
  const task = existing.tasks.find((row) => row.id === "T-7yw69s")!
  const feedback = latestRevisionFeedback(existing, task)
  assert.equal(feedback?.message, "needs more revision")
  assert.equal(feedback?.relatedApprovalId, "AP-xrg0wi")
  assert.equal(feedback?.actorName, "Maya Chen")
  assert.equal(existing.tasks.find((row) => row.id === "T-7yw69s")?.status, "Revision Required")
})

test("empty or whitespace-only revision comments are rejected", () => {
  const { state, approval } = assignSubmitAndReview("client", "Empty revision comment")
  const empty = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "" })
  const whitespace = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "        " })
  assert.equal(empty.error, "Revision feedback is required.")
  assert.equal(whitespace.error, "Revision feedback is required.")
  assert.equal(empty.state.approvals.find((row) => row.id === approval.id)?.status, "Pending Review")
})

test("multiple revision cycles preserve separate historical comments", () => {
  const { state, task, approval } = assignSubmitAndReview("client", "Revision history")
  const first = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  const resubmitted = applyAction(withPerspective(first.state, "va"), { type: "submitTask", taskId: task.id, evidence: "Repair note added" })
  const secondApproval = resubmitted.state.approvals.find((row) => row.taskId === task.id && row.status === "Pending Review")!
  const second = applyAction(withPerspective(resubmitted.state, "client"), { type: "decideApproval", approvalId: secondApproval.id, decision: "Revision Requested", comment: "Please also add the fictional roof photo." })
  const vaState = withPerspective(second.state, "va")
  const current = vaState.tasks.find((row) => row.id === task.id)!
  const history = taskFeedbackHistory(vaState, current).filter((row) => row.actionType === "revision_requested")
  assert.equal(first.state.approvals.find((row) => row.id === approval.id)?.comments.includes("Please add the fictional repair note."), true)
  assert.equal(second.state.approvals.find((row) => row.id === secondApproval.id)?.comments.includes("Please also add the fictional roof photo."), true)
  assert.equal(history.some((row) => row.message === "Please add the fictional repair note."), true)
  assert.equal(history.some((row) => row.message === "Please also add the fictional roof photo."), true)
  assert.equal(latestRevisionFeedback(vaState, current)?.message, "Please also add the fictional roof photo.")
})

test("resubmission and later approval preserve previous reviewer feedback", () => {
  const { state, task, approval } = assignSubmitAndReview("client", "Preserve revision history")
  const revised = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  const resubmitted = applyAction(withPerspective(revised.state, "va"), { type: "submitTask", taskId: task.id, evidence: "Repair note added" })
  const second = resubmitted.state.approvals.find((row) => row.taskId === task.id && row.status === "Pending Review")!
  const approved = applyAction(withPerspective(resubmitted.state, "client"), { type: "decideApproval", approvalId: second.id, decision: "Approved", comment: "Revised work approved." })
  const vaState = withPerspective(approved.state, "va")
  const current = vaState.tasks.find((row) => row.id === task.id)!
  const history = taskFeedbackHistory(vaState, current)
  assert.equal(approved.state.tasks.find((row) => row.id === task.id)?.status, "Completed")
  assert.equal(approved.state.approvals.find((row) => row.id === approval.id)?.comments.includes("Please add the fictional repair note."), true)
  assert.equal(approved.state.approvals.find((row) => row.id === second.id)?.submission, "Repair note added")
  assert.equal(history.some((row) => row.message === "Please add the fictional repair note."), true)
  assert.equal(latestDecisionFeedback(vaState, current)?.message, "Revised work approved.")
})

test("revision notifications reference the correct task and reading them does not remove feedback", () => {
  const { state, task, approval } = assignSubmitAndReview("client", "Notification feedback")
  const revised = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  const notice = revised.state.notifications.find((row) => row.userId === "pr-va-acq" && row.dedupeKey === `task-revision:${task.id}:pr-va-acq`)
  assert.equal(notice?.body.includes(task.id), true)
  assert.equal(notice?.body.includes("Please add the fictional repair note."), true)
  assert.equal(notice?.href, "tasks")
  const read = applyAction(withPerspective(revised.state, "va"), { type: "markRead", notificationId: notice!.id })
  const current = read.state.tasks.find((row) => row.id === task.id)!
  assert.equal(read.state.notifications.find((row) => row.id === notice!.id)?.read, true)
  assert.equal(latestRevisionFeedback(withPerspective(read.state, "va"), current)?.message, "Please add the fictional repair note.")
})

test("overview counters drop after a revision and VA revision tasks remain visible", () => {
  const before = metrics(seedOsState()).pendingApprovals
  const { state, task, approval } = assignSubmitAndReview("client", "Overview revision counter")
  assert.equal(metrics(state).pendingApprovals, before + 1)
  const revised = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  assert.equal(metrics(revised.state).pendingApprovals, before)
  assert.equal(visibleRevisionTasks(withPerspective(revised.state, "va")).some((row) => row.id === task.id), true)
  assert.equal(visibleTaskReviews(withPerspective(revised.state, "client")).some((row) => row.task.id === task.id), false)
})

test("unauthorized users cannot view or modify PurchRock revision feedback", () => {
  const { state, task, approval } = assignSubmitAndReview("client", "Unauthorized feedback")
  const revised = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  const northlineVa = withPerspective(revised.state, "va", "northline")
  const switched = applyAction(revised.state, { type: "setClient", clientId: "northline" })
  const northline = withPerspective(switched.state, "csm", "northline")
  const purchrockTask = revised.state.tasks.find((row) => row.id === task.id)!
  assert.equal(latestRevisionFeedback(northlineVa, purchrockTask), null)
  assert.equal(latestRevisionFeedback(northline, purchrockTask), null)
  assert.equal(scoped(northline).tasks.some((row) => row.id === task.id), false)
  const northlineDecide = applyAction(northline, { type: "decideApproval", approvalId: approval.id, decision: "Approved", comment: "Northline cannot decide." })
  assert.equal(northlineDecide.error, "Approval is outside the selected client workspace.")
  const vaDecide = applyAction(withPerspective(revised.state, "va"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "VA cannot change this feedback." })
  assert.equal(vaDecide.error, "Only an authorized Client or CSM reviewer can approve or request revisions.")
})

test("refreshing and switching perspectives preserve revision feedback visibility", () => {
  const { state, task, approval } = assignSubmitAndReview("client", "Perspective persistence")
  const revised = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  const restored = JSON.parse(JSON.stringify(revised.state)) as OsState
  const vaState = withPerspective(restored, "va")
  const clientState = withPerspective(restored, "client")
  const current = restored.tasks.find((row) => row.id === task.id)!
  assert.equal(latestRevisionFeedback(vaState, current)?.message, "Please add the fictional repair note.")
  assert.equal(latestRevisionFeedback(clientState, current)?.message, "Please add the fictional repair note.")
  const northline = applyAction(vaState, { type: "setClient", clientId: "northline" })
  assert.equal(visibleRevisionTasks(withPerspective(northline.state, "va")).some((row) => row.id === task.id), false)
  const back = applyAction(northline.state, { type: "setClient", clientId: "purchrock" })
  assert.equal(latestRevisionFeedback(withPerspective(back.state, "va"), back.state.tasks.find((row) => row.id === task.id)!)?.message, "Please add the fictional repair note.")
})

test("repeated revision decisions and acknowledgements do not duplicate notifications or history", () => {
  const { state, task, approval } = assignSubmitAndReview("client", "Duplicate revision guard")
  const first = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  const second = applyAction(withPerspective(first.state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  const notices = first.state.notifications.filter((row) => row.dedupeKey === `task-revision:${task.id}:pr-va-acq`)
  const activities = first.state.activities.filter((row) => row.taskId === task.id && row.text.includes("Revision Requested"))
  assert.equal(second.error, "This approval already has a decision.")
  assert.equal(notices.length, 1)
  assert.equal(activities.length, 1)
  const acknowledged = applyAction(withPerspective(first.state, "va"), { type: "acknowledgeTask", taskId: task.id })
  const acknowledgedAgain = applyAction(withPerspective(acknowledged.state, "va"), { type: "acknowledgeTask", taskId: task.id })
  assert.equal(acknowledgedAgain.state.activities.filter((row) => row.taskId === task.id && row.text.includes("acknowledged")).length, acknowledged.state.activities.filter((row) => row.taskId === task.id && row.text.includes("acknowledged")).length)
})

test("existing task assignment and review behavior remains functional", () => {
  const created = applyAction(withPerspective(seedOsState(), "client"), createPayload("Assignment still works"))
  const task = created.state.tasks.find((row) => row.title === "Assignment still works")!
  assert.equal(created.error, undefined)
  assert.equal(task.assignedTo, "pr-va-acq")
  assert.equal(created.state.notifications.some((row) => row.dedupeKey === `task-assigned:${task.id}:pr-va-acq`), true)
  const submitted = applyAction(withPerspective(created.state, "va"), { type: "submitTask", taskId: task.id, evidence: "Assignment evidence" })
  assert.equal(visibleTaskReviews(withPerspective(submitted.state, "client")).some((row) => row.task.id === task.id), true)
  const approval = submitted.state.approvals.find((row) => row.taskId === task.id)!
  const approved = applyAction(withPerspective(submitted.state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Approved", comment: "Approved in sandbox." })
  assert.equal(approved.state.tasks.find((row) => row.id === task.id)?.status, "Completed")
})

test("missing legacy revision comments are identified instead of invented", () => {
  const seeded = seedOsState()
  const legacy: OsState = {
    ...seeded,
    perspective: "va",
    tasks: seeded.tasks.map((row) => row.id === "T-1001" ? { ...row, status: "Revision Required" as const, waitingOn: "VA" as const } : row),
  }
  const task = legacy.tasks.find((row) => row.id === "T-1001")!
  const feedback = latestRevisionFeedback(legacy, task)
  assert.equal(feedback?.missingLegacyFeedback, true)
  assert.equal(feedback?.message, null)
})

test("VA submission comments persist on the task and approval records", () => {
  const { state, task, approval } = assignSubmitAndReview("client", "Persist VA comment")
  assert.equal(state.tasks.find((row) => row.id === task.id)?.evidence, "Persist VA comment evidence")
  assert.equal(approval.submission, "Persist VA comment evidence")
  assert.equal(latestVaSubmission(withPerspective(state, "client"), state.tasks.find((row) => row.id === task.id)!)?.message, "Persist VA comment evidence")
})

test("Client Overview shows the VA submission comment for a client-assigned task", () => {
  const { state, task } = assignSubmitAndReview("client", "Client overview VA comment")
  const clientState = withPerspective(state, "client")
  const current = clientState.tasks.find((row) => row.id === task.id)!
  const review = visibleTaskReviews(clientState).find((row) => row.task.id === task.id)!
  assert.equal(latestVaSubmission(clientState, current)?.message, "Client overview VA comment evidence")
  assert.equal(overviewReviewRow(clientState, review).meta.includes("Client overview VA comment evidence"), true)
  assert.equal(overviewTaskRow(clientState, current).meta.includes("Client overview VA comment evidence"), true)
})

test("CSM Overview shows the VA submission comment for a CSM-assigned task", () => {
  const { state, task } = assignSubmitAndReview("csm", "CSM overview VA comment", "pr-va-tc")
  const csmState = withPerspective(state, "csm")
  const current = csmState.tasks.find((row) => row.id === task.id)!
  const review = visibleTaskReviews(csmState).find((row) => row.task.id === task.id)!
  assert.equal(latestVaSubmission(csmState, current)?.message, "CSM overview VA comment evidence")
  assert.equal(overviewReviewRow(csmState, review).meta.includes("CSM overview VA comment evidence"), true)
  assert.equal(visibleTaskReviews(withPerspective(state, "client")).some((row) => row.task.id === task.id), false)
})

test("VA Overview still shows reviewer revision feedback", () => {
  const { state, task, approval } = assignSubmitAndReview("client", "VA overview revision")
  const revised = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  const vaState = withPerspective(revised.state, "va")
  const current = vaState.tasks.find((row) => row.id === task.id)!
  assert.equal(overviewTaskRow(vaState, current).meta.includes("Please add the fictional repair note."), true)
  assert.equal(latestRevisionFeedback(vaState, current)?.message, "Please add the fictional repair note.")
})

test("after resubmit, reviewer Overview shows the new VA comment and history keeps the earlier revision", () => {
  const { state, task, approval } = assignSubmitAndReview("client", "Resubmit overview comment")
  const revised = applyAction(withPerspective(state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  const resubmitted = applyAction(withPerspective(revised.state, "va"), { type: "submitTask", taskId: task.id, evidence: "updated evidence" })
  const clientState = withPerspective(resubmitted.state, "client")
  const current = clientState.tasks.find((row) => row.id === task.id)!
  const review = visibleTaskReviews(clientState).find((row) => row.task.id === task.id)!
  const history = taskFeedbackHistory(clientState, current)
  assert.equal(current.status, "Submitted for Review")
  assert.equal(latestVaSubmission(clientState, current)?.message, "updated evidence")
  assert.equal(overviewReviewRow(clientState, review).meta.includes("updated evidence"), true)
  assert.equal(latestRevisionFeedback(clientState, current), null)
  assert.equal(history.some((row) => row.actionType === "revision_requested" && row.message === "Please add the fictional repair note."), true)
  assert.equal(history.some((row) => row.actionType === "task_submitted" && row.message === "updated evidence"), true)
})

test("existing submitted records show the stored VA comment without another submit", () => {
  const seeded = seedOsState()
  const existing: OsState = {
    ...seeded,
    perspective: "client",
    tasks: [
      {
        id: "T-7yw69s",
        clientId: "purchrock",
        dealId: "PR-2026-001",
        title: "Review fictional repair notes",
        description: "Created from the sandbox task form.",
        assignedTo: "pr-va-acq",
        createdBy: "pr-client",
        priority: "High",
        dueAt: "2026-12-24T02:00:00.000Z",
        status: "Submitted for Review",
        waitingOn: "Client",
        evidence: "updated evidence",
        acknowledged: true,
        createdAt: "2026-12-21T14:00:00.000Z",
      },
      ...seeded.tasks,
    ],
    approvals: [
      {
        id: "AP-zkvh9b",
        clientId: "purchrock",
        dealId: "PR-2026-001",
        taskId: "T-7yw69s",
        type: "Task review",
        submittedBy: "pr-va-acq",
        approverId: "pr-client",
        version: 2,
        submission: "updated evidence",
        status: "Pending Review",
        submittedAt: "2026-12-21T14:00:00.000Z",
        decidedAt: null,
        comments: [],
      },
      {
        id: "AP-xrg0wi",
        clientId: "purchrock",
        dealId: "PR-2026-001",
        taskId: "T-7yw69s",
        type: "Task review",
        submittedBy: "pr-va-acq",
        approverId: "pr-client",
        version: 1,
        submission: "Synthetic completed work",
        status: "Revision Requested",
        submittedAt: "2026-12-21T14:00:00.000Z",
        decidedAt: "2026-12-21T14:00:00.000Z",
        comments: ["needs more revision"],
      },
      ...seeded.approvals,
    ],
  }
  const task = existing.tasks.find((row) => row.id === "T-7yw69s")!
  const review = visibleTaskReviews(existing).find((row) => row.task.id === "T-7yw69s")!
  assert.equal(latestVaSubmission(existing, task)?.message, "updated evidence")
  assert.equal(overviewReviewRow(existing, review).meta.includes("updated evidence"), true)
  assert.equal(taskFeedbackHistory(existing, task).some((row) => row.message === "needs more revision"), true)
})

test("VA submission comments survive a persistence round trip", () => {
  const { state, task } = assignSubmitAndReview("client", "Persisted VA comment")
  const restored = JSON.parse(JSON.stringify(state)) as OsState
  const clientState = withPerspective(restored, "client")
  const current = restored.tasks.find((row) => row.id === task.id)!
  assert.equal(latestVaSubmission(clientState, current)?.message, "Persisted VA comment evidence")
  assert.equal(overviewTaskRow(clientState, current).meta.includes("Persisted VA comment evidence"), true)
})

test("Northline cannot see PurchRock VA submission comments", () => {
  const { state, task } = assignSubmitAndReview("client", "Northline VA comment isolation")
  const northlineClient = withPerspective(state, "client", "northline")
  const switched = applyAction(state, { type: "setClient", clientId: "northline" })
  const northline = withPerspective(switched.state, "csm", "northline")
  const purchrockTask = state.tasks.find((row) => row.id === task.id)!
  assert.equal(latestVaSubmission(northlineClient, purchrockTask), null)
  assert.equal(latestVaSubmission(northline, purchrockTask), null)
  assert.equal(visibleTaskReviews(northline).some((row) => row.task.id === task.id), false)
})

test("reading a submission notification does not hide the VA comment", () => {
  const { state, task, approval } = assignSubmitAndReview("client", "Notification VA comment")
  const notice = state.notifications.find((row) => row.userId === "pr-client" && row.dedupeKey === `approval-pending:${approval.id}:pr-client`)
  assert.equal(notice?.body.includes(task.id), true)
  assert.equal(notice?.body.includes("Notification VA comment evidence"), true)
  const read = applyAction(withPerspective(state, "client"), { type: "markRead", notificationId: notice!.id })
  const current = read.state.tasks.find((row) => row.id === task.id)!
  const review = visibleTaskReviews(withPerspective(read.state, "client")).find((row) => row.task.id === task.id)!
  assert.equal(read.state.notifications.find((row) => row.id === notice!.id)?.read, true)
  assert.equal(latestVaSubmission(withPerspective(read.state, "client"), current)?.message, "Notification VA comment evidence")
  assert.equal(overviewReviewRow(withPerspective(read.state, "client"), review).meta.includes("Notification VA comment evidence"), true)
})

test("missing VA submission comments are identified instead of invented", () => {
  const seeded = seedOsState()
  const missing: OsState = {
    ...seeded,
    perspective: "client",
    tasks: seeded.tasks.map((row) => row.id === "T-1001" ? { ...row, status: "Submitted for Review" as const, waitingOn: "Client" as const, evidence: null } : row),
    approvals: seeded.approvals.filter((row) => row.taskId !== "T-1001"),
  }
  const task = missing.tasks.find((row) => row.id === "T-1001")!
  const submission = latestVaSubmission(missing, task)
  assert.equal(submission?.missingLegacyFeedback, true)
  assert.equal(submission?.message, null)
  assert.equal(overviewTaskRow(missing, task).meta.includes("VA submission comment was not recorded."), true)
})

test("Client Overview and Approval Center can see a CSM-routed submission without deciding it", () => {
  const { state, task, approval } = assignSubmitAndReview("csm", "CSM routed client visibility")
  const clientState = withPerspective(state, "client")
  const current = clientState.tasks.find((row) => row.id === task.id)!
  const workspaceReview = workspaceVisiblePendingReviews(clientState).find((row) => row.task.id === task.id)!
  assert.equal(visibleTaskReviews(clientState).some((row) => row.task.id === task.id), false)
  assert.equal(actorCanDecideReview(clientState, workspaceReview), false)
  assert.equal(canViewTaskCollaboration(clientState, current), true)
  assert.equal(clientOutstandingTasks(clientState).some((row) => row.id === task.id), true)
  assert.equal(submittedTasksWaitingOnCsm(clientState).some((row) => row.id === task.id), true)
  assert.equal(overviewTaskRow(clientState, current).meta.includes("CSM routed client visibility evidence"), true)
  assert.equal(latestVaSubmission(clientState, current)?.message, "CSM routed client visibility evidence")
  const denied = applyAction(clientState, { type: "decideApproval", approvalId: approval.id, decision: "Approved", comment: "Client should not approve CSM work." })
  assert.equal(denied.error, "This reviewer is not authorized to decide the selected submission.")
  assert.equal(denied.state.tasks.find((row) => row.id === task.id)?.status, "Submitted for Review")
})

test("CSM and VA still see the CSM-routed submission in their review queues", () => {
  const { state, task } = assignSubmitAndReview("csm", "CSM routed reviewer visibility")
  const csmState = withPerspective(state, "csm")
  const vaState = withPerspective(state, "va")
  const review = visibleTaskReviews(csmState).find((row) => row.task.id === task.id)!
  assert.equal(Boolean(review), true)
  assert.equal(actorCanDecideReview(csmState, review), true)
  assert.equal(visibleTaskReviews(vaState).some((row) => row.task.id === task.id), true)
  assert.equal(overviewReviewRow(csmState, review).meta.includes("CSM routed reviewer visibility evidence"), true)
  assert.equal(latestVaSubmission(vaState, vaState.tasks.find((row) => row.id === task.id)!)?.message, "CSM routed reviewer visibility evidence")
})

test("Northline cannot see a PurchRock CSM-routed submission", () => {
  const { state, task } = assignSubmitAndReview("csm", "Northline CSM submission isolation")
  const switched = applyAction(state, { type: "setClient", clientId: "northline" })
  const northlineClient = withPerspective(switched.state, "client", "northline")
  const purchrockTask = state.tasks.find((row) => row.id === task.id)!
  assert.equal(clientOutstandingTasks(northlineClient).some((row) => row.id === task.id), false)
  assert.equal(submittedTasksWaitingOnCsm(northlineClient).some((row) => row.id === task.id), false)
  assert.equal(workspaceVisiblePendingReviews(northlineClient).some((row) => row.task.id === task.id), false)
  assert.equal(latestVaSubmission(northlineClient, purchrockTask), null)
})

test("live T-dkz03v remains a visible CSM submission on a cloned store", () => {
  const file = path.resolve(".data/reva-os.json")
  if (!fs.existsSync(file)) return
  const live = migrateOsState(JSON.parse(fs.readFileSync(file, "utf8")) as OsState)
  const task = live.tasks.find((row) => row.id === "T-dkz03v")
  if (!task || task.status !== "Submitted for Review") return
  const clientState = withPerspective(live, "client", "purchrock")
  const csmState = withPerspective(live, "csm", "purchrock")
  const vaState = withPerspective(live, "va", "purchrock")
  const northline = withPerspective(live, "csm", "northline")
  assert.equal(task.waitingOn, "CSM")
  assert.equal(task.evidence, "Synthetic completed work")
  assert.equal(live.approvals.some((row) => row.id === "AP-tk363x" && row.taskId === "T-dkz03v" && row.status === "Pending Review" && row.approverId === "pr-csm"), true)
  assert.equal(visibleTaskReviews(clientState).some((row) => row.task.id === "T-dkz03v"), false)
  assert.equal(clientOutstandingTasks(clientState).some((row) => row.id === "T-dkz03v"), true)
  assert.equal(submittedTasksWaitingOnCsm(clientState).some((row) => row.id === "T-dkz03v"), true)
  assert.equal(workspaceVisiblePendingReviews(clientState).some((row) => row.task.id === "T-dkz03v"), true)
  assert.equal(overviewTaskRow(clientState, task).meta.includes("Synthetic completed work"), true)
  assert.equal(visibleTaskReviews(csmState).some((row) => row.task.id === "T-dkz03v"), true)
  assert.equal(visibleTaskReviews(vaState).some((row) => row.task.id === "T-dkz03v"), true)
  assert.equal(latestVaSubmission(csmState, task)?.message, "Synthetic completed work")
  assert.equal(latestVaSubmission(northline, task), null)
  assert.equal(workspaceVisiblePendingReviews(northline).some((row) => row.task.id === "T-dkz03v"), false)
})
