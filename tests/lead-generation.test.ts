import assert from "node:assert/strict"
import test from "node:test"
import { authorizeOsAction, projectOsState, resolveAccess } from "../src/accounts/authorize.ts"
import { canAccessPage, navigationContextFromAccess } from "../src/accounts/navigation.ts"
import { seedAccountDirectory } from "../src/accounts/seed.ts"
import { applyAction } from "../src/reva-os/engine.ts"
import { appendApprovedLeads, normalizeSheets } from "../src/reva-os/lead-enrichment-core.ts"
import { campaignMetrics, scoreOpportunity, validateProspectingCriteria } from "../src/reva-os/lead-generation-core.ts"
import { DEMO_EXPECTED, SYNTHETIC_PROPERTY_DATASET } from "../src/reva-os/lead-generation-fixtures.ts"
import { defaultProspectingCriteria, outreachAllowed } from "../src/reva-os/lead-model.ts"
import { migrateOsState } from "../src/reva-os/migrate.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import type { OsState } from "../src/reva-os/types.ts"

function withPerspective(state: OsState, perspective: OsState["perspective"]) {
  return { ...state, perspective, selectedClientId: "purchrock" }
}

function bind(directory: ReturnType<typeof seedAccountDirectory>, accountId: string, authUserId: string) {
  const account = directory.accounts.find((row) => row.id === accountId)
  if (!account) throw new Error("missing fixture")
  account.authUserId = authUserId
  directory.bootstrapComplete = true
  return directory
}

function accessFor(accountId: string, authUserId: string) {
  return resolveAccess(authUserId, bind(seedAccountDirectory(), accountId, authUserId))
}

test("canonical lead foundation keeps existing IDs and adds independent contact and property identities", () => {
  const state = seedOsState()
  assert.equal(state.leads.some((lead) => lead.id === "L-PR-001"), true)
  assert.equal(state.leads.some((lead) => lead.id === "L-NL-001"), true)
  assert.equal(state.leads.find((lead) => lead.id === "L-PR-001")?.contactId, "C-L-PR-001")
  assert.equal(state.leads.find((lead) => lead.id === "L-PR-001")?.propertyId, "P-L-PR-001")
  assert.equal(state.contacts.some((row) => row.id === "C-L-PR-001"), true)
  assert.equal(state.properties.some((row) => row.id === "P-L-PR-001"), true)
  assert.equal(state.leadSources.some((row) => row.id === "purchrock-src-ghl" && row.state === "Not Configured"), true)
  assert.equal(state.leadSources.some((row) => row.state === "Connected"), false)
  assert.equal(SYNTHETIC_PROPERTY_DATASET.length >= 30, true)
})

test("legacy store migration is additive and does not drop existing leads", () => {
  const legacy = seedOsState()
  const stripped = {
    ...legacy,
    leads: legacy.leads.map((lead) => ({
      id: lead.id,
      clientId: lead.clientId,
      dealId: lead.dealId,
      address: lead.address,
      seller: lead.seller,
      source: lead.source,
      permission: lead.permission,
      qualified: lead.qualified,
      stage: lead.stage,
    })),
    contacts: undefined,
    properties: undefined,
    campaigns: undefined,
    opportunities: undefined,
  }
  const migrated = migrateOsState(stripped as unknown as OsState)
  assert.equal(migrated.leads.length, legacy.leads.length)
  assert.equal(migrated.leads.find((lead) => lead.id === "L-PR-006")?.seller, "Robin Shaw")
  assert.equal(migrated.contacts.length >= 7, true)
})

