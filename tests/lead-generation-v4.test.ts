import assert from "node:assert/strict"
import { createServer } from "node:http"
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"
import { canReviewLeadGeneration, canRunLeadGeneration, canUseLeadGeneration } from "../src/reva-os/lead-generation-v4-access.ts"
import { canHandoff, csvEscape, defaultSearch, leadsToCsv, runMockSearch, safeDownloadName, usesOnlySyntheticSource, validateRequestId, validateSearch } from "../src/reva-os/lead-generation-v4-core.ts"
import { dependentLocations, resolveZip } from "../src/reva-os/lead-generation-v4-geo.ts"
import { defaultSourceRegistry } from "../src/reva-os/lead-generation-v4-registry.ts"
import { US_STATES } from "../src/reva-os/lead-generation-v4-types.ts"
import { resolveAccess } from "../src/accounts/authorize.ts"
import { seedAccountDirectory } from "../src/accounts/seed.ts"
import { handleLeadGenerationRequest } from "../server/lead-generation-plugin.ts"
import { GENERATION_STORE_LOAD_ERROR, loadGenerationStore, saveGenerationStore } from "../server/lead-generation-store.ts"

function linkedAccess(accountId: string, authUserId: string) {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  const account = directory.accounts.find((row) => row.id === accountId)
  if (!account) throw new Error(`missing ${accountId}`)
  account.authUserId = authUserId
  return resolveAccess(authUserId, directory)
}

test("all 50 states are accepted and unknown states are rejected", () => {
  const search = defaultSearch()
  assert.equal(US_STATES.length, 50)
  for (const state of US_STATES) {
    assert.equal(validateSearch({ ...search, states: [state] }), null)
  }
  assert.equal(validateSearch({ ...search, states: ["ZZ"] }), "Select one or more of the 50 US states.")
})

test("ZIP codes resolve only from the local index", () => {
  assert.equal(resolveZip("19103").county, "Philadelphia")
  assert.equal(resolveZip("99999").resolved, false)
  assert.equal(resolveZip("1910").resolved, false)
  assert.equal(dependentLocations("NY").counties.includes("New York"), true)
})

test("invalid ZIP codes and request IDs are rejected", () => {
  const search = defaultSearch()
  assert.equal(validateSearch({ ...search, zips: ["1910"] }), "Each ZIP code must be five digits.")
  assert.equal(validateSearch({ ...search, zips: ["ABCDE"] }), "Each ZIP code must be five digits.")
  assert.equal(validateRequestId("ui-demo-1"), true)
  assert.equal(validateRequestId("bad id"), false)
  assert.equal(validateRequestId("bad\nid"), false)
})

test("unsupported filters are reported instead of applied silently", () => {
  const registry = defaultSourceRegistry({ firecrawl: false, rentcast: false, n8n: false })
  const result = runMockSearch({ ...defaultSearch(), filters: { ...defaultSearch().filters, bedroomsMin: 3 } }, registry, "2026-12-30T00:00:00.000Z")
  assert.equal(result.unsupportedFilters.includes("bedrooms"), true)
})

test("demo search removes duplicates and incomplete rows", () => {
  const registry = defaultSourceRegistry({ firecrawl: false, rentcast: false, n8n: false })
  const result = runMockSearch({ ...defaultSearch(), city: "", county: "", zips: [], propertyTypes: ["all"] }, registry, "2026-12-30T00:00:00.000Z")
  assert.equal(result.progress.duplicatesRemoved, 1)
  assert.equal(result.progress.incomplete, 1)
  assert.equal(result.leads.every((row) => row.isDemo && row.assessedValue !== row.listingPrice || row.listingPrice == null), true)
})

test("disabled sources do not return synthetic rows", () => {
  const registry = defaultSourceRegistry({ firecrawl: false, rentcast: false, n8n: false })
  const result = runMockSearch({ ...defaultSearch(), sourceIds: ["firecrawl"] }, registry, "2026-12-30T00:00:00.000Z")
  assert.equal(result.leads.length, 0)
  assert.equal(result.blockedSources.includes("firecrawl"), true)
  assert.equal(usesOnlySyntheticSource(["firecrawl"]), false)
  assert.equal(usesOnlySyntheticSource(["synthetic_demo"]), true)
})

test("a mismatched city search returns no demonstration rows", () => {
  const registry = defaultSourceRegistry({ firecrawl: false, rentcast: false, n8n: false })
  const result = runMockSearch({ ...defaultSearch(), states: ["NY"], city: "Philadelphia", county: "", zips: [] }, registry, "2026-12-30T00:00:00.000Z")
  assert.equal(result.leads.length, 0)
})

test("CSV export escapes formula-like values and keeps value fields separate", () => {
  assert.equal(csvEscape("=1+1"), `"'=1+1"`)
  const csv = leadsToCsv([{
    propertyId: "demo:1", parcelId: "1", address: "100 Example Avenue", city: "Philadelphia", county: "Philadelphia", state: "PA", zip: "19103",
    ownerName: "Example Holdings LLC", propertyType: "single_family", bedrooms: 3, bathrooms: 2, squareFeet: 1400, yearBuilt: 1925,
    lastSaleDate: "2024-02-01", lastSalePrice: 176000, assessedValue: 185000, estimatedMarketValue: 190000, listingPrice: 199000,
    listingStatus: null, daysOnMarket: null, source: "Synthetic demonstration dataset", sourceUrl: null, retrievedAt: "2026-12-30T00:00:00.000Z",
    matchScore: 90, verificationStatus: "synthetic", reviewStatus: "pending", isDemo: true, missing: [],
  }])
  assert.match(csv, /assessedValue,estimatedMarketValue,listingPrice/)
  assert.match(csv, /reviewStatus,isDemo/)
  assert.match(csv, /185000/)
  assert.match(csv, /190000/)
  assert.match(csv, /199000/)
  assert.match(csv, /"true"/)
  assert.equal(leadsToCsv([]).startsWith("propertyId,"), true)
  assert.equal(safeDownloadName('ui-demo-1\r\nX'), "reva-property-leads-ui-demo-1-X.csv")
})

