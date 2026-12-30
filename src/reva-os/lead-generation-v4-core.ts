import { resolveSearchLocations, isUsState } from "./lead-generation-v4-geo.ts"
import { defaultSourceRegistry, unsupportedFilters } from "./lead-generation-v4-registry.ts"
import {
  LEAD_LIMITS,
  PROPERTY_TYPES,
  type GenerationJob,
  type JobProgress,
  type PropertyLead,
  type PropertyTypeFilter,
  type SearchConfig,
  type SearchFilters,
  type SourceCandidate,
  type SourceRegistryEntry,
  type V4Mode,
} from "./lead-generation-v4-types.ts"

export const USAGE_BUDGET = 1000
export const RATE_LIMIT_WINDOW_MS = 15 * 60_000
export const RATE_LIMIT_MAX = 5

const DEMO_ROWS: Array<Partial<PropertyLead> & { propertyId: string; address: string; city: string; county: string; state: string; zip: string; ownerName: string; propertyType: string }> = [
  { propertyId: "demo:PA-001", parcelId: "DEMO-PA-001", address: "100 Example Avenue", city: "Philadelphia", county: "Philadelphia", state: "PA", zip: "19103", ownerName: "Example Holdings LLC", propertyType: "single_family", assessedValue: 185000, estimatedMarketValue: 185000, bedrooms: 3, bathrooms: 2, squareFeet: 1400, yearBuilt: 1925, lastSaleDate: "2024-02-01", lastSalePrice: 176000 },
  { propertyId: "demo:PA-002", parcelId: "DEMO-PA-002", address: "200 Sample Street", city: "Philadelphia", county: "Philadelphia", state: "PA", zip: "19104", ownerName: "Sample Properties Inc", propertyType: "commercial", assessedValue: 312000, estimatedMarketValue: 312000, lastSaleDate: "2023-11-10", lastSalePrice: 298000 },
  { propertyId: "demo:PA-003", parcelId: "DEMO-PA-003", address: "300 Test Road", city: "Philadelphia", county: "Philadelphia", state: "PA", zip: "19107", ownerName: "Test Land LLC", propertyType: "vacant_land", assessedValue: 60000, estimatedMarketValue: 60000 },
  { propertyId: "demo:PA-002", parcelId: "DEMO-PA-002", address: "200 Sample Street", city: "Philadelphia", county: "Philadelphia", state: "PA", zip: "19104", ownerName: "Sample Properties Inc", propertyType: "commercial", assessedValue: 312000 },
  { propertyId: "demo:PA-004", parcelId: "DEMO-PA-004", address: "", city: "Philadelphia", county: "Philadelphia", state: "PA", zip: "19103", ownerName: "Incomplete LLC", propertyType: "condo" },
  { propertyId: "demo:NY-001", parcelId: "DEMO-NY-001", address: "10 Demo Plaza", city: "New York", county: "New York", state: "NY", zip: "10001", ownerName: "Hudson Demo LLC", propertyType: "multi_family", assessedValue: 890000, estimatedMarketValue: 910000, bedrooms: 8, bathrooms: 6, squareFeet: 4200, yearBuilt: 1968 },
  { propertyId: "demo:TX-001", parcelId: "DEMO-TX-001", address: "50 Fixture Lane", city: "Houston", county: "Harris", state: "TX", zip: "77002", ownerName: "Bayou Sample Inc", propertyType: "townhouse", assessedValue: 245000, estimatedMarketValue: 250000, listingPrice: 259000, listingStatus: "Active", daysOnMarket: 18 },
]

export function emptyFilters(): SearchFilters {
  return { bedroomsMin: null, bathroomsMin: null, sqftMin: null, sqftMax: null, yearBuiltMin: null, yearBuiltMax: null, lastSaleAfter: null, listingStatus: null, daysOnMarketMax: null, entityOwnership: true, minValue: null, maxValue: null }
}

export function defaultSearch(): SearchConfig {
  return { states: ["PA"], market: "Philadelphia", city: "Philadelphia", county: "Philadelphia", zips: ["19103"], propertyTypes: ["all"], filters: emptyFilters(), limit: 50, sourceIds: ["synthetic_demo"] }
}

export function requestedFilterNames(search: SearchConfig) {
  const names: string[] = []
  if (search.states.length) names.push("state")
  if (search.market) names.push("market")
  if (search.city) names.push("city")
  if (search.county) names.push("county")
  if (search.zips.length) names.push("zip")
  if (search.propertyTypes.length && !search.propertyTypes.includes("all")) names.push("propertyType")
  const f = search.filters
  if (f.minValue != null) names.push("minValue")
  if (f.maxValue != null) names.push("maxValue")
  if (f.bedroomsMin != null) names.push("bedrooms")
  if (f.bathroomsMin != null) names.push("bathrooms")
  if (f.sqftMin != null || f.sqftMax != null) names.push("squareFeet")
  if (f.yearBuiltMin != null || f.yearBuiltMax != null) names.push("yearBuilt")
  if (f.lastSaleAfter) names.push("lastSaleDate")
  if (f.listingStatus) names.push("listingStatus")
  if (f.daysOnMarketMax != null) names.push("daysOnMarket")
  if (f.entityOwnership != null) names.push("entityOwnership")
  return names
}

