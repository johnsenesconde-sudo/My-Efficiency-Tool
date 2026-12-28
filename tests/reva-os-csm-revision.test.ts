import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"
import { prepareAccountOsState, resolveAccess } from "../src/accounts/authorize.ts"
import { seedAccountDirectory } from "../src/accounts/seed.ts"
import { latestRevisionFeedback } from "../src/reva-os/collaboration.ts"
import { actorCanDecideReview, applyAction, pendingTaskReviews, reviewDeniedReason, visibleTaskReviews } from "../src/reva-os/engine.ts"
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

function accountState(accountId: string, authUserId: string, state: OsState, directory: ReturnType<typeof seedAccountDirectory>) {
  return prepareAccountOsState(state, resolveAccess(authUserId, directory), directory)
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

function directoryFixture() {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  bind(directory, "sim-csm", "auth-csm")
  bind(directory, "sim-client-pr", "auth-client")
  bind(directory, "sim-va-pr", "auth-va")
  bind(directory, "sim-client-nl", "auth-nl")
  return directory
}

test("authorized CSM can request a revision with a comment on a CSM-assigned task", () => {
  const directory = directoryFixture()
  const created = applyAction(accountState("sim-csm", "auth-csm", seedOsState(), directory), createPayload("CSM revision task"))
  const task = created.state.tasks.find((row) => row.title === "CSM revision task")!
  const submitted = applyAction(accountState("sim-va-pr", "auth-va", created.state, directory), { type: "submitTask", taskId: task.id, evidence: "CSM packet v1" })
  const csmView = accountState("sim-csm", "auth-csm", submitted.state, directory)
  const review = pendingTaskReviews(csmView).find((row) => row.task.id === task.id)!
  assert.equal(created.error, undefined)
  assert.equal(submitted.error, undefined)
  assert.equal(review.reviewerId, "pr-csm")
  assert.equal(actorCanDecideReview(csmView, review), true)
  const revised = applyAction(csmView, { type: "decideApproval", approvalId: review.approvalId, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  const current = revised.state.tasks.find((row) => row.id === task.id)!
  assert.equal(revised.error, undefined)
  assert.equal(current.status, "Revision Required")
  assert.equal(revised.state.approvals.find((row) => row.taskId === task.id && row.status === "Revision Requested")?.comments.includes("Please add the fictional repair note."), true)
  assert.equal(revised.state.activities.some((row) => row.taskId === task.id && row.actorId === "pr-csm" && row.text.includes("Please add the fictional repair note.")), true)
})

test("authorized Client can request a revision with a comment", () => {
  const directory = directoryFixture()
  const created = applyAction(accountState("sim-client-pr", "auth-client", seedOsState(), directory), createPayload("Client revision task"))
  const task = created.state.tasks.find((row) => row.title === "Client revision task")!
  const submitted = applyAction(accountState("sim-va-pr", "auth-va", created.state, directory), { type: "submitTask", taskId: task.id, evidence: "Client packet v1" })
  const clientView = accountState("sim-client-pr", "auth-client", submitted.state, directory)
  const review = pendingTaskReviews(clientView).find((row) => row.task.id === task.id)!
  const revised = applyAction(clientView, { type: "decideApproval", approvalId: review.approvalId, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  assert.equal(revised.error, undefined)
  assert.equal(revised.state.tasks.find((row) => row.id === task.id)?.status, "Revision Required")
})

test("empty or short revision comments are rejected", () => {
  const directory = directoryFixture()
  const created = applyAction(accountState("sim-csm", "auth-csm", seedOsState(), directory), createPayload("Short comment task"))
  const task = created.state.tasks.find((row) => row.title === "Short comment task")!
  const submitted = applyAction(accountState("sim-va-pr", "auth-va", created.state, directory), { type: "submitTask", taskId: task.id, evidence: "Packet" })
  const review = pendingTaskReviews(submitted.state).find((row) => row.task.id === task.id)!
  const empty = applyAction(accountState("sim-csm", "auth-csm", submitted.state, directory), { type: "decideApproval", approvalId: review.approvalId, decision: "Revision Requested", comment: "   " })
  const short = applyAction(accountState("sim-csm", "auth-csm", submitted.state, directory), { type: "decideApproval", approvalId: review.approvalId, decision: "Revision Requested", comment: "short" })
  assert.equal(empty.error, "Revision feedback is required.")
  assert.equal(short.error, "Revision feedback is required.")
  assert.equal(submitted.state.tasks.find((row) => row.id === task.id)?.status, "Submitted for Review")
})

test("CSM cannot revise a Client-designated submission and receives a clear denial", () => {
  const directory = directoryFixture()
  const created = applyAction(accountState("sim-client-pr", "auth-client", seedOsState(), directory), createPayload("Client designated task"))
  const task = created.state.tasks.find((row) => row.title === "Client designated task")!
  const submitted = applyAction(accountState("sim-va-pr", "auth-va", created.state, directory), { type: "submitTask", taskId: task.id, evidence: "Packet" })
  const csmView = accountState("sim-csm", "auth-csm", submitted.state, directory)
  const review = pendingTaskReviews(csmView).find((row) => row.task.id === task.id)!
  const denied = applyAction(csmView, { type: "decideApproval", approvalId: review.approvalId, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  assert.equal(review.reviewerId, "pr-client")
  assert.equal(actorCanDecideReview(csmView, review), false)
  assert.match(reviewDeniedReason(csmView, review) ?? "", /Maya Chen/)
  assert.equal(denied.error, "This reviewer is not authorized to decide the selected submission.")
  assert.equal(visibleTaskReviews(csmView).some((row) => row.task.id === task.id), false)
})

test("VA and cross-workspace revision attempts are denied", () => {
  const directory = directoryFixture()
  const created = applyAction(accountState("sim-csm", "auth-csm", seedOsState(), directory), createPayload("Unauthorized revision task"))
  const task = created.state.tasks.find((row) => row.title === "Unauthorized revision task")!
  const submitted = applyAction(accountState("sim-va-pr", "auth-va", created.state, directory), { type: "submitTask", taskId: task.id, evidence: "Packet" })
  const review = pendingTaskReviews(submitted.state).find((row) => row.task.id === task.id)!
  const vaDenied = applyAction(accountState("sim-va-pr", "auth-va", submitted.state, directory), { type: "decideApproval", approvalId: review.approvalId, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  const northline = accountState("sim-client-nl", "auth-nl", { ...submitted.state, selectedClientId: "northline" }, directory)
  const cross = applyAction(northline, { type: "decideApproval", approvalId: review.approvalId, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  assert.match(vaDenied.error ?? "", /Client or CSM|authorized/)
  assert.match(cross.error ?? "", /outside|not authorized|workspace/)
})

test("CSM revision notifies the assigned VA and survives reload, resubmit, and approval", () => {
  const directory = directoryFixture()
  const created = applyAction(accountState("sim-csm", "auth-csm", seedOsState(), directory), createPayload("CSM lifecycle task"))
  const task = created.state.tasks.find((row) => row.title === "CSM lifecycle task")!
  const submitted = applyAction(accountState("sim-va-pr", "auth-va", created.state, directory), { type: "submitTask", taskId: task.id, evidence: "Packet v1" })
  const review = pendingTaskReviews(submitted.state).find((row) => row.task.id === task.id)!
  const revised = applyAction(accountState("sim-csm", "auth-csm", submitted.state, directory), { type: "decideApproval", approvalId: review.approvalId, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  const restored = JSON.parse(JSON.stringify(revised.state)) as OsState
  const vaView = accountState("sim-va-pr", "auth-va", restored, directory)
  const current = vaView.tasks.find((row) => row.id === task.id)!
  assert.equal(visibleNotifications(vaView).some((row) => row.userId === "pr-va-acq" && row.title === "Revision required" && row.body.includes("Please add the fictional repair note.")), true)
  assert.equal(latestRevisionFeedback(vaView, current)?.message, "Please add the fictional repair note.")
  assert.equal(latestRevisionFeedback(vaView, current)?.actorId, "pr-csm")
  const resubmitted = applyAction(vaView, { type: "submitTask", taskId: task.id, evidence: "Packet v2" })
  const next = pendingTaskReviews(resubmitted.state).find((row) => row.task.id === task.id)!
  const approved = applyAction(accountState("sim-csm", "auth-csm", resubmitted.state, directory), { type: "decideApproval", approvalId: next.approvalId, decision: "Approved", comment: "Looks complete." })
  assert.equal(resubmitted.error, undefined)
  assert.equal(approved.error, undefined)
  assert.equal(approved.state.tasks.find((row) => row.id === task.id)?.status, "Completed")
  assert.equal(approved.state.approvals.some((row) => row.taskId === task.id && row.comments.includes("Please add the fictional repair note.")), true)
})

test("authorized Super Admin can request a revision on a CSM-designated submission", () => {
  const directory = directoryFixture()
  bind(directory, "sim-super-admin", "auth-super")
  const created = applyAction(accountState("sim-csm", "auth-csm", seedOsState(), directory), createPayload("Super Admin revision task"))
  const task = created.state.tasks.find((row) => row.title === "Super Admin revision task")!
  const submitted = applyAction(accountState("sim-va-pr", "auth-va", created.state, directory), { type: "submitTask", taskId: task.id, evidence: "Packet" })
  const adminView = accountState("sim-super-admin", "auth-super", submitted.state, directory)
  const review = pendingTaskReviews(adminView).find((row) => row.task.id === task.id)!
  const revised = applyAction(adminView, { type: "decideApproval", approvalId: review.approvalId, decision: "Revision Requested", comment: "Please add the fictional repair note." })
  assert.equal(adminView.actingPersonId, "pr-csm")
  assert.equal(actorCanDecideReview(adminView, review), true)
  assert.equal(revised.error, undefined)
  assert.equal(revised.state.tasks.find((row) => row.id === task.id)?.status, "Revision Required")
})

test("revision UI exposes a labeled comment field and Request Revision button", () => {
  const source = fs.readFileSync(new URL("../src/reva-os/review-form.tsx", import.meta.url), "utf8")
  const overview = fs.readFileSync(new URL("../src/reva-os/os-overview.tsx", import.meta.url), "utf8")
  assert.match(source, /Revision comment/)
  assert.match(source, /Request Revision/)
  assert.match(source, /reviewDeniedReason/)
  assert.match(source, /Revision requested/)
  assert.match(overview, /workspaceVisiblePendingReviews/)
})
