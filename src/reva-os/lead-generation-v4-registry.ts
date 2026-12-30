import type { CredentialStatus, SourceRegistryEntry } from "./lead-generation-v4-types.ts"

const ALL_FILTERS = ["state", "market", "city", "county", "zip", "propertyType", "minValue", "maxValue", "bedrooms", "bathrooms", "squareFeet", "yearBuilt", "lastSaleDate", "listingStatus", "daysOnMarket", "entityOwnership"]
const DEMO_FILTERS = ["state", "city", "county", "zip", "propertyType", "minValue", "maxValue", "entityOwnership"]
const OPA_FILTERS = ["state", "county", "zip", "minValue", "maxValue", "entityOwnership"]

export function defaultSourceRegistry(credentials: { firecrawl: boolean; rentcast: boolean; n8n: boolean }): SourceRegistryEntry[] {
  const firecrawl: CredentialStatus = credentials.firecrawl ? "configured" : "not_configured"
  const rentcast: CredentialStatus = credentials.rentcast ? "configured" : "not_configured"
  return [
    source("synthetic_demo", "Synthetic demonstration dataset", "", null, null, "Fictional local records only", DEMO_FILTERS, "mock", "not_required", "not_applicable", "demo", "enabled", false, "Demo records stay labeled synthetic and cannot be imported as live leads."),
    source("firecrawl", "Firecrawl source discovery", "https://www.firecrawl.dev", null, null, "Discovers candidate official sources. Does not retrieve property rows.", ["state", "county", "market"], "api", firecrawl, "pending", "unverified", "disabled", false, "Paid discovery stays off until approved. Candidates enter the approval queue."),
    source("rentcast", "RentCast API", "https://www.rentcast.io", null, null, "Licensed property API. Filter support is unverified in this local build.", ALL_FILTERS, "api", rentcast, "pending", "unverified", "disabled", false, "RentCast is not called during development."),
    source("county_assessor", "County assessor databases", "", null, null, "Requires an approved county connector.", OPA_FILTERS, "unavailable", "not_configured", "pending", "unverified", "disabled", false, "No county assessor connector is approved."),
    source("county_gis", "County GIS portals", "", null, null, "Requires an approved GIS connector.", ["state", "county"], "unavailable", "not_configured", "pending", "unverified", "disabled", false, "GIS portals are not scraped."),
    source("open_data", "Government open-data APIs", "https://opendataphilly.org", "PA", "Philadelphia", "Philadelphia OPA is the only V3 live source and remains disabled.", OPA_FILTERS, "api", "not_required", "pending", "unverified", "disabled", false, "Live Philadelphia retrieval stays disabled."),
    source("public_records", "Authorized public property records", "", null, null, "Only approved public records may be used.", OPA_FILTERS, "manual", "not_required", "pending", "unverified", "disabled", false, "Public records are not treated as verified ownership."),
    source("attom", "ATTOM", "https://www.attomdata.com", null, null, "Future licensed source.", ALL_FILTERS, "unavailable", "not_configured", "pending", "unverified", "disabled", true, "Future source. Not configured."),
    source("regrid", "Regrid", "https://regrid.com", null, null, "Future licensed source.", ALL_FILTERS, "unavailable", "not_configured", "pending", "unverified", "disabled", true, "Future source. Not configured."),
    source("mls", "Licensed MLS feeds", "", null, null, "Future licensed source.", ALL_FILTERS, "unavailable", "not_configured", "pending", "unverified", "disabled", true, "MLS access requires a licensed feed."),
    source("zillow", "Approved Zillow data", "https://www.zillow.com", null, null, "Future approved integration only.", ALL_FILTERS, "unavailable", "not_configured", "denied", "unverified", "disabled", true, "Zillow is not scraped."),
    source("redfin", "Approved Redfin data", "https://www.redfin.com", null, null, "Future approved integration only.", ALL_FILTERS, "unavailable", "not_configured", "denied", "unverified", "disabled", true, "Redfin is not scraped."),
  ]
}

function source(
  id: string,
  name: string,
  website: string,
  state: string | null,
  county: string | null,
  dataAvailability: string,
  supportedFilters: string[],
  accessMethod: SourceRegistryEntry["accessMethod"],
  credentialStatus: CredentialStatus,
  reuseApproval: SourceRegistryEntry["reuseApproval"],
  reliability: SourceRegistryEntry["reliability"],
  status: SourceRegistryEntry["status"],
  future: boolean,
  notes: string,
): SourceRegistryEntry {
  return { id, name, website, state, county, dataAvailability, supportedFilters, accessMethod, credentialStatus, reuseApproval, lastSuccessAt: null, reliability, status, future, notes }
}

export function unsupportedFilters(searchFilters: string[], sources: SourceRegistryEntry[]) {
  const supported = new Set(sources.flatMap((row) => row.supportedFilters))
  return searchFilters.filter((filter) => !supported.has(filter))
}