export function validateSearch(search: SearchConfig, budget = USAGE_BUDGET) {
  if (!search.states.length || search.states.some((state) => !isUsState(state))) return "Select one or more of the 50 US states."
  if (search.zips.some((zip) => !/^\d{5}$/.test(zip))) return "Each ZIP code must be five digits."
  if (!Number.isInteger(search.limit) || search.limit < 1 || search.limit > budget) return `Requested leads must be between 1 and the usage budget of ${budget}.`
  if (search.propertyTypes.some((type) => !PROPERTY_TYPES.includes(type))) return "A property type is not supported."
  if (search.filters.minValue != null && search.filters.maxValue != null && search.filters.minValue > search.filters.maxValue) return "Minimum value cannot exceed maximum value."
  if (!search.sourceIds.length) return "Select at least one data source."
  return null
}

export function validateMode(mode: string): mode is V4Mode {
  return mode === "health" || mode === "demo" || mode === "discover_sources" || mode === "generate"
}

export function validateRequestId(requestId: string) {
  return /^[A-Za-z0-9._:-]{1,120}$/.test(requestId)
}

export function safeDownloadName(requestId: string) {
  const cleaned = requestId.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "")
  return `reva-property-leads-${cleaned || "export"}.csv`
}

export function usesOnlySyntheticSource(sourceIds: string[]) {
  return sourceIds.length > 0 && sourceIds.every((id) => id === "synthetic_demo")
}

function entityOwner(name: string | null) {
  return Boolean(name && /(^|[^A-Z0-9])(LLC|INC|CORP|CORPORATION|LLP|LTD|LP)([^A-Z0-9]|$)/i.test(name))
}

function missingFields(row: PropertyLead) {
  return ["address", "city", "state", "zip", "ownerName", "propertyType"].filter((key) => !row[key as keyof PropertyLead])
}

function scoreLead(row: PropertyLead, search: SearchConfig) {
  let points = 0
  let weight = 0
  const add = (ok: boolean | null, value: number) => {
    weight += value
    if (ok) points += value
  }
  add(search.states.includes(row.state ?? ""), 25)
  add(!search.city || row.city === search.city, 15)
  add(!search.county || row.county === search.county, 15)
  add(!search.zips.length || search.zips.includes(row.zip ?? ""), 15)
  add(search.propertyTypes.includes("all") || search.propertyTypes.includes((row.propertyType ?? "") as PropertyTypeFilter), 15)
  const value = row.estimatedMarketValue ?? row.assessedValue
  add(search.filters.minValue == null || (value != null && value >= search.filters.minValue), 8)
  add(search.filters.maxValue == null || (value != null && value <= search.filters.maxValue), 7)
  return weight ? Math.round((points / weight) * 100) : null
}

function matches(row: PropertyLead, search: SearchConfig, supported: Set<string>) {
  if (supported.has("state") && row.state && !search.states.includes(row.state)) return false
  if (supported.has("city") && search.city && row.city && row.city !== search.city) return false
  if (supported.has("county") && search.county && row.county && row.county !== search.county) return false
  if (supported.has("zip") && search.zips.length && row.zip && !search.zips.includes(row.zip)) return false
  if (supported.has("propertyType") && !search.propertyTypes.includes("all") && row.propertyType && !search.propertyTypes.includes(row.propertyType as PropertyTypeFilter)) return false
  const value = row.estimatedMarketValue ?? row.assessedValue
  if (supported.has("minValue") && search.filters.minValue != null && (value == null || value < search.filters.minValue)) return false
  if (supported.has("maxValue") && search.filters.maxValue != null && (value == null || value > search.filters.maxValue)) return false
  if (supported.has("bedrooms") && search.filters.bedroomsMin != null && (row.bedrooms == null || row.bedrooms < search.filters.bedroomsMin)) return false
  if (supported.has("bathrooms") && search.filters.bathroomsMin != null && (row.bathrooms == null || row.bathrooms < search.filters.bathroomsMin)) return false
  if (supported.has("entityOwnership") && search.filters.entityOwnership && !entityOwner(row.ownerName)) return false
  return true
}

