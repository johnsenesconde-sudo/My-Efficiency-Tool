import assert from "node:assert/strict"
import test from "node:test"
import { applyAction, scoped } from "../src/reva-os/engine.ts"
import { activePermissionMatrix, clampPermissionMatrix, hasPermission, validatePermissionMatrix } from "../src/reva-os/permissions.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import { defaultPermissions } from "../src/reva-os/workspace-defaults.ts"
import type { OsState, PermissionMatrix } from "../src/reva-os/types.ts"

function clone(state: OsState): OsState {
  return JSON.parse(JSON.stringify(state)) as OsState
}

function asRole(state: OsState, perspective: OsState["perspective"], clientId = state.selectedClientId) {
  return { ...clone(state), selectedClientId: clientId, perspective }
}

function publishPurchrock(start = asRole(seedOsState(), "csm")) {
  let state = start
  const submitted = applyAction(state, { type: "submitConfigReview", clientId: "purchrock" })
  assert.equal(submitted.error, undefined)
  state = applyAction(submitted.state, { type: "setPerspective", perspective: "client" }).state
  const approved = applyAction(state, { type: "approveConfig", clientId: "purchrock" })
  assert.equal(approved.error, undefined)
  state = applyAction(approved.state, { type: "setPerspective", perspective: "csm" }).state
  const published = applyAction(state, { type: "publishConfig", clientId: "purchrock" })
  assert.equal(published.error, undefined)
  return published.state
}

test("authorized workspace configuration writes stay on the selected workspace", () => {
  const start = asRole(seedOsState(), "csm")
  const purchrock = start.workspaceConfigs.find((row) => row.clientId === "purchrock")!
  const northlineBefore = JSON.stringify(start.workspaceConfigs.find((row) => row.clientId === "northline"))
  const saved = applyAction(start, {
    type: "saveCompanyProfile",
    clientId: "purchrock",
    profile: { ...purchrock.profile, businessModel: "Authorized synthetic wholesale" },
  })
  assert.equal(saved.error, undefined)
  assert.equal(saved.state.workspaceConfigs.find((row) => row.clientId === "purchrock")?.profile.businessModel, "Authorized synthetic wholesale")
  assert.equal(JSON.stringify(saved.state.workspaceConfigs.find((row) => row.clientId === "northline")), northlineBefore)
  assert.equal(scoped(saved.state).workspaceConfig?.profile.businessModel, "Authorized synthetic wholesale")
})

test("crafted cross-workspace configuration writes are rejected", () => {
  const start = asRole(seedOsState(), "csm", "purchrock")
  const northline = start.workspaceConfigs.find((row) => row.clientId === "northline")!
  const before = JSON.stringify(northline)
  const crafted = applyAction(start, {
    type: "saveCompanyProfile",
    clientId: "northline",
    profile: { ...northline.profile, businessModel: "CROSS WRITE" },
  })
  assert.equal(crafted.error, "Cross-client workspace access rejected.")
  assert.equal(JSON.stringify(crafted.state.workspaceConfigs.find((row) => row.clientId === "northline")), before)
  const rules = applyAction(start, {
    type: "saveBusinessRules",
    clientId: "northline",
    rules: { ...northline.businessRules, acceptedMarkets: ["CROSS"] },
  })
  assert.equal(rules.error, "Cross-client workspace access rejected.")
  const craftedTask = applyAction(start, {
    type: "createTask",
    title: "Cross task",
    description: "Should fail",
    dealId: "PR-2026-001",
    assignedTo: "pr-va-acq",
    priority: "High",
    dueAt: "2026-12-23T21:00:00.000Z",
    clientId: "northline",
  } as never)
  assert.equal(craftedTask.error, "Cross-client workspace access rejected.")
})

