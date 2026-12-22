import assert from "node:assert/strict"
import test from "node:test"
import { applyAction } from "../src/reva-os/engine.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import { publishedWorkspaceConfig, validateWorkspaceConfig } from "../src/reva-os/workspace-config.ts"
import { workspaceReadiness } from "../src/reva-os/workspace-readiness.ts"
import type { OsState, WorkspaceConfig } from "../src/reva-os/types.ts"

function asCsm(state = seedOsState()) {
  return applyAction(state, { type: "setPerspective", perspective: "csm" }).state
}

function createWorkspace(state: OsState, name = "Readiness Demo", code = "RD") {
  return applyAction(state, {
    type: "createWorkspace",
    name,
    code,
    timezone: "America/Denver",
    markets: ["Denver"],
  })
}

function configOf(state: OsState, clientId: string) {
  return state.workspaceConfigs.find((row) => row.clientId === clientId)!
}

function completeRequiredRecords(state: OsState, clientId: string) {
  let next = state
  next = applyAction(next, {
    type: "saveApprovalRule",
    clientId,
    rule: {
      approvalType: "Document review",
      requestingRoles: ["va"],
      approvingRoles: ["csm"],
      mandatoryDocuments: ["review-packet.txt"],
      reviewDeadlineHours: 8,
      escalationConditions: ["No decision after deadline"],
    },
  }).state
  next = applyAction(next, {
    type: "saveNotificationRule",
    clientId,
    rule: {
      eventTrigger: "config.published",
      recipients: ["csm"],
      businessHoursOnly: true,
      reminderIntervalHours: 4,
      priority: "High",
      escalationRule: "Notify CSM if review is overdue",
    },
  }).state
  next = applyAction(next, {
    type: "saveTemplate",
    clientId,
    template: {
      name: "Synthetic disclosure master",
      type: "Disclosure",
      market: "Denver",
      stageId: configOf(next, clientId).workflow[0]?.id ?? null,
      assignedRole: "transaction_coordinator",
      requiredApprover: "authorized_approver",
      effectiveDate: "2026-12-22",
      status: "Draft",
      kind: "master",
      content: "SYNTHETIC MASTER TEMPLATE",
    },
  }).state
  return next
}

test("newly created incomplete workspaces display every missing required item", () => {
  const created = createWorkspace(asCsm())
  assert.equal(created.error, undefined)
  const config = configOf(created.state, "rd")
  const readiness = workspaceReadiness(config)
  const errors = validateWorkspaceConfig(config)
  assert.equal(config.approvalMatrix.length, 0)
  assert.equal(config.notificationRules.length, 0)
  assert.equal(config.templates.length, 0)
  assert.equal(readiness.readyToSubmit, false)
  assert.equal(errors.includes("At least one approval rule is required."), true)
  assert.equal(errors.includes("At least one notification rule is required."), true)
  assert.equal(errors.includes("At least one master document template is required."), true)
  assert.equal(readiness.errors.includes("At least one approval rule is required."), true)
  assert.equal(readiness.errors.includes("At least one notification rule is required."), true)
  assert.equal(readiness.errors.includes("At least one master document template is required."), true)
  assert.equal(readiness.missing.some((row) => row.id === "approval-rule"), true)
  assert.equal(readiness.missing.some((row) => row.id === "notification-rule"), true)
  assert.equal(readiness.missing.some((row) => row.id === "master-template"), true)
  const submitted = applyAction(created.state, { type: "submitConfigReview", clientId: "rd" })
  assert.equal(Boolean(submitted.error), true)
  assert.match(submitted.error ?? "", /At least one approval rule is required/)
  assert.match(submitted.error ?? "", /At least one notification rule is required/)
  assert.match(submitted.error ?? "", /At least one master document template is required/)
  assert.equal(configOf(submitted.state, "rd").status, "Draft")
})

test("adding a valid approval rule updates readiness", () => {
  const created = createWorkspace(asCsm())
  const before = workspaceReadiness(configOf(created.state, "rd"))
  const saved = applyAction(created.state, {
    type: "saveApprovalRule",
    clientId: "rd",
    rule: {
      approvalType: "Document review",
      requestingRoles: ["va"],
      approvingRoles: ["csm"],
      mandatoryDocuments: ["review-packet.txt"],
      reviewDeadlineHours: 8,
      escalationConditions: ["No decision after deadline"],
    },
  })
  const after = workspaceReadiness(configOf(saved.state, "rd"))
  assert.equal(saved.error, undefined)
  assert.equal(before.missing.some((row) => row.id === "approval-rule"), true)
  assert.equal(after.completed.some((row) => row.id === "approval-rule"), true)
  assert.equal(after.errors.includes("At least one approval rule is required."), false)
  assert.equal(after.requiredComplete, before.requiredComplete + 1)
  assert.equal(after.errors.includes("At least one notification rule is required."), true)
  assert.equal(after.errors.includes("At least one master document template is required."), true)
})

