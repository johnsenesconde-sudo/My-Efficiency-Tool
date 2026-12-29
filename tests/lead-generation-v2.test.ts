import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { authorizeOsAction, projectOsState, resolveAccess } from "../src/accounts/authorize.ts"
import { seedAccountDirectory } from "../src/accounts/seed.ts"
import { applyAction } from "../src/reva-os/engine.ts"
import { applicableQualificationConfig, previewPropertyDataset } from "../src/reva-os/lead-generation-v2.ts"
import { outreachAllowed } from "../src/reva-os/lead-model.ts"
import { runMockAdapter } from "../src/reva-os/property-data-adapter.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import type { OsState } from "../src/reva-os/types.ts"

const SAMPLE_CSV = readFileSync(new URL("./fixtures/REVA_Lead_Generation_V2_Sample.csv", import.meta.url), "utf8")

function withPerspective(state: OsState, perspective: OsState["perspective"], clientId = "purchrock") {
  return { ...state, perspective, selectedClientId: clientId }
}

function bind(directory: ReturnType<typeof seedAccountDirectory>, accountId: string, authUserId: string) {
  const account = directory.accounts.find((row) => row.id === accountId)
  if (!account) throw new Error("missing fixture")
  account.authUserId = authUserId
  directory.bootstrapComplete = true
  return directory
}

function publishPurchrock(start = withPerspective(seedOsState(), "csm")) {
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

test("published and never-published business rules are consumed and identify the rule version", () => {
  const started = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "runDiscovery",
    campaignId: "CMP-PR-DEMO",
    sourceId: "purchrock-src-synthetic",
  })
  assert.equal(started.error, undefined)
  const match = started.state.opportunities.find((row) => row.sourceRecordId === "SYN-P-001")
  assert.ok(match)
  assert.equal(match?.businessRuleOrigin, "never_published")
  assert.equal(typeof match?.businessRuleVersion, "number")
  assert.equal((match?.qualificationExplanation ?? []).some((line) => line.includes("business-rule version")), true)
  const config = applicableQualificationConfig(started.state, "purchrock")
  assert.equal(config.origin, "never_published")
  assert.deepEqual(config.errors, [])
})

test("draft business rules do not override a published snapshot", () => {
  const published = publishPurchrock()
  const publishedVersion = published.workspaceConfigs.find((row) => row.clientId === "purchrock")?.publishedVersion
  const drafted = applyAction(withPerspective(published, "csm"), {
    type: "saveBusinessRules",
    clientId: "purchrock",
    rules: {
      ...published.workspaceConfigs.find((row) => row.clientId === "purchrock")!.businessRules,
      acceptedMarkets: ["Columbus"],
      minValue: 1,
      maxValue: 2,
    },
  })
  assert.equal(drafted.error, undefined)
  const discovered = applyAction(withPerspective(drafted.state, "csm"), {
    type: "runDiscovery",
    campaignId: "CMP-PR-DEMO",
    sourceId: "purchrock-src-synthetic",
  })
  assert.equal(discovered.error, undefined)
  const match = discovered.state.opportunities.find((row) => row.sourceRecordId === "SYN-P-001")
  assert.equal(match?.match, "matching")
  assert.equal(match?.businessRuleOrigin, "published_snapshot")
  assert.equal(match?.businessRuleVersion, publishedVersion)
  const config = applicableQualificationConfig(discovered.state, "purchrock")
  assert.equal(config.rules?.acceptedMarkets.includes("Philadelphia"), true)
  assert.equal(config.rules?.acceptedMarkets.includes("Columbus"), false)
})