test("mismatched workspace identifiers cannot change tasks, deals, documents, or approvals", () => {
  const start = asRole(seedOsState(), "csm", "purchrock")
  assert.equal(applyAction(start, { type: "changeStage", dealId: "NL-2026-001", stage: "Qualified" }).error, "Deal is outside the selected client workspace.")
  assert.equal(applyAction(start, { type: "acknowledgeTask", taskId: "T-NL-1" }).error, "Task is outside the selected client workspace.")
  assert.equal(applyAction(start, { type: "uploadDocument", dealId: "NL-2026-001", folder: "03_Photos_&_Marketing", name: "x.txt", content: "no" }).error, "Deal is outside the selected client workspace.")
  const switched = applyAction(start, { type: "setClient", clientId: "northline" }).state
  const northlineCsm = asRole(switched, "csm", "northline")
  assert.equal(applyAction(northlineCsm, { type: "decideApproval", approvalId: "AP-1001", decision: "Approved", comment: "no" }).error, "Approval is outside the selected client workspace.")
})

test("workspace switching keeps PurchRock and Northline records scoped", () => {
  const switched = applyAction(asRole(seedOsState(), "client"), { type: "setClient", clientId: "northline" })
  assert.equal(switched.error, undefined)
  assert.equal(switched.state.selectedClientId, "northline")
  assert.deepEqual(scoped(switched.state).deals.map((row) => row.id), ["NL-2026-001"])
  assert.equal(scoped(switched.state).tasks.some((row) => row.clientId === "purchrock"), false)
  const back = applyAction(switched.state, { type: "setClient", clientId: "purchrock" })
  assert.equal(scoped(back.state).workspaceConfig?.clientId, "purchrock")
})

test("client and CSM can edit configuration; VA cannot", () => {
  const clientSave = applyAction(asRole(seedOsState(), "client"), {
    type: "saveBusinessRules",
    clientId: "purchrock",
    rules: { ...seedOsState().workspaceConfigs.find((row) => row.clientId === "purchrock")!.businessRules, acceptedMarkets: ["Philadelphia"] },
  })
  assert.equal(clientSave.error, undefined)
  const csmSave = applyAction(asRole(seedOsState(), "csm"), {
    type: "saveCompanyProfile",
    clientId: "purchrock",
    profile: { ...seedOsState().workspaceConfigs.find((row) => row.clientId === "purchrock")!.profile, primaryContact: "Maya Chen" },
  })
  assert.equal(csmSave.error, undefined)
  const vaSave = applyAction(asRole(seedOsState(), "va"), {
    type: "saveCompanyProfile",
    clientId: "purchrock",
    profile: { ...seedOsState().workspaceConfigs.find((row) => row.clientId === "purchrock")!.profile, businessModel: "VA WRITE" },
  })
  assert.equal(vaSave.error, "The current sandbox perspective cannot change workspace configuration.")
})

test("turning off CSM configuration blocks later config saves", () => {
  const start = asRole(seedOsState(), "csm")
  const matrix = defaultPermissions()
  matrix.csm.configuration = false
  const saved = applyAction(start, { type: "savePermissions", clientId: "purchrock", permissions: matrix })
  assert.equal(saved.error, undefined)
  const blocked = applyAction(saved.state, {
    type: "saveBusinessRules",
    clientId: "purchrock",
    rules: { ...saved.state.workspaceConfigs.find((row) => row.clientId === "purchrock")!.businessRules, acceptedMarkets: ["MATRIX-OFF"] },
  })
  assert.equal(blocked.error, "The current sandbox perspective cannot change workspace configuration.")
  assert.equal(blocked.state.workspaceConfigs.find((row) => row.clientId === "purchrock")?.businessRules.acceptedMarkets.includes("MATRIX-OFF"), false)
})

test("published permissions ignore unapproved draft grants", () => {
  const published = publishPurchrock()
  const drafted = clone(published)
  const config = drafted.workspaceConfigs.find((row) => row.clientId === "purchrock")!
  config.status = "Draft"
  config.permissions.va.configuration = true
  config.permissions.va.approvals = true
  assert.equal(activePermissionMatrix(drafted, "purchrock")?.va.configuration, false)
  const vaState = asRole(drafted, "va")
  assert.equal(hasPermission(vaState, "configuration"), false)
  const vaWrite = applyAction(vaState, {
    type: "saveCompanyProfile",
    clientId: "purchrock",
    profile: { ...config.profile, businessModel: "DRAFT GRANT" },
  })
  assert.equal(Boolean(vaWrite.error), true)
})