test("adding a valid notification rule updates readiness", () => {
  const created = createWorkspace(asCsm())
  const withApproval = applyAction(created.state, {
    type: "saveApprovalRule",
    clientId: "rd",
    rule: {
      approvalType: "Document review",
      requestingRoles: ["va"],
      approvingRoles: ["csm"],
      mandatoryDocuments: ["review-packet.txt"],
      reviewDeadlineHours: 8,
      escalationConditions: ["No decision after deadline"],
    },
  }).state
  const before = workspaceReadiness(configOf(withApproval, "rd"))
  const saved = applyAction(withApproval, {
    type: "saveNotificationRule",
    clientId: "rd",
    rule: {
      eventTrigger: "config.published",
      recipients: ["csm"],
      businessHoursOnly: true,
      reminderIntervalHours: 4,
      priority: "High",
      escalationRule: "Notify CSM if review is overdue",
    },
  })
  const after = workspaceReadiness(configOf(saved.state, "rd"))
  assert.equal(saved.error, undefined)
  assert.equal(before.missing.some((row) => row.id === "notification-rule"), true)
  assert.equal(after.completed.some((row) => row.id === "notification-rule"), true)
  assert.equal(after.errors.includes("At least one notification rule is required."), false)
  assert.equal(after.requiredComplete, before.requiredComplete + 1)
  assert.equal(after.errors.includes("At least one master document template is required."), true)
})

test("adding a valid master template updates readiness", () => {
  let state = createWorkspace(asCsm()).state
  state = applyAction(state, {
    type: "saveApprovalRule",
    clientId: "rd",
    rule: {
      approvalType: "Document review",
      requestingRoles: ["va"],
      approvingRoles: ["csm"],
      mandatoryDocuments: ["review-packet.txt"],
      reviewDeadlineHours: 8,
      escalationConditions: ["No decision after deadline"],
    },
  }).state
  state = applyAction(state, {
    type: "saveNotificationRule",
    clientId: "rd",
    rule: {
      eventTrigger: "config.published",
      recipients: ["csm"],
      businessHoursOnly: true,
      reminderIntervalHours: 4,
      priority: "High",
      escalationRule: "Notify CSM if review is overdue",
    },
  }).state
  const before = workspaceReadiness(configOf(state, "rd"))
  const saved = applyAction(state, {
    type: "saveTemplate",
    clientId: "rd",
    template: {
      name: "Synthetic disclosure master",
      type: "Disclosure",
      market: "Denver",
      stageId: configOf(state, "rd").workflow[0]?.id ?? null,
      assignedRole: "transaction_coordinator",
      requiredApprover: "authorized_approver",
      effectiveDate: "2026-12-22",
      status: "Draft",
      kind: "master",
      content: "SYNTHETIC MASTER TEMPLATE",
    },
  })
  const after = workspaceReadiness(configOf(saved.state, "rd"))
  assert.equal(saved.error, undefined)
  assert.equal(before.missing.some((row) => row.id === "master-template"), true)
  assert.equal(after.completed.some((row) => row.id === "master-template"), true)
  assert.equal(after.readyToSubmit, true)
  assert.equal(after.percent, 100)
})

test("invalid records do not count as completed requirements", () => {
  const created = createWorkspace(asCsm())
  const config = configOf(created.state, "rd")
  const invalid: WorkspaceConfig = {
    ...config,
    approvalMatrix: [{
      id: "APR-invalid",
      clientId: "rd",
      approvalType: "   ",
      requestingRoles: [],
      approvingRoles: [],
      mandatoryDocuments: [],
      reviewDeadlineHours: 0,
      escalationConditions: [],
    }],
    notificationRules: [{
      id: "NTF-invalid",
      clientId: "rd",
      eventTrigger: "",
      recipients: [],
      businessHoursOnly: true,
      reminderIntervalHours: 0,
      priority: "High",
      escalationRule: "",
    }],
    templates: [{
      id: "TMP-invalid",
      clientId: "rd",
      name: "  ",
      type: "Disclosure",
      market: "Denver",
      stageId: null,
      version: 1,
      assignedRole: "transaction_coordinator",
      requiredApprover: "authorized_approver",
      effectiveDate: "2026-12-22",
      status: "Draft",
      kind: "master",
      locked: true,
      content: "INVALID",
    }],
  }
  const readiness = workspaceReadiness(invalid)
  const errors = validateWorkspaceConfig(invalid)
  assert.equal(readiness.items.find((row) => row.id === "approval-rule")?.status, "invalid")
  assert.equal(readiness.items.find((row) => row.id === "notification-rule")?.status, "invalid")
  assert.equal(readiness.items.find((row) => row.id === "master-template")?.status, "invalid")
  assert.equal(errors.includes("At least one valid approval rule is required."), true)
  assert.equal(errors.includes("At least one valid notification rule is required."), true)
  assert.equal(errors.includes("At least one named master document template is required."), true)
  assert.equal(readiness.readyToSubmit, false)
})