export function csvEscape(value: unknown) {
  let text = value == null ? "" : String(value)
  if (/^[=+\-@\t\r\n]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export function leadsToCsv(leads: PropertyLead[]) {
  const columns = ["propertyId", "parcelId", "address", "city", "county", "state", "zip", "ownerName", "propertyType", "bedrooms", "bathrooms", "squareFeet", "yearBuilt", "lastSaleDate", "lastSalePrice", "assessedValue", "estimatedMarketValue", "listingPrice", "listingStatus", "daysOnMarket", "source", "sourceUrl", "retrievedAt", "matchScore", "verificationStatus", "reviewStatus", "isDemo"]
  return `${columns.join(",")}\r\n${leads.map((row) => columns.map((column) => csvEscape(row[column as keyof PropertyLead])).join(",")).join("\r\n")}${leads.length ? "\r\n" : ""}`
}

export function emptyProgress(): JobProgress {
  return { sourcesChecked: [], retrieved: 0, processed: 0, duplicatesRemoved: 0, incomplete: 0, qualified: 0, failedSources: [], durationMs: 0 }
}

export function runMockDiscovery(search: SearchConfig, registry: SourceRegistryEntry[]): { candidates: SourceCandidate[]; failedSources: string[] } {
  const firecrawl = registry.find((row) => row.id === "firecrawl")
  if (!firecrawl || firecrawl.credentialStatus !== "configured") {
    return {
      candidates: [{ title: `${search.county || search.city || search.states[0]} official property records`, url: "https://example.invalid/official-source-candidate", approvalStatus: "unverified_candidate" }],
      failedSources: [],
    }
  }
  return { candidates: [], failedSources: ["firecrawl"] }
}

export function runMockSearch(search: SearchConfig, registry: SourceRegistryEntry[], now: string) {
  const selected = registry.filter((row) => search.sourceIds.includes(row.id))
  const unsupported = unsupportedFilters(requestedFilterNames(search), selected.filter((row) => row.status === "enabled" || row.id === "synthetic_demo"))
  const locations = resolveSearchLocations(search)
  const enabled = selected.filter((row) => row.id === "synthetic_demo" || (row.status === "enabled" && row.reuseApproval === "approved"))
  const blocked = selected.filter((row) => !enabled.includes(row)).map((row) => row.id)
  const supported = new Set(enabled.flatMap((row) => row.supportedFilters))
  const seen = new Set<string>()
  const leads: PropertyLead[] = []
  let duplicates = 0
  let incomplete = 0
  if (!enabled.length) {
    return {
      leads,
      unsupportedFilters: unsupported,
      resolvedZips: locations.resolved,
      blockedSources: blocked,
      progress: {
        sourcesChecked: [],
        retrieved: 0,
        processed: 0,
        duplicatesRemoved: 0,
        incomplete: 0,
        qualified: 0,
        failedSources: blocked,
        durationMs: 0,
      } satisfies JobProgress,
    }
  }
  for (const raw of DEMO_ROWS) {
    const lead: PropertyLead = {
      propertyId: raw.propertyId,
      parcelId: raw.parcelId ?? null,
      address: raw.address || null,
      city: raw.city || null,
      county: raw.county || null,
      state: raw.state || null,
      zip: raw.zip || null,
      ownerName: raw.ownerName || null,
      propertyType: raw.propertyType || null,
      bedrooms: raw.bedrooms ?? null,
      bathrooms: raw.bathrooms ?? null,
      squareFeet: raw.squareFeet ?? null,
      yearBuilt: raw.yearBuilt ?? null,
      lastSaleDate: raw.lastSaleDate ?? null,
      lastSalePrice: raw.lastSalePrice ?? null,
      assessedValue: raw.assessedValue ?? null,
      estimatedMarketValue: raw.estimatedMarketValue ?? null,
      listingPrice: raw.listingPrice ?? null,
      listingStatus: raw.listingStatus ?? null,
      daysOnMarket: raw.daysOnMarket ?? null,
      source: "Synthetic demonstration dataset",
      sourceUrl: null,
      retrievedAt: now,
      matchScore: null,
      verificationStatus: "synthetic",
      reviewStatus: "pending",
      isDemo: true,
      missing: [],
    }
    lead.missing = missingFields(lead)
    if (lead.missing.length) {
      incomplete += 1
      continue
    }
    if (seen.has(lead.propertyId)) {
      duplicates += 1
      continue
    }
    seen.add(lead.propertyId)
    if (!matches(lead, search, supported)) continue
    lead.matchScore = scoreLead(lead, search)
    leads.push(lead)
    if (leads.length >= search.limit) break
  }
  return {
    leads,
    unsupportedFilters: unsupported,
    resolvedZips: locations.resolved,
    blockedSources: blocked,
    progress: {
      sourcesChecked: enabled.map((row) => row.id),
      retrieved: DEMO_ROWS.length,
      processed: DEMO_ROWS.length,
      duplicatesRemoved: duplicates,
      incomplete,
      qualified: leads.length,
      failedSources: blocked,
      durationMs: 0,
    } satisfies JobProgress,
  }
}

export function rateLimited(jobs: GenerationJob[], clientId: string, now = Date.now()) {
  return jobs.filter((job) => job.clientId === clientId && now - Date.parse(job.createdAt) < RATE_LIMIT_WINDOW_MS).length >= RATE_LIMIT_MAX
}

export function canHandoff(lead: PropertyLead) {
  if (lead.isDemo) return "Demo records cannot be imported as real leads."
  if (lead.reviewStatus !== "approved") return "Only approved staging records can enter Lead Management."
  return "Unknown contact permission is not approval to add this record to Lead Management."
}

export { defaultSourceRegistry, LEAD_LIMITS }
