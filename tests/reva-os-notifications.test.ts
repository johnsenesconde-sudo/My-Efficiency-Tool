import assert from "node:assert/strict"
import test from "node:test"
import { applyAction } from "../src/reva-os/engine.ts"
import {
  applicableNotificationConfig,
  elapsedRuleHours,
  evaluateWorkspaceNotifications,
  interpretEscalationRule,
  isBusinessOpen,
  notificationRuleSupport,
} from "../src/reva-os/notifications.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import type { NotificationRule, OsState } from "../src/reva-os/types.ts"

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

function addPublishedRule(state: OsState, clientId: string, rule: Omit<NotificationRule, "id" | "clientId">) {
  const current = asRole(state, "csm", clientId)
  const saved = applyAction(current, { type: "saveNotificationRule", clientId, rule })
  assert.equal(saved.error, undefined)
  return publishWorkspace(saved.state, clientId)
}

function delivered(state: OsState, predicate: (title: string, clientId: string) => boolean) {
  return state.notifications.filter((row) => row.deliveryStatus !== "deferred" && predicate(row.title, row.clientId))
}

test("publish creates an initial in-app notification during business hours", () => {
  const published = publishWorkspace(seedOsState(), "purchrock")
  const notices = delivered(published, (title, clientId) => title === "Configuration published" && clientId === "purchrock")
  assert.equal(notices.length > 0, true)
  assert.equal(notices.every((row) => row.clientId === "purchrock"), true)
})

test("business-hours-only publish after hours defers delivery", () => {
  const start = seedOsState()
  start.simulatedNow = "2026-12-22T03:00:00.000Z"
  const published = publishWorkspace(start, "purchrock")
  const deliveredNotices = delivered(published, (title, clientId) => title === "Configuration published" && clientId === "purchrock")
  const deferred = published.notifications.filter((row) => row.clientId === "purchrock" && row.title === "Configuration published" && row.deliveryStatus === "deferred")
  assert.equal(deliveredNotices.length, 0)
  assert.equal(deferred.length > 0, true)
})

test("deferred notices deliver when business hours open", () => {
  const start = seedOsState()
  start.simulatedNow = "2026-12-22T03:00:00.000Z"
  let state = publishWorkspace(start, "purchrock")
  state = asRole(state, "csm", "purchrock")
  state.simulatedNow = "2026-12-22T14:00:00.000Z"
  const evaluated = applyAction(state, { type: "evaluateNotifications" })
  assert.equal(evaluated.error, undefined)
  const notices = delivered(evaluated.state, (title, clientId) => title === "Configuration published" && clientId === "purchrock")
  assert.equal(notices.length > 0, true)
})

test("reminder is not created before the configured interval", () => {
  let state = publishWorkspace(seedOsState(), "purchrock")
  const profile = state.workspaceConfigs.find((row) => row.clientId === "purchrock")!.profile
  const saved = applyAction(asRole(state, "csm"), { type: "saveCompanyProfile", clientId: "purchrock", profile: { ...profile, businessModel: "Draft wholesale change" } })
  assert.equal(saved.error, undefined)
  const advanced = applyAction(asRole(saved.state, "csm"), { type: "advanceTime", hours: 2 })
  assert.equal(advanced.error, undefined)
  assert.equal(advanced.state.notifications.some((row) => row.dedupeKey.startsWith("workspace-reminder:purchrock-ntf-1")), false)
})

test("reminder is created after the configured interval while unpublished changes remain", () => {
  let state = publishWorkspace(seedOsState(), "purchrock")
  const profile = state.workspaceConfigs.find((row) => row.clientId === "purchrock")!.profile
  const saved = applyAction(asRole(state, "csm"), { type: "saveCompanyProfile", clientId: "purchrock", profile: { ...profile, businessModel: "Draft wholesale change" } })
  assert.equal(saved.error, undefined)
  const advanced = applyAction(asRole(saved.state, "csm"), { type: "advanceTime", hours: 4 })
  assert.equal(advanced.error, undefined)
  assert.equal(advanced.state.notifications.some((row) => row.kind === "reminder" && row.clientId === "purchrock" && row.eventTrigger === "config.published"), true)
})

test("escalation notifies the CSM after unpublished changes remain", () => {
  let state = publishWorkspace(seedOsState(), "purchrock")
  const profile = state.workspaceConfigs.find((row) => row.clientId === "purchrock")!.profile
  const saved = applyAction(asRole(state, "csm"), { type: "saveCompanyProfile", clientId: "purchrock", profile: { ...profile, businessModel: "Draft wholesale change" } })
  const advanced = applyAction(asRole(saved.state, "csm"), { type: "advanceTime", hours: 4 })
  const escalation = advanced.state.notifications.find((row) => row.kind === "escalation" && row.clientId === "purchrock")
  assert.equal(Boolean(escalation), true)
  assert.equal(escalation?.userId, "pr-csm")
  assert.equal(escalation?.role, "csm")
})