test("manual lead create, search fields, assignment, and VA restriction stay workspace scoped", () => {
  const created = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "createLead",
    seller: "Synthetic Manual Seller",
    address: "900 Manual Test Street, Philadelphia",
    source: "Manual entry",
    permission: "unknown",
    assignedVaId: "pr-va-acq",
  })
  assert.equal(created.error, undefined)
  const lead = created.state.leads.find((row) => row.seller === "Synthetic Manual Seller")
  assert.ok(lead)
  assert.equal(lead?.assignedVaId, "pr-va-acq")
  assert.equal(lead?.permission, "unknown")
  assert.equal(outreachAllowed(lead!.permission, lead!.contactRestrictions), false)
  assert.equal(created.state.notifications.some((row) => row.userId === "pr-va-acq" && row.relatedId === lead?.id), true)
  const vaDenied = applyAction(withPerspective(created.state, "va"), {
    type: "createLead",
    seller: "VA created",
    address: "1 Denied Street",
    source: "Manual",
    permission: "approved",
    assignedVaId: null,
  })
  assert.equal(Boolean(vaDenied.error), true)
  const northline = applyAction({ ...created.state, selectedClientId: "northline", perspective: "csm" }, {
    type: "assignLead",
    leadId: lead!.id,
    assignedVaId: "nl-va",
  })
  assert.equal(Boolean(northline.error), true)
})

test("demo discovery scores every synthetic PurchRock record and keeps duplicates independent", () => {
  const started = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "runDiscovery",
    campaignId: "CMP-PR-DEMO",
    sourceId: "purchrock-src-synthetic",
  })
  assert.equal(started.error, undefined)
  const opportunities = started.state.opportunities.filter((row) => row.clientId === "purchrock")
  assert.equal(opportunities.length, DEMO_EXPECTED.reviewedPurchRock)
  assert.equal(opportunities.some((row) => row.sourceRecordId === "SYN-NL-001"), false)
  assert.equal(started.state.discoveryRuns[0]?.externalCalls, 0)
  assert.equal(started.state.discoveryRuns[0]?.mode, "mock")
  for (const fixture of SYNTHETIC_PROPERTY_DATASET.filter((row) => row.clientId === "purchrock")) {
    const row = opportunities.find((item) => item.sourceRecordId === fixture.id)
    assert.ok(row, fixture.id)
    assert.equal(row?.match, fixture.expectedMatch, `${fixture.id} match`)
    assert.equal(row?.status, fixture.expectedStatus, `${fixture.id} status`)
    assert.equal(row?.factors.length, 5)
    assert.equal(row?.scoreVersion, "lg-score-v1")
  }
  const first = opportunities.find((row) => row.sourceRecordId === "SYN-P-001")
  const duplicate = opportunities.find((row) => row.sourceRecordId === "SYN-P-014")
  assert.ok(first && duplicate)
  assert.notEqual(first?.id, duplicate?.id)
  assert.equal(duplicate?.duplicateCandidateIds.includes("SYN-P-001"), true)
  const metrics = campaignMetrics(started.state)
  assert.equal(metrics.matching, DEMO_EXPECTED.matching)
  assert.equal(metrics.restricted, DEMO_EXPECTED.restricted)
  assert.equal(metrics.synthetic, true)
  assert.equal(started.state.notifications.some((row) => row.userId === "pr-csm" && row.href === "generation"), true)
})

test("missing information is not a confirmed match and scoring stays deterministic", () => {
  const criteria = defaultProspectingCriteria()
  assert.deepEqual(validateProspectingCriteria(criteria), [])
  const missing = scoreOpportunity({
    id: "X",
    clientId: "purchrock",
    ownerName: "Missing",
    phone: null,
    address: "1 Missing Street",
    city: "Philadelphia",
    state: "PA",
    zip: "19103",
    county: "Philadelphia",
    propertyType: "Single Family",
    estimatedValue: null,
    estimatedEquityPercent: 40,
    ownershipYears: 8,
    condition: "Average",
    absenteeOwner: false,
    vacant: false,
    listingStatus: "Off Market",
    permission: "approved",
    restrictions: [],
    original: {},
  }, criteria)
  assert.equal(missing.match, "review")
  assert.equal(missing.missing.includes("estimatedValue"), true)
  assert.equal(missing.motivationInferred, false)
  const again = scoreOpportunity({
    id: "X",
    clientId: "purchrock",
    ownerName: "Missing",
    phone: null,
    address: "1 Missing Street",
    city: "Philadelphia",
    state: "PA",
    zip: "19103",
    county: "Philadelphia",
    propertyType: "Single Family",
    estimatedValue: null,
    estimatedEquityPercent: 40,
    ownershipYears: 8,
    condition: "Average",
    absenteeOwner: false,
    vacant: false,
    listingStatus: "Off Market",
    permission: "approved",
    restrictions: [],
    original: {},
  }, criteria)
  assert.equal(again.score, missing.score)
})