test("different clients can have different qualification criteria", () => {
  const purchrock = applicableQualificationConfig(seedOsState(), "purchrock")
  const northline = applicableQualificationConfig(seedOsState(), "northline")
  assert.equal(purchrock.rules?.acceptedMarkets.includes("Philadelphia"), true)
  assert.equal(northline.rules?.acceptedMarkets.includes("Columbus"), true)
  assert.notEqual(purchrock.rules?.minValue, northline.rules?.minValue)
  const imported = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "importPropertyDataset",
    campaignId: "CMP-PR-DEMO",
    sourceId: "purchrock-src-csv",
    fileName: "REVA_Lead_Generation_V2_Sample.csv",
    csvText: SAMPLE_CSV,
  })
  assert.equal(imported.error, undefined)
  const columbus = imported.state.opportunities.find((row) => row.sourceRecordId === "IMP-005")
  assert.equal(columbus?.match, "nonmatching")
  assert.equal((columbus?.qualificationExplanation ?? []).some((line) => /outside published accepted markets/i.test(line)), true)
})

test("authorized datasets can be imported, mapped, and keep provenance", () => {
  const preview = previewPropertyDataset({
    state: seedOsState(),
    clientId: "purchrock",
    sourceId: "purchrock-src-csv",
    fileName: "..\\unsafe name.csv",
    csvText: SAMPLE_CSV,
  })
  assert.equal(preview.fileName.includes(".."), false)
  assert.equal(preview.untrusted, true)
  assert.equal(preview.outreachAuthorized, 0)
  assert.equal(preview.fieldMapping.ownerName, "ownerName")
  const imported = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "importPropertyDataset",
    campaignId: "CMP-PR-DEMO",
    sourceId: "purchrock-src-xlsx",
    fileName: "authorized-export.xlsx",
    rows: SAMPLE_CSV.trim().split("\n").slice(1).map((line) => {
      const [sourceRecordId, ownerName, phone, address, city, state, zip, county, propertyType, estimatedValue, estimatedEquityPercent, ownershipYears, listingStatus, permission] = line.split(",")
      return { sourceRecordId, ownerName, phone, address, city, state, zip, county, propertyType, estimatedValue, estimatedEquityPercent, ownershipYears, listingStatus, permission }
    }),
  })
  assert.equal(imported.error, undefined)
  const row = imported.state.opportunities.find((item) => item.sourceRecordId === "IMP-001")
  assert.ok(row)
  assert.equal(row?.original.ownerName, "Imported Owner One")
  assert.equal(row?.original.__sourceId, "purchrock-src-xlsx")
  assert.equal(imported.state.datasetImports[0]?.fileName, "authorized-export.xlsx")
  assert.equal(imported.state.leadSources.find((item) => item.id === "purchrock-src-xlsx")?.lastSuccessfulImport != null, true)
  assert.equal(imported.state.discoveryRuns[0]?.externalCalls, 0)
})

test("missing information requires review and duplicate candidates stay independent", () => {
  const imported = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "importPropertyDataset",
    campaignId: "CMP-PR-DEMO",
    sourceId: "purchrock-src-csv",
    fileName: "sample.csv",
    csvText: SAMPLE_CSV,
  })
  const missing = imported.state.opportunities.find((row) => row.sourceRecordId === "IMP-002")
  const first = imported.state.opportunities.find((row) => row.sourceRecordId === "IMP-001")
  const duplicate = imported.state.opportunities.find((row) => row.sourceRecordId === "IMP-003")
  assert.equal(missing?.match, "review")
  assert.equal(missing?.status, "Pending verification")
  const blocked = applyAction(withPerspective(imported.state, "csm"), { type: "approveOpportunity", opportunityId: missing!.id, comment: "Trying to approve missing value." })
  assert.equal(Boolean(blocked.error), true)
  assert.ok(first && duplicate)
  assert.notEqual(first?.id, duplicate?.id)
  assert.equal(duplicate?.duplicateCandidateIds.includes("IMP-001"), true)
})