test("duplicate reminders and escalations are not created", () => {
  let state = publishWorkspace(seedOsState(), "purchrock")
  const profile = state.workspaceConfigs.find((row) => row.clientId === "purchrock")!.profile
  const saved = applyAction(asRole(state, "csm"), { type: "saveCompanyProfile", clientId: "purchrock", profile: { ...profile, businessModel: "Draft wholesale change" } })
  const first = applyAction(asRole(saved.state, "csm"), { type: "advanceTime", hours: 4 })
  const second = applyAction(asRole(first.state, "csm"), { type: "evaluateNotifications" })
  const reminders = second.state.notifications.filter((row) => row.kind === "reminder" && row.clientId === "purchrock")
  const escalations = second.state.notifications.filter((row) => row.kind === "escalation" && row.clientId === "purchrock")
  assert.equal(reminders.length, first.state.notifications.filter((row) => row.kind === "reminder" && row.clientId === "purchrock").length)
  assert.equal(escalations.length, 1)
})

test("republishing resolves outstanding workspace reminders", () => {
  let state = publishWorkspace(seedOsState(), "purchrock")
  const profile = state.workspaceConfigs.find((row) => row.clientId === "purchrock")!.profile
  const saved = applyAction(asRole(state, "csm"), { type: "saveCompanyProfile", clientId: "purchrock", profile: { ...profile, businessModel: "Draft wholesale change" } })
  const reminded = applyAction(asRole(saved.state, "csm"), { type: "advanceTime", hours: 4 })
  const republished = publishWorkspace(reminded.state, "purchrock")
  const evaluated = applyAction(asRole(republished, "csm"), { type: "evaluateNotifications" })
  assert.equal(evaluated.state.notifications.filter((row) => (row.kind === "reminder" || row.kind === "escalation") && row.clientId === "purchrock").every((row) => row.resolved), true)
})

test("reading a workspace reminder does not publish or complete the underlying item", () => {
  let state = publishWorkspace(seedOsState(), "purchrock")
  const profile = state.workspaceConfigs.find((row) => row.clientId === "purchrock")!.profile
  const saved = applyAction(asRole(state, "csm"), { type: "saveCompanyProfile", clientId: "purchrock", profile: { ...profile, businessModel: "Draft wholesale change" } })
  const reminded = applyAction(asRole(saved.state, "csm"), { type: "advanceTime", hours: 4 })
  const reminder = reminded.state.notifications.find((row) => row.kind === "reminder" && row.userId === "pr-csm")
  assert.equal(Boolean(reminder), true)
  const read = applyAction(asRole(reminded.state, "csm"), { type: "markRead", notificationId: reminder!.id })
  assert.equal(read.state.notifications.find((row) => row.id === reminder!.id)?.read, true)
  assert.equal(read.state.workspaceConfigs.find((row) => row.clientId === "purchrock")?.status, "Draft")
  assert.equal(read.state.tasks.find((row) => row.id === "T-1001")?.status, "Assigned")
})

test("draft notification rules do not override the published snapshot", () => {
  let state = publishWorkspace(seedOsState(), "purchrock")
  const publishedRule = applicableNotificationConfig(state, "purchrock")?.notificationRules.find((row) => row.eventTrigger === "config.published")
  assert.equal(publishedRule?.reminderIntervalHours, 4)
  const saved = applyAction(asRole(state, "csm"), {
    type: "saveNotificationRule",
    clientId: "purchrock",
    rule: { ...publishedRule!, reminderIntervalHours: 1, eventTrigger: "config.published" },
  })
  assert.equal(saved.error, undefined)
  assert.equal(applicableNotificationConfig(saved.state, "purchrock")?.notificationRules.find((row) => row.eventTrigger === "config.published")?.reminderIntervalHours, 4)
  const profile = saved.state.workspaceConfigs.find((row) => row.clientId === "purchrock")!.profile
  const drafted = applyAction(asRole(saved.state, "csm"), { type: "saveCompanyProfile", clientId: "purchrock", profile: { ...profile, primaryContact: "Maya Chen" } })
  const advanced = applyAction(asRole(drafted.state, "csm"), { type: "advanceTime", hours: 2 })
  assert.equal(advanced.state.notifications.some((row) => row.kind === "reminder" && row.clientId === "purchrock"), false)
})