test("VA cannot assign tasks or approve submissions", () => {
  const va = asRole(seedOsState(), "va")
  assert.equal(applyAction(va, {
    type: "createTask",
    title: "VA assigned",
    description: "Should fail",
    dealId: "PR-2026-001",
    assignedTo: "pr-va-acq",
    priority: "High",
    dueAt: "2026-12-23T21:00:00.000Z",
  }).error, "Only the client or CSM perspective can assign a task in this sandbox.")
  assert.equal(applyAction(va, { type: "decideApproval", approvalId: "AP-1001", decision: "Approved", comment: "no" }).error, "Only an authorized Client or CSM reviewer can approve or request revisions.")
})

test("VA can work assigned tasks and upload authorized documents", () => {
  const va = asRole(seedOsState(), "va")
  const acknowledged = applyAction(va, { type: "acknowledgeTask", taskId: "T-1001" })
  assert.equal(acknowledged.error, undefined)
  const started = applyAction(acknowledged.state, { type: "startTask", taskId: "T-1001" })
  assert.equal(started.error, undefined)
  const uploaded = applyAction(asRole(started.state, "va"), {
    type: "uploadDocument",
    dealId: "PR-2026-005",
    folder: "02_Due_Diligence_&_Inspections",
    name: "inspection-report.txt",
    content: "SYNTHETIC inspection report.",
  })
  assert.equal(uploaded.error, undefined)
})

test("approval decisions still require the designated reviewer", () => {
  const client = asRole(seedOsState(), "client")
  const approved = applyAction(client, { type: "decideApproval", approvalId: "AP-1001", decision: "Approved", comment: "Reviewed in sandbox." })
  assert.equal(approved.error, undefined)
  const csm = asRole(seedOsState(), "csm")
  assert.equal(applyAction(csm, { type: "decideApproval", approvalId: "AP-1001", decision: "Approved", comment: "CSM cannot take a client review." }).error, "This reviewer is not authorized to decide the selected submission.")
})

test("missing invalid and escalating permissions are denied", () => {
  assert.equal(validatePermissionMatrix(null).error, "A permissions matrix is required.")
  const missing = defaultPermissions() as PermissionMatrix & { extra?: unknown }
  delete (missing.va as { tasks?: boolean }).tasks
  assert.equal(validatePermissionMatrix(missing).error, "Missing or invalid permissions are denied.")
  const unknown = { ...defaultPermissions(), ghost: defaultPermissions().va }
  assert.equal(validatePermissionMatrix(unknown).error, "Unknown permission roles are denied.")
  const escalate = defaultPermissions()
  escalate.va.configuration = true
  assert.equal(validatePermissionMatrix(escalate).error, "Permission configuration cannot grant authority beyond the role limit.")
  const start = asRole(seedOsState(), "csm")
  const rejected = applyAction(start, { type: "savePermissions", clientId: "purchrock", permissions: escalate })
  assert.equal(rejected.error, "Permission configuration cannot grant authority beyond the role limit.")
})

test("existing over-ceiling draft grants can be saved after clamping", () => {
  const start = asRole(seedOsState(), "csm")
  const stored = defaultPermissions()
  stored.va.configuration = true
  stored.va.reporting = true
  stored.va.approvals = true
  stored.client_user.configuration = true
  stored.client_user.reporting = true
  stored.client_user.sensitive = true
  start.workspaceConfigs.find((row) => row.clientId === "purchrock")!.permissions = stored
  assert.equal(validatePermissionMatrix(stored).error, "Permission configuration cannot grant authority beyond the role limit.")
  const clamped = clampPermissionMatrix(stored)
  assert.equal(clamped.va.configuration, false)
  assert.equal(clamped.client_user.configuration, false)
  assert.equal(clamped.va.tasks, true)
  const saved = applyAction(start, { type: "savePermissions", clientId: "purchrock", permissions: clamped })
  assert.equal(saved.error, undefined)
  assert.equal(saved.state.workspaceConfigs.find((row) => row.clientId === "purchrock")?.permissions.va.configuration, false)
  assert.equal(saved.state.workspaceConfigs.find((row) => row.clientId === "purchrock")?.permissions.va.tasks, true)
})

