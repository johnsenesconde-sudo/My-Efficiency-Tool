import assert from "node:assert/strict"
import test from "node:test"
import { canUseLeadGeneration } from "../src/reva-os/lead-generation-v4-access.ts"
import { canHandoff, csvEscape, defaultSearch, leadsToCsv, runMockSearch, validateSearch } from "../src/reva-os/lead-generation-v4-core.ts"
import { dependentLocations, resolveZip } from "../src/reva-os/lead-generation-v4-geo.ts"
import { defaultSourceRegistry } from "../src/reva-os/lead-generation-v4-registry.ts"
import { resolveAccess } from "../src/accounts/authorize.ts"
import { seedAccountDirectory } from "../src/accounts/seed.ts"

test("all 50 states are accepted and unknown states are rejected", () => {
  const search = defaultSearch()
  assert.equal(validateSearch({ ...search, states: ["PA"] }), null)
  assert.equal(validateSearch({ ...search, states: ["ZZ"] }), "Select one or more of the 50 US states.")
})

test("ZIP codes resolve only from the local index", () => {
  assert.equal(resolveZip("19103").county, "Philadelphia")
  assert.equal(resolveZip("99999").resolved, false)
  assert.equal(dependentLocations("NY").counties.includes("New York"), true)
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
  assert.match(csv, /185000/)
  assert.match(csv, /190000/)
  assert.match(csv, /199000/)
})

test("demo and unknown-permission records cannot enter Lead Management", () => {
  assert.match(canHandoff({
    propertyId: "demo:1", parcelId: "1", address: "100 Example Avenue", city: "Philadelphia", county: "Philadelphia", state: "PA", zip: "19103",
    ownerName: "Example Holdings LLC", propertyType: "single_family", bedrooms: null, bathrooms: null, squareFeet: null, yearBuilt: null,
    lastSaleDate: null, lastSalePrice: null, assessedValue: 1, estimatedMarketValue: 1, listingPrice: null, listingStatus: null, daysOnMarket: null,
    source: "Synthetic demonstration dataset", sourceUrl: null, retrievedAt: "2026-12-30T00:00:00.000Z", matchScore: 1,
    verificationStatus: "synthetic", reviewStatus: "approved", isDemo: true, missing: [],
  }), /Demo records/)
})

test("workspace authorization stays deny-by-default", () => {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  const client = directory.accounts.find((row) => row.id === "sim-client-pr")
  if (!client) throw new Error("missing client")
  client.authUserId = "auth-client"
  const access = resolveAccess("auth-client", directory)
  assert.equal(canUseLeadGeneration(access, "purchrock"), null)
  assert.equal(canUseLeadGeneration(access, "northline"), "Unauthorized workspace identifier.")
})

test("future and paid sources stay disabled", () => {
  const registry = defaultSourceRegistry({ firecrawl: false, rentcast: false, n8n: false })
  assert.equal(registry.find((row) => row.id === "firecrawl")?.status, "disabled")
  assert.equal(registry.find((row) => row.id === "rentcast")?.credentialStatus, "not_configured")
  assert.equal(registry.find((row) => row.id === "zillow")?.reuseApproval, "denied")
  assert.equal(registry.find((row) => row.id === "synthetic_demo")?.status, "enabled")
})