test("PurchRock and Northline use separate published notification rules", () => {
  let purchrock = publishWorkspace(seedOsState(), "purchrock")
  let northline = publishWorkspace(purchrock, "northline")
  const purchrockProfile = northline.workspaceConfigs.find((row) => row.clientId === "purchrock")!.profile
  const northlineProfile = northline.workspaceConfigs.find((row) => row.clientId === "northline")!.profile
  northline = applyAction(asRole(northline, "csm", "purchrock"), { type: "saveCompanyProfile", clientId: "purchrock", profile: { ...purchrockProfile, businessModel: "PurchRock draft" } }).state
  northline = applyAction(asRole(northline, "csm", "northline"), { type: "saveCompanyProfile", clientId: "northline", profile: { ...northlineProfile, businessModel: "Northline draft" } }).state
  const afterFour = applyAction(asRole(northline, "csm", "purchrock"), { type: "advanceTime", hours: 4 })
  assert.equal(afterFour.state.notifications.some((row) => row.kind === "reminder" && row.clientId === "purchrock"), true)
  assert.equal(afterFour.state.notifications.some((row) => row.kind === "reminder" && row.clientId === "northline"), false)
  const afterNorthlineInterval = applyAction(asRole(afterFour.state, "csm", "northline"), { type: "advanceTime", hours: 4 })
  assert.equal(afterNorthlineInterval.state.notifications.some((row) => row.kind === "reminder" && row.clientId === "northline"), true)
})

test("timezone and weekend rules follow each workspace calendar", () => {
  const purchrock = applicableNotificationConfig(publishWorkspace(seedOsState(), "purchrock"), "purchrock")!
  const northline = applicableNotificationConfig(publishWorkspace(seedOsState(), "northline"), "northline")!
  assert.equal(isBusinessOpen(purchrock, "2026-12-21T14:30:00.000Z"), true)
  assert.equal(isBusinessOpen(northline, "2026-12-21T14:30:00.000Z"), false)
  assert.equal(isBusinessOpen(purchrock, "2026-12-26T15:00:00.000Z"), false)
  assert.equal(isBusinessOpen(northline, "2026-12-25T16:00:00.000Z"), false)
  assert.equal(isBusinessOpen(purchrock, "2026-12-25T15:00:00.000Z"), false)
})

test("daylight saving transitions keep local business hours", () => {
  const purchrock = applicableNotificationConfig(publishWorkspace(seedOsState(), "purchrock"), "purchrock")!
  assert.equal(isBusinessOpen(purchrock, "2026-03-09T12:30:00.000Z"), false)
  assert.equal(isBusinessOpen(purchrock, "2026-03-09T13:00:00.000Z"), true)
  assert.equal(isBusinessOpen(purchrock, "2026-11-02T13:30:00.000Z"), false)
  assert.equal(isBusinessOpen(purchrock, "2026-11-02T14:00:00.000Z"), true)
  const elapsed = elapsedRuleHours(purchrock, "2026-03-06T14:00:00.000Z", "2026-03-09T14:00:00.000Z", true)
  assert.equal(elapsed >= 8, true)
})

test("published operational rules remind outstanding tasks and stop after completion", () => {
  let state = addPublishedRule(seedOsState(), "purchrock", {
    eventTrigger: "task.assigned",
    recipients: ["va"],
    businessHoursOnly: true,
    reminderIntervalHours: 4,
    priority: "High",
    escalationRule: "Notify CSM if review is overdue",
  })
  const created = applyAction(asRole(state, "client"), {
    type: "createTask",
    title: "Synthetic reminder task",
    description: "Outstanding assignment for reminder coverage.",
    dealId: "PR-2026-003",
    assignedTo: "pr-va-acq",
    priority: "High",
    dueAt: "2026-12-23T21:00:00.000Z",
  })
  assert.equal(created.error, undefined)
  const early = applyAction(asRole(created.state, "csm"), { type: "advanceTime", hours: 2 })
  assert.equal(early.state.notifications.some((row) => row.kind === "reminder" && row.eventTrigger === "task.assigned"), false)
  const due = applyAction(asRole(early.state, "csm"), { type: "advanceTime", hours: 2 })
  const reminder = due.state.notifications.find((row) => row.kind === "reminder" && row.eventTrigger === "task.assigned")
  assert.equal(Boolean(reminder), true)
  const task = due.state.tasks.find((row) => row.title === "Synthetic reminder task")!
  let next = applyAction(asRole(due.state, "va"), { type: "submitTask", taskId: task.id, evidence: "Synthetic completed work" })
  const approval = next.state.approvals.find((row) => row.taskId === task.id && row.status === "Pending Review")!
  next = applyAction(asRole(next.state, "client"), { type: "decideApproval", approvalId: approval.id, decision: "Approved", comment: "Approved in sandbox." })
  const evaluated = applyAction(asRole(next.state, "csm"), { type: "evaluateNotifications" })
  assert.equal(evaluated.state.notifications.filter((row) => row.relatedId === task.id && (row.kind === "reminder" || row.kind === "escalation")).every((row) => row.resolved), true)
})