test("restricted and unknown permission cannot become outreach authorization or transfer", () => {
  let state = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "importPropertyDataset",
    campaignId: "CMP-PR-DEMO",
    sourceId: "purchrock-src-crm",
    fileName: "crm-export.csv",
    csvText: SAMPLE_CSV,
  }).state
  const unknown = state.opportunities.find((row) => row.sourceRecordId === "IMP-003")
  const restricted = state.opportunities.find((row) => row.sourceRecordId === "IMP-004")
  assert.equal(outreachAllowed(unknown!.permission, unknown!.restrictions), false)
  assert.equal(restricted?.status, "Restricted")
  const unknownApproved = applyAction(withPerspective(state, "csm"), { type: "approveOpportunity", opportunityId: unknown!.id, comment: "Property match recorded only." })
  if (!unknownApproved.error) {
    const transfer = applyAction(withPerspective(unknownApproved.state, "csm"), { type: "transferOpportunity", opportunityId: unknown!.id })
    assert.equal(Boolean(transfer.error), true)
    state = unknownApproved.state
  }
  const restrictedApprove = applyAction(withPerspective(state, "csm"), { type: "approveOpportunity", opportunityId: restricted!.id, comment: "Restricted should stay blocked." })
  assert.equal(Boolean(restrictedApprove.error), true)
})

test("approved imported records transfer to canonical Lead Management without duplicates", () => {
  let state = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "importPropertyDataset",
    campaignId: "CMP-PR-DEMO",
    sourceId: "purchrock-src-csv",
    fileName: "sample.csv",
    csvText: SAMPLE_CSV,
  }).state
  const match = state.opportunities.find((row) => row.sourceRecordId === "IMP-001")
  assert.equal(match?.match, "matching")
  const approved = applyAction(withPerspective(state, "csm"), { type: "approveOpportunity", opportunityId: match!.id, comment: "Approved imported criteria match." })
  assert.equal(approved.error, undefined)
  const transferred = applyAction(withPerspective(approved.state, "csm"), { type: "transferOpportunity", opportunityId: match!.id, assignedVaId: "pr-va-acq" })
  assert.equal(transferred.error, undefined)
  const leadId = transferred.state.opportunities.find((row) => row.id === match!.id)?.transferredLeadId
  assert.ok(leadId)
  assert.equal(transferred.state.leads.filter((row) => row.provenance.originalRecordId === "IMP-001").length, 1)
  const repeated = applyAction(withPerspective(transferred.state, "csm"), { type: "transferOpportunity", opportunityId: match!.id })
  assert.equal(repeated.state.leads.filter((row) => row.provenance.originalRecordId === "IMP-001").length, 1)
  assert.equal(repeated.state.leads.some((row) => row.id === "L-PR-001"), true)
})

test("workspace isolation rejects crafted clientId and keeps Northline imports out of PurchRock", () => {
  const crafted = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "importPropertyDataset",
    campaignId: "CMP-PR-DEMO",
    sourceId: "purchrock-src-csv",
    fileName: "sample.csv",
    csvText: SAMPLE_CSV,
    clientId: "northline",
  })
  assert.equal(crafted.error, "Cross-client workspace access rejected.")
  const northline = applyAction(withPerspective(seedOsState(), "csm", "northline"), {
    type: "importPropertyDataset",
    campaignId: "CMP-NL-DEMO",
    sourceId: "northline-src-csv",
    fileName: "sample.csv",
    csvText: SAMPLE_CSV,
  })
  assert.equal(northline.error, undefined)
  assert.equal(northline.state.opportunities.every((row) => row.clientId === "northline"), true)
  const client = resolveAccess("auth-client", bind(seedAccountDirectory(), "sim-client-pr", "auth-client"))
  assert.equal(authorizeOsAction(northline.state, { type: "importPropertyDataset", campaignId: "CMP-NL-DEMO", sourceId: "northline-src-csv", fileName: "sample.csv", csvText: SAMPLE_CSV }, client), "Unauthorized workspace identifier.")
  const projected = projectOsState(northline.state, client)
  assert.equal(projected.datasetImports.every((row) => row.clientId === "purchrock"), true)
})