test("restricted actions attempted through the action handler are rejected", () => {
  const start = asRole(seedOsState(), "csm")
  const matrix = defaultPermissions()
  matrix.csm.tasks = false
  matrix.csm.documents = false
  matrix.csm.approvals = false
  const saved = applyAction(start, { type: "savePermissions", clientId: "purchrock", permissions: matrix })
  assert.equal(saved.error, undefined)
  assert.equal(applyAction(saved.state, {
    type: "createTask",
    title: "Blocked assignment",
    description: "No tasks permission",
    dealId: "PR-2026-001",
    assignedTo: "pr-va-acq",
    priority: "High",
    dueAt: "2026-12-23T21:00:00.000Z",
  }).error, "The current sandbox role does not have tasks permission in the active workspace configuration.")
  assert.equal(applyAction(saved.state, {
    type: "uploadDocument",
    dealId: "PR-2026-005",
    folder: "02_Due_Diligence_&_Inspections",
    name: "inspection-report.txt",
    content: "SYNTHETIC",
  }).error, "The current sandbox role does not have documents permission in the active workspace configuration.")
})

test("existing collaboration assignment review and persistence still work", () => {
  const created = applyAction(asRole(seedOsState(), "client"), {
    type: "createTask",
    title: "Permission regression task",
    description: "Created from the sandbox task form.",
    dealId: "PR-2026-001",
    assignedTo: "pr-va-acq",
    priority: "High",
    dueAt: "2026-12-23T21:00:00.000Z",
  })
  assert.equal(created.error, undefined)
  const task = created.state.tasks[0]
  let state = asRole(created.state, "va")
  state = applyAction(state, { type: "acknowledgeTask", taskId: task.id }).state
  state = applyAction(state, { type: "startTask", taskId: task.id }).state
  const submitted = applyAction(state, { type: "submitTask", taskId: task.id, evidence: "Synthetic completed work" })
  assert.equal(submitted.error, undefined)
  const approval = submitted.state.approvals.find((row) => row.taskId === task.id && row.status === "Pending Review")
  assert.ok(approval)
  const revised = applyAction(asRole(submitted.state, "client"), { type: "decideApproval", approvalId: approval!.id, decision: "Revision Requested", comment: "needs more revision" })
  assert.equal(revised.error, undefined)
  const resubmitted = applyAction(asRole(revised.state, "va"), { type: "submitTask", taskId: task.id, evidence: "updated evidence" })
  assert.equal(resubmitted.error, undefined)
  const nextApproval = resubmitted.state.approvals.find((row) => row.taskId === task.id && row.status === "Pending Review")
  const completed = applyAction(asRole(resubmitted.state, "client"), { type: "decideApproval", approvalId: nextApproval!.id, decision: "Approved", comment: "Reviewed in sandbox." })
  assert.equal(completed.error, undefined)
  assert.equal(completed.state.tasks.find((row) => row.id === task.id)?.status, "Completed")
  const persisted = JSON.parse(JSON.stringify(completed.state)) as OsState
  assert.equal(persisted.tasks.find((row) => row.id === task.id)?.evidence, "updated evidence")
  assert.equal(persisted.approvals.some((row) => row.taskId === task.id && row.comments.includes("needs more revision")), true)
})

test("published configuration keeps deal workflow versions", () => {
  const published = publishPurchrock()
  assert.equal(published.workspaceConfigs.find((row) => row.clientId === "purchrock")?.status, "Published")
  assert.equal(published.deals.find((row) => row.id === "PR-2026-001")?.workflowVersion, 1)
  assert.equal(published.workspaceConfigs.find((row) => row.clientId === "northline")?.status, "Draft")
})
