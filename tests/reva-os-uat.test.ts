import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"
import { applyAction, scoped } from "../src/reva-os/engine.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import { applicableWorkflowForDeal } from "../src/reva-os/workflow.ts"
import { lifecycleActionReasons, workspaceReadiness } from "../src/reva-os/workspace-readiness.ts"
import type { OsState } from "../src/reva-os/types.ts"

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

function sopPayload(overrides: Record<string, unknown> = {}) {
  return {
    title: "Uploaded intake SOP",
    category: "Operations",
    department: "Acquisitions",
    description: "Synthetic uploaded SOP",
    effectiveDate: "2026-12-22",
    owner: "Sandbox owner",
    approvalStatus: "Draft" as const,
    relatedStageIds: [] as string[],
    fileName: "cedar-intake-sop.txt",
    mimeType: "text/plain",
    fileSize: 28,
    content: "UNTRUSTED UPLOADED SOP TEXT",
    ...overrides,
  }
}

test("SOP text file upload stores the original filename as untrusted content", () => {
  const saved = applyAction(asRole(seedOsState(), "csm"), {
    type: "saveSop",
    clientId: "purchrock",
    sop: sopPayload(),
  })
  assert.equal(saved.error, undefined)
  const sop = saved.state.workspaceConfigs.find((row) => row.clientId === "purchrock")!.sops[0]
  assert.equal(sop.fileName, "cedar-intake-sop.txt")
  assert.equal(sop.content, "UNTRUSTED UPLOADED SOP TEXT")
  assert.equal(sop.mimeType, "text/plain")
  assert.equal(saved.state.workspaceConfigs.find((row) => row.clientId === "northline")!.sops.some((row) => row.fileName === "cedar-intake-sop.txt"), false)
})

test("SOP upload rejects empty, oversized, binary, and non-text files", () => {
  const start = asRole(seedOsState(), "csm")
  assert.equal(applyAction(start, { type: "saveSop", clientId: "purchrock", sop: sopPayload({ content: "   " }) }).error, "SOP content is required.")
  assert.match(applyAction(start, { type: "saveSop", clientId: "purchrock", sop: sopPayload({ content: "x".repeat(20001), fileSize: 20001 }) }).error ?? "", /20,000/)
  assert.match(applyAction(start, { type: "saveSop", clientId: "purchrock", sop: sopPayload({ mimeType: "application/pdf", fileName: "policy.pdf" }) }).error ?? "", /plain text or Markdown/)
  assert.match(applyAction(start, { type: "saveSop", clientId: "purchrock", sop: sopPayload({ fileName: "payload.exe" }) }).error ?? "", /\.txt or \.md/)
})

test("Client Workspaces SOP UI exposes a text file picker", () => {
  const source = fs.readFileSync("src/reva-os/workspaces.tsx", "utf8")
  assert.equal(source.includes('type="file"'), true)
  assert.equal(source.includes("File upload is not implemented"), false)
  assert.equal(source.includes('accept=".txt,.md,.markdown,text/plain,text/markdown"'), true)
})

test("submit from Published is rejected until a new draft version exists", () => {
  const published = publishWorkspace(seedOsState(), "purchrock")
  const before = published.workspaceConfigs.find((row) => row.clientId === "purchrock")!
  assert.equal(before.status, "Published")
  assert.equal(before.version, 1)
  const resubmit = applyAction(asRole(published, "csm"), { type: "submitConfigReview", clientId: "purchrock" })
  assert.match(resubmit.error ?? "", /Only a Draft configuration can be submitted/)
  assert.equal(resubmit.state.workspaceConfigs.find((row) => row.clientId === "purchrock")?.status, "Published")
  assert.equal(resubmit.state.workspaceConfigs.find((row) => row.clientId === "purchrock")?.version, 1)
  const reasons = lifecycleActionReasons({
    readiness: workspaceReadiness(before),
    canConfigure: true,
    canApprove: true,
    perspective: "csm",
  })
  assert.match(reasons.submit ?? "", /Draft configuration/)
})

test("saving a published configuration creates a new draft version that can be resubmitted", () => {
  const published = publishWorkspace(seedOsState(), "purchrock")
  const profile = published.workspaceConfigs.find((row) => row.clientId === "purchrock")!.profile
  const drafted = applyAction(asRole(published, "csm"), {
    type: "saveCompanyProfile",
    clientId: "purchrock",
    profile: { ...profile, businessModel: "Updated synthetic wholesale model" },
  })
  assert.equal(drafted.error, undefined)
  const draft = drafted.state.workspaceConfigs.find((row) => row.clientId === "purchrock")!
  assert.equal(draft.status, "Draft")
  assert.equal(draft.version, 2)
  assert.equal(draft.publishedVersion, 1)
  const submitted = applyAction(asRole(drafted.state, "csm"), { type: "submitConfigReview", clientId: "purchrock" })
  assert.equal(submitted.error, undefined)
  assert.equal(submitted.state.workspaceConfigs.find((row) => row.clientId === "purchrock")?.status, "Under Review")
  assert.equal(submitted.state.workspaceConfigs.find((row) => row.clientId === "purchrock")?.version, 2)
  assert.equal(submitted.state.deals.find((row) => row.id === "PR-2026-001")?.workflowVersion, 1)
})