test("demo and unknown-permission records cannot enter Lead Management", () => {
  const demo = {
    propertyId: "demo:1", parcelId: "1", address: "100 Example Avenue", city: "Philadelphia", county: "Philadelphia", state: "PA", zip: "19103",
    ownerName: "Example Holdings LLC", propertyType: "single_family", bedrooms: null, bathrooms: null, squareFeet: null, yearBuilt: null,
    lastSaleDate: null, lastSalePrice: null, assessedValue: 1, estimatedMarketValue: 1, listingPrice: null, listingStatus: null, daysOnMarket: null,
    source: "Synthetic demonstration dataset", sourceUrl: null, retrievedAt: "2026-12-30T00:00:00.000Z", matchScore: 1,
    verificationStatus: "synthetic" as const, reviewStatus: "approved" as const, isDemo: true, missing: [],
  }
  assert.match(canHandoff(demo), /Demo records/)
  assert.match(canHandoff({ ...demo, isDemo: false, verificationStatus: "unverified" }), /Unknown contact permission/)
})

test("workspace authorization stays deny-by-default", () => {
  const access = linkedAccess("sim-client-pr", "auth-client")
  assert.equal(canUseLeadGeneration(access, "purchrock"), null)
  assert.equal(canUseLeadGeneration(access, "northline"), "Unauthorized workspace identifier.")
})

test("VA cannot run or review generation and client team members cannot review", () => {
  const va = linkedAccess("sim-va-pr", "auth-va")
  const team = linkedAccess("sim-team-pr", "auth-team")
  const csm = linkedAccess("sim-csm", "auth-csm")
  assert.equal(canRunLeadGeneration(va), false)
  assert.equal(canReviewLeadGeneration(va), false)
  assert.equal(canRunLeadGeneration(team), true)
  assert.equal(canReviewLeadGeneration(team), false)
  assert.equal(canRunLeadGeneration(csm), true)
  assert.equal(canReviewLeadGeneration(csm), true)
})

test("future and paid sources stay disabled", () => {
  const registry = defaultSourceRegistry({ firecrawl: false, rentcast: false, n8n: false })
  assert.equal(registry.find((row) => row.id === "firecrawl")?.status, "disabled")
  assert.equal(registry.find((row) => row.id === "rentcast")?.credentialStatus, "not_configured")
  assert.equal(registry.find((row) => row.id === "zillow")?.reuseApproval, "denied")
  assert.equal(registry.find((row) => row.id === "synthetic_demo")?.status, "enabled")
  const configured = defaultSourceRegistry({ firecrawl: true, rentcast: true, n8n: true })
  assert.equal(configured.find((row) => row.id === "firecrawl")?.status, "disabled")
  assert.equal(configured.find((row) => row.id === "rentcast")?.status, "disabled")
})

test("an isolated corrupt generation store is not overwritten", () => {
  const root = mkdtempSync(path.join(tmpdir(), "reva-lead-generation-"))
  const previous = process.env.LEAD_GENERATION_DATA_DIR
  process.env.LEAD_GENERATION_DATA_DIR = root
  const file = path.join(root, "index.json")
  const corrupt = "{ not valid generation json"
  try {
    writeFileSync(file, corrupt)
    assert.throws(() => loadGenerationStore(), (error: unknown) => error instanceof Error && error.message === GENERATION_STORE_LOAD_ERROR)
    assert.equal(readFileSync(file, "utf8"), corrupt)
    assert.equal(existsSync(path.join(root, "index.json")), true)
    assert.equal(process.env.LEAD_GENERATION_DATA_DIR, root)
  } finally {
    if (previous == null) delete process.env.LEAD_GENERATION_DATA_DIR
    else process.env.LEAD_GENERATION_DATA_DIR = previous
    rmSync(root, { recursive: true, force: true })
  }
})

test("unauthenticated lead generation requests are rejected", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "reva-lead-generation-api-"))
  const previous = process.env.LEAD_GENERATION_DATA_DIR
  process.env.LEAD_GENERATION_DATA_DIR = root
  const server = createServer((req, res) => {
    void handleLeadGenerationRequest(req, res, {}).then((handled) => {
      if (!handled) {
        res.statusCode = 404
        res.end()
      }
    })
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  assert.ok(address && typeof address === "object")
  try {
    const status = await fetch(`http://127.0.0.1:${address.port}/api/lead-generation/status?clientId=purchrock`)
    const run = await fetch(`http://127.0.0.1:${address.port}/api/lead-generation/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId: "purchrock", mode: "demo", campaignId: "CMP-PR-DEMO" }),
    })
    assert.equal(status.status, 401)
    assert.equal(run.status, 401)
    assert.equal(existsSync(path.join(root, "index.json")), false)
    assert.equal(path.resolve(root).includes(`${path.sep}.data${path.sep}`), false)
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
    if (previous == null) delete process.env.LEAD_GENERATION_DATA_DIR
    else process.env.LEAD_GENERATION_DATA_DIR = previous
    rmSync(root, { recursive: true, force: true })
  }
})