test("complete configurations can be submitted for review", () => {
  const created = createWorkspace(asCsm())
  const complete = completeRequiredRecords(created.state, "rd")
  assert.equal(workspaceReadiness(configOf(complete, "rd")).readyToSubmit, true)
  const submitted = applyAction(complete, { type: "submitConfigReview", clientId: "rd" })
  assert.equal(submitted.error, undefined)
  assert.equal(configOf(submitted.state, "rd").status, "Under Review")
})

test("unauthorized users cannot bypass validation", () => {
  const created = createWorkspace(asCsm())
  const va = applyAction(created.state, { type: "setPerspective", perspective: "va" }).state
  const vaSubmit = applyAction(va, { type: "submitConfigReview", clientId: "rd" })
  assert.equal(vaSubmit.error, "The current sandbox perspective cannot change workspace configuration.")
  const vaStarter = applyAction(va, { type: "applyStarterConfiguration", clientId: "rd" })
  assert.equal(vaStarter.error, "The current sandbox perspective cannot change workspace configuration.")
  const crafted = applyAction(created.state, { type: "submitConfigReview", clientId: "purchrock" })
  assert.equal(crafted.error, "Cross-client workspace access rejected.")
  const incomplete = applyAction(created.state, { type: "submitConfigReview", clientId: "rd" })
  assert.equal(Boolean(incomplete.error), true)
  assert.equal(configOf(incomplete.state, "rd").status, "Draft")
})

test("draft changes do not override published configurations", () => {
  const created = createWorkspace(asCsm(), "Publish Demo", "PD")
  let state = completeRequiredRecords(created.state, "pd")
  state = applyAction(state, { type: "submitConfigReview", clientId: "pd" }).state
  state = applyAction(state, { type: "setPerspective", perspective: "client" }).state
  state = applyAction(state, { type: "approveConfig", clientId: "pd" }).state
  state = applyAction(state, { type: "setPerspective", perspective: "csm" }).state
  const published = applyAction(state, { type: "publishConfig", clientId: "pd" })
  assert.equal(published.error, undefined)
  const publishedSnapshot = publishedWorkspaceConfig(published.state, "pd")
  const edited = applyAction(published.state, {
    type: "saveCompanyProfile",
    clientId: "pd",
    profile: { ...configOf(published.state, "pd").profile, companyName: "Publish Demo Draft" },
  })
  assert.equal(edited.error, undefined)
  assert.equal(configOf(edited.state, "pd").status, "Draft")
  assert.equal(publishedWorkspaceConfig(edited.state, "pd")?.profile.companyName, publishedSnapshot?.profile.companyName)
  assert.equal(publishedWorkspaceConfig(edited.state, "pd")?.status, "Published")
  assert.equal(configOf(edited.state, "pd").profile.companyName, "Publish Demo Draft")
})

test("existing PurchRock and Northline workflows remain unaffected", () => {
  const start = asCsm()
  const purchrock = JSON.stringify(configOf(start, "purchrock"))
  const northline = JSON.stringify(configOf(start, "northline"))
  const created = createWorkspace(start)
  const starter = applyAction(created.state, { type: "applyStarterConfiguration", clientId: "rd" })
  assert.equal(starter.error, undefined)
  assert.equal(JSON.stringify(configOf(starter.state, "purchrock")), purchrock)
  assert.equal(JSON.stringify(configOf(starter.state, "northline")), northline)
  assert.equal(validateWorkspaceConfig(configOf(start, "purchrock")).length, 0)
  assert.equal(validateWorkspaceConfig(configOf(start, "northline")).length, 0)
  assert.equal(workspaceReadiness(configOf(start, "purchrock")).readyToSubmit, true)
  assert.equal(workspaceReadiness(configOf(start, "northline")).readyToSubmit, true)
})

test("starter configuration fills only empty records and does not publish", () => {
  const created = createWorkspace(asCsm())
  const withApproval = applyAction(created.state, {
    type: "saveApprovalRule",
    clientId: "rd",
    rule: {
      approvalType: "Document review",
      requestingRoles: ["va"],
      approvingRoles: ["csm"],
      mandatoryDocuments: ["review-packet.txt"],
      reviewDeadlineHours: 8,
      escalationConditions: ["No decision after deadline"],
    },
  }).state
  const starter = applyAction(withApproval, { type: "applyStarterConfiguration", clientId: "rd" })
  const config = configOf(starter.state, "rd")
  assert.equal(starter.error, undefined)
  assert.equal(config.status, "Draft")
  assert.equal(config.publishedVersion, null)
  assert.equal(config.approvalMatrix.some((row) => row.approvalType === "Document review"), true)
  assert.equal(config.approvalMatrix.filter((row) => row.approvalType === "Document review").length, 1)
  assert.equal(config.notificationRules.length > 0, true)
  assert.equal(config.templates.some((row) => row.kind === "master"), true)
  assert.equal(config.changeHistory[0]?.text.includes("require client review"), true)
  assert.equal(config.templates.some((row) => row.name.includes("PurchRock")), false)
  assert.equal(workspaceReadiness(config).readyToSubmit, true)
})