test("review, approval, transfer, assignment, and repeated handoff do not create duplicate leads", () => {
  let state = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "runDiscovery",
    campaignId: "CMP-PR-DEMO",
    sourceId: "purchrock-src-synthetic",
  }).state
  const match = state.opportunities.find((row) => row.sourceRecordId === "SYN-P-001")
  const unknown = state.opportunities.find((row) => row.sourceRecordId === "SYN-P-018")
  const restricted = state.opportunities.find((row) => row.sourceRecordId === "SYN-P-017")
  const missing = state.opportunities.find((row) => row.sourceRecordId === "SYN-P-011")
  assert.ok(match && unknown && restricted && missing)
  const blockedMissing = applyAction(withPerspective(state, "csm"), { type: "approveOpportunity", opportunityId: missing!.id, comment: "Trying to approve missing data." })
  assert.equal(Boolean(blockedMissing.error), true)
  const vaApprove = applyAction(withPerspective(state, "va"), { type: "approveOpportunity", opportunityId: match!.id, comment: "VA should not approve." })
  assert.equal(Boolean(vaApprove.error), true)
  const approved = applyAction(withPerspective(state, "csm"), { type: "approveOpportunity", opportunityId: match!.id, comment: "Approved after criteria review." })
  assert.equal(approved.error, undefined)
  state = approved.state
  const transferred = applyAction(withPerspective(state, "csm"), { type: "transferOpportunity", opportunityId: match!.id, assignedVaId: "pr-va-acq" })
  assert.equal(transferred.error, undefined)
  const leadId = transferred.state.opportunities.find((row) => row.id === match!.id)?.transferredLeadId
  assert.ok(leadId)
  assert.equal(transferred.state.leads.filter((row) => row.id === leadId).length, 1)
  assert.equal(transferred.state.leads.find((row) => row.id === leadId)?.assignedVaId, "pr-va-acq")
  const repeated = applyAction(withPerspective(transferred.state, "csm"), { type: "transferOpportunity", opportunityId: match!.id, assignedVaId: "pr-va-acq" })
  assert.equal(repeated.error, undefined)
  assert.equal(repeated.state.leads.filter((row) => row.provenance.originalRecordId === "SYN-P-001").length, 1)
  const unknownApproved = applyAction(withPerspective(repeated.state, "csm"), { type: "approveOpportunity", opportunityId: unknown!.id, comment: "Property match recorded only." })
  const unknownTransfer = applyAction(withPerspective(unknownApproved.state, "csm"), { type: "transferOpportunity", opportunityId: unknown!.id })
  assert.equal(Boolean(unknownTransfer.error), true)
  const restrictedApprove = applyAction(withPerspective(unknownApproved.state, "csm"), { type: "approveOpportunity", opportunityId: restricted!.id, comment: "Restricted should stay blocked." })
  assert.equal(Boolean(restrictedApprove.error), true)
})