test("unauthorized and cross-workspace notification actions are rejected", () => {
  const published = publishWorkspace(seedOsState(), "purchrock")
  const notice = published.notifications.find((row) => row.clientId === "purchrock" && row.title === "Configuration published")!
  const northlineRead = applyAction(asRole(published, "csm", "northline"), { type: "markRead", notificationId: notice.id })
  assert.match(northlineRead.error ?? "", /outside the selected workspace/)
  const crafted = applyAction(asRole(published, "csm", "purchrock"), {
    type: "saveNotificationRule",
    clientId: "northline",
    rule: {
      eventTrigger: "config.published",
      recipients: ["csm"],
      businessHoursOnly: true,
      reminderIntervalHours: 4,
      priority: "High",
      escalationRule: "Notify CSM if unpublished changes remain after review",
    },
  })
  assert.equal(crafted.error, "Cross-client workspace access rejected.")
})

test("unsupported escalation text is labeled instead of executed", () => {
  const interpretation = interpretEscalationRule("Send a carrier pigeon after lunch")
  assert.equal(interpretation.supported, false)
  assert.match(interpretation.label, /Unsupported escalation rule/)
  const published = publishWorkspace(seedOsState(), "purchrock")
  const rule = applicableNotificationConfig(published, "purchrock")!.notificationRules[0]
  const support = notificationRuleSupport({ ...rule, escalationRule: "Send a carrier pigeon after lunch" }, applicableNotificationConfig(published, "purchrock"))
  assert.match(support.summary, /Unsupported escalation rule/)
})

test("published rules cover outstanding operational events", () => {
  let state = seedOsState()
  for (const trigger of ["task.overdue", "approval.pending", "task.revision", "document.outstanding", "deal.blocked", "task.deadline"] as const) {
    state = addPublishedRule(state, "purchrock", {
      eventTrigger: trigger,
      recipients: trigger === "approval.pending" ? ["client_admin"] : ["csm"],
      businessHoursOnly: false,
      reminderIntervalHours: 2,
      priority: "High",
      escalationRule: "Notify CSM if review is overdue",
    })
  }
  const task = state.tasks.find((row) => row.id === "T-1001")!
  task.status = "Revision Required"
  task.dueAt = "2026-12-20T21:00:00.000Z"
  task.createdAt = "2026-12-20T14:00:00.000Z"
  const document = state.documents.find((row) => row.id === "D-2")!
  document.updatedAt = "2026-12-20T14:00:00.000Z"
  const blockedActivity = state.activities.find((row) => row.dealId === "PR-2026-005")
  if (blockedActivity) blockedActivity.createdAt = "2026-12-20T14:00:00.000Z"
  const evaluated = applyAction(asRole(state, "csm"), { type: "evaluateNotifications" })
  assert.equal(evaluated.error, undefined)
  assert.equal(evaluated.state.notifications.some((row) => row.eventTrigger === "task.overdue" && row.kind === "reminder"), true)
  assert.equal(evaluated.state.notifications.some((row) => row.eventTrigger === "approval.pending" && row.relatedId === "AP-1001"), true)
  assert.equal(evaluated.state.notifications.some((row) => row.eventTrigger === "task.revision" && row.relatedId === "T-1001"), true)
  assert.equal(evaluated.state.notifications.some((row) => row.eventTrigger === "document.outstanding" && row.relatedId === "D-2"), true)
  assert.equal(evaluated.state.notifications.some((row) => row.eventTrigger === "deal.blocked" && row.relatedId === "PR-2026-005"), true)
})

test("legacy approval escalations still use configs.escalationHours", () => {
  const result = applyAction(seedOsState(), { type: "runScenario", scenario: "C" })
  assert.equal(result.scenario?.status, "passed")
})

test("never-published draft rules do not execute operational reminders", () => {
  const start = seedOsState()
  const evaluated = applyAction(asRole(start, "csm"), { type: "evaluateNotifications" })
  evaluateWorkspaceNotifications(evaluated.state, "purchrock")
  assert.equal(evaluated.state.notifications.some((row) => row.kind === "reminder" || row.kind === "escalation"), false)
})