test("CSM can migrate a deal to a later published workflow version from the engine", () => {
  const first = publishWorkspace(seedOsState(), "purchrock")
  const profile = first.workspaceConfigs.find((row) => row.clientId === "purchrock")!.profile
  let state = applyAction(asRole(first, "csm"), {
    type: "saveCompanyProfile",
    clientId: "purchrock",
    profile: { ...profile, primaryContact: "Maya Chen" },
  }).state
  state = publishWorkspace(state, "purchrock")
  assert.equal(state.workspaceConfigs.find((row) => row.clientId === "purchrock")?.publishedVersion, 2)
  assert.equal(state.deals.find((row) => row.id === "PR-2026-001")?.workflowVersion, 1)
  const migrated = applyAction(asRole(state, "csm"), { type: "migrateDealWorkflow", dealId: "PR-2026-001", version: 2 })
  assert.equal(migrated.error, undefined)
  assert.equal(migrated.state.deals.find((row) => row.id === "PR-2026-001")?.workflowVersion, 2)
  assert.equal(migrated.state.activities.some((row) => row.dealId === "PR-2026-001" && /migrated PR-2026-001 to published workflow version 2/.test(row.text)), true)
  const again = applyAction(asRole(migrated.state, "csm"), { type: "migrateDealWorkflow", dealId: "PR-2026-001", version: 2 })
  assert.match(again.error ?? "", /already on that published workflow version/)
})

test("VA cannot migrate a deal and Northline cannot migrate a PurchRock deal", () => {
  const published = publishWorkspace(seedOsState(), "purchrock")
  const va = applyAction(asRole(published, "va"), { type: "migrateDealWorkflow", dealId: "PR-2026-001", version: 1 })
  assert.equal(va.error, "Only the CSM perspective can migrate a deal workflow version.")
  const northline = applyAction(asRole(published, "csm", "northline"), { type: "migrateDealWorkflow", dealId: "PR-2026-001", version: 1 })
  assert.equal(northline.error, "Deal is outside the selected client workspace.")
})

test("deal drawer exposes a CSM migrate control", () => {
  const source = fs.readFileSync("src/reva-os/reva-os.tsx", "utf8")
  assert.equal(source.includes("migrateDealWorkflow"), true)
  assert.equal(source.includes("Migrate deal workflow"), true)
})

test("new workspace onboarding lists every missing requirement and starter kit does not publish", () => {
  const created = applyAction(asRole(seedOsState(), "csm"), {
    type: "createWorkspace",
    name: "UAT Cedar",
    code: "UC",
    timezone: "America/Denver",
    markets: ["Denver"],
  })
  assert.equal(created.error, undefined)
  const readiness = workspaceReadiness(created.state.workspaceConfigs.find((row) => row.clientId === "uc")!)
  assert.deepEqual(readiness.missing.filter((row) => row.required).map((row) => row.id), ["approval-rule", "notification-rule", "master-template"])
  const incomplete = applyAction(created.state, { type: "submitConfigReview", clientId: "uc" })
  assert.match(incomplete.error ?? "", /approval rule/)
  assert.match(incomplete.error ?? "", /notification rule/)
  assert.match(incomplete.error ?? "", /master document template/)
  const starter = applyAction(created.state, { type: "applyStarterConfiguration", clientId: "uc" })
  assert.equal(starter.error, undefined)
  const config = starter.state.workspaceConfigs.find((row) => row.clientId === "uc")!
  assert.equal(config.status, "Draft")
  assert.equal(config.publishedVersion, null)
  const again = applyAction(starter.state, { type: "applyStarterConfiguration", clientId: "uc" })
  assert.match(again.error ?? "", /already present/)
})

test("isolated workspace fixture preserves PurchRock operations, Northline isolation, and Cedar published submit rejection", () => {
  const created = applyAction(asRole(seedOsState(), "csm"), {
    type: "createWorkspace",
    name: "Cedar Demo",
    code: "CD",
    timezone: "America/Denver",
    markets: ["Denver"],
  })
  assert.equal(created.error, undefined)
  const starter = applyAction(asRole(created.state, "csm", "cd"), { type: "applyStarterConfiguration", clientId: "cd" })
  assert.equal(starter.error, undefined)
  const isolated = publishWorkspace(publishWorkspace(starter.state, "purchrock"), "cd")
  const purchrock = asRole(isolated, "csm", "purchrock")
  assert.equal(applicableWorkflowForDeal(purchrock, "PR-2026-001").available, true)
  assert.equal(scoped(purchrock).deals.every((row) => row.clientId === "purchrock"), true)
  const northline = asRole(isolated, "csm", "northline")
  assert.equal(scoped(northline).deals.every((row) => row.clientId === "northline"), true)
  assert.equal(scoped(northline).tasks.some((row) => row.clientId === "purchrock"), false)
  const blocked = applyAction(northline, { type: "changeStage", dealId: "NL-2026-001", stage: "Qualified" })
  assert.match(blocked.error ?? "", /No published workflow is available/)
  const cedar = isolated.workspaceConfigs.find((row) => row.clientId === "cd")
  assert.equal(cedar?.status, "Published")
  const resubmit = applyAction(asRole(isolated, "csm", "cd"), { type: "submitConfigReview", clientId: "cd" })
  assert.match(resubmit.error ?? "", /Only a Draft configuration can be submitted/)
  assert.equal(resubmit.state.workspaceConfigs.find((row) => row.clientId === "cd")?.status, "Published")
  const cross = applyAction(northline, {
    type: "saveCompanyProfile",
    clientId: "purchrock",
    profile: isolated.workspaceConfigs.find((row) => row.clientId === "purchrock")!.profile,
  })
  assert.equal(cross.error, "Cross-client workspace access rejected.")
})