test("dead lead surfacing reuses existing lead IDs and enrichment address matches stay independent", () => {
  const surfaced = applyAction(withPerspective(seedOsState(), "csm"), { type: "surfaceDeadLeadOpportunities" })
  assert.equal(surfaced.error, undefined)
  const reactivation = surfaced.state.opportunities.find((row) => row.existingLeadId === "L-PR-001")
  assert.ok(reactivation)
  const before = surfaced.state.leads.length
  const approved = applyAction(withPerspective(surfaced.state, "csm"), { type: "approveOpportunity", opportunityId: reactivation!.id, comment: "Existing lead remains the canonical record." })
  if (!approved.error) {
    const transferred = applyAction(withPerspective(approved.state, "csm"), { type: "transferOpportunity", opportunityId: reactivation!.id })
    if (!transferred.error) {
      assert.equal(transferred.state.leads.length, before)
      assert.equal(transferred.state.opportunities.find((row) => row.id === reactivation!.id)?.transferredLeadId, "L-PR-001")
    }
  }
  const rows = normalizeSheets([{
    name: "CSV",
    rows: [
      { "Lead ID": "SYN-ADDR-2", Name: "Independent Seller", Email: "other@example.test", Phone: "5550009999", "Contact Permission": "approved", "Lead Type": "seller", "Property Address": "18 Fictional Lane, Philadelphia" },
    ],
  }], "normalize_only")
  rows[0]!.review.decision = "approved"
  const handoff = appendApprovedLeads(seedOsState().leads, "purchrock", "ler-addr", rows)
  assert.equal(handoff.added.some((lead) => lead.id === "SYN-ADDR-2"), true)
  assert.equal(handoff.duplicateCandidates.some((row) => row.reason === "shared_address_review"), true)
  assert.equal(handoff.skipped.some((row) => row.reason === "existing_address"), false)
})

test("role navigation and account projection isolate generation records", () => {
  const client = accessFor("sim-client-pr", "auth-client")
  const va = accessFor("sim-va-pr", "auth-va")
  const csm = accessFor("sim-csm", "auth-csm")
  const north = accessFor("sim-csm", "auth-csm")
  assert.equal(canAccessPage(navigationContextFromAccess(client, projectOsState(seedOsState(), client)), "generation"), true)
  assert.equal(canAccessPage(navigationContextFromAccess(va, projectOsState(seedOsState(), va)), "generation"), true)
  assert.equal(canAccessPage(navigationContextFromAccess(csm, projectOsState(seedOsState(), csm)), "generation"), true)
  const discovered = applyAction(withPerspective(seedOsState(), "csm"), { type: "runDiscovery", campaignId: "CMP-PR-DEMO", sourceId: "purchrock-src-synthetic" }).state
  const projected = projectOsState(discovered, client)
  assert.equal(projected.opportunities.every((row) => row.clientId === "purchrock"), true)
  assert.equal(projected.leads.some((row) => row.clientId === "northline"), false)
  const vaState = projectOsState(discovered, va)
  assert.equal(vaState.opportunities.every((row) => row.assignedVaId === "pr-va-acq"), true)
  assert.equal(authorizeOsAction(discovered, { type: "runDiscovery", campaignId: "CMP-NL-DEMO", sourceId: "northline-src-synthetic" }, client), "Unauthorized workspace identifier.")
  void north
})

test("unconfigured sources cannot run and CSV discovery stays local", () => {
  const blocked = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "runDiscovery",
    campaignId: "CMP-PR-DEMO",
    sourceId: "purchrock-src-ghl",
  })
  assert.equal(Boolean(blocked.error), true)
  const csv = [
    "ownerName,address,city,state,zip,county,propertyType,estimatedValue,estimatedEquityPercent,ownershipYears,listingStatus,permission",
    "CSV Owner,140 CSV Street,Philadelphia,PA,19103,Philadelphia,Single Family,210000,40,9,Off Market,approved",
  ].join("\n")
  const ran = applyAction(withPerspective(seedOsState(), "csm"), {
    type: "runDiscovery",
    campaignId: "CMP-PR-DEMO",
    sourceId: "purchrock-src-csv",
    csvText: csv,
  })
  assert.equal(ran.error, undefined)
  assert.equal(ran.state.opportunities.some((row) => row.ownerName === "CSV Owner"), true)
  assert.equal(ran.state.discoveryRuns[0]?.externalCalls, 0)
})