test("mock adapter execution performs zero external API calls and never marks a live connection", () => {
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = (async () => {
    calls += 1
    throw new Error("External API calls are not allowed in mock adapter tests.")
  }) as typeof fetch
  try {
    const mocked = runMockAdapter("mock-attom", { clientId: "purchrock", cities: ["Philadelphia"], limit: 2 })
    assert.equal(mocked.ok, true)
    assert.equal(mocked.externalCalls, 0)
    assert.equal(mocked.records.length > 0, true)
    const ran = applyAction(withPerspective(seedOsState(), "csm"), {
      type: "runMockPropertyAdapter",
      campaignId: "CMP-PR-DEMO",
      sourceId: "purchrock-src-provider",
      adapterId: "mock-regrid",
    })
    assert.equal(ran.error, undefined)
    assert.equal(calls, 0)
    assert.equal(ran.state.adapterUsage[0]?.externalCalls, 0)
    assert.equal(ran.state.leadSources.find((row) => row.id === "purchrock-src-provider")?.state, "Not Configured")
    assert.equal(ran.state.leadSources.some((row) => row.state === "Connected"), false)
    const live = applyAction(withPerspective(seedOsState(), "csm"), {
      type: "runDiscovery",
      campaignId: "CMP-PR-DEMO",
      sourceId: "purchrock-src-provider",
    })
    assert.equal(Boolean(live.error), true)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test("local schedules prevent duplicate executions and keep external automation disabled", () => {
  const saved = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "saveDiscoverySchedule",
    campaignId: "CMP-PR-DEMO",
    sourceId: "purchrock-src-synthetic",
    cadence: "daily",
    enabled: true,
  })
  assert.equal(saved.error, undefined)
  assert.equal(saved.state.discoverySchedules[0]?.automaticExternalExecution, false)
  const first = applyAction(withPerspective(saved.state, "csm"), { type: "evaluateDiscoverySchedules" })
  assert.equal(first.error, undefined)
  const count = first.state.opportunities.filter((row) => row.clientId === "purchrock").length
  const second = applyAction(withPerspective(first.state, "csm"), { type: "evaluateDiscoverySchedules" })
  assert.equal(second.state.opportunities.filter((row) => row.clientId === "purchrock").length, count)
  const external = applyAction(withPerspective(saved.state, "csm"), {
    type: "saveDiscoverySchedule",
    campaignId: "CMP-PR-DEMO",
    sourceId: "purchrock-src-provider",
    cadence: "weekly",
    enabled: true,
  })
  const evaluated = applyAction(withPerspective(external.state, "csm"), { type: "evaluateDiscoverySchedules" })
  assert.equal(evaluated.state.adapterUsage.length, 0)
  assert.equal(evaluated.state.discoveryRuns.every((row) => row.externalCalls === 0), true)
})

test("referral and inbound intake require review when information is missing", () => {
  const referral = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "recordReferralIntake",
    campaignId: "CMP-PR-DEMO",
    ownerName: "Referral Owner",
    address: "300 Referral Street",
    city: "",
    state: "",
    zip: "",
    permission: "unknown",
  })
  assert.equal(referral.error, undefined)
  const row = referral.state.opportunities.find((item) => item.ownerName === "Referral Owner")
  assert.equal(row?.status, "Pending verification")
  assert.equal(outreachAllowed(row!.permission, row!.restrictions), false)
  const va = applyAction(withPerspective(seedOsState(), "va"), {
    type: "recordInboundSellerIntake",
    campaignId: "CMP-PR-DEMO",
    ownerName: "VA Intake",
    address: "1 Denied Street",
    city: "Philadelphia",
    state: "PA",
    zip: "19103",
    permission: "approved",
  })
  assert.equal(Boolean(va.error), true)
})

test("invalid published business rules are rejected before qualification", () => {
  const invalid = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "saveBusinessRules",
    clientId: "purchrock",
    rules: {
      ...seedOsState().workspaceConfigs.find((row) => row.clientId === "purchrock")!.businessRules,
      minValue: 400000,
      maxValue: 100000,
    },
  })
  assert.equal(Boolean(invalid.error), true)
})
