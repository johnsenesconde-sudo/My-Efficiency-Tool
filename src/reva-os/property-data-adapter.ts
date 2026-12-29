import type { DiscoveryInput } from "./lead-generation-core.ts"

export type PropertyAdapterAuth = {
  kind: "none" | "api_key_header" | "query_token"
  configured: boolean
}

export type PropertyAdapterQuery = {
  clientId: string
  states?: string[]
  counties?: string[]
  cities?: string[]
  zips?: string[]
  page?: number
  pageSize?: number
  limit?: number
}

export type PropertyAdapterResult = {
  ok: boolean
  adapterId: string
  mode: "mock"
  records: DiscoveryInput[]
  page: number
  pageSize: number
  nextPage: number | null
  externalCalls: 0
  error: string | null
  usage: { requested: number; returned: number; limited: boolean }
}

export type PropertyDataAdapter = {
  id: string
  name: string
  auth: PropertyAdapterAuth
  liveEnabled: false
  search(query: PropertyAdapterQuery): PropertyAdapterResult
}

const MAX_PAGE_SIZE = 50
const MAX_LIMIT = 100

function clamp(value: number | undefined, fallback: number, max: number) {
  if (!Number.isFinite(value) || !value || value < 1) return fallback
  return Math.min(Math.floor(value), max)
}

function matchesGeo(record: DiscoveryInput, query: PropertyAdapterQuery) {
  if (query.states?.length && !query.states.some((item) => item.toLowerCase() === record.state.toLowerCase())) return false
  if (query.counties?.length && !query.counties.some((item) => item.toLowerCase() === record.county.toLowerCase())) return false
  if (query.cities?.length && !query.cities.some((item) => item.toLowerCase() === record.city.toLowerCase())) return false
  if (query.zips?.length && !query.zips.includes(record.zip)) return false
  return true
}

function mockRecord(clientId: string, index: number, city: string, state: string, zip: string, county: string): DiscoveryInput {
  return {
    id: `MOCK-${clientId.slice(0, 2).toUpperCase()}-${String(index).padStart(3, "0")}`,
    clientId,
    ownerName: `Mock Provider Owner ${index}`,
    phone: null,
    address: `${100 + index} Mock Provider Street`,
    city,
    state,
    zip,
    county,
    propertyType: "Single Family",
    estimatedValue: 180000 + index * 1000,
    estimatedEquityPercent: 35,
    ownershipYears: 8,
    condition: "Average",
    absenteeOwner: false,
    vacant: false,
    listingStatus: "Off Market",
    permission: "unknown",
    restrictions: [],
    original: {
      provider: "mock-property-adapter",
      recordId: `MOCK-${index}`,
      note: "Mocked adapter response. No external API was called.",
    },
  }
}

function validateResult(records: DiscoveryInput[]) {
  return records.every((row) => Boolean(row.id && row.clientId && row.address))
}

export function createMockPropertyAdapter(adapterId: string, name: string): PropertyDataAdapter {
  return {
    id: adapterId,
    name,
    auth: { kind: "none", configured: false },
    liveEnabled: false,
    search(query) {
      const page = clamp(query.page, 1, 1000)
      const pageSize = clamp(query.pageSize, 10, MAX_PAGE_SIZE)
      const limit = clamp(query.limit, pageSize, MAX_LIMIT)
      const city = query.cities?.[0] || (query.clientId === "northline" ? "Columbus" : "Philadelphia")
      const state = query.states?.[0] || (query.clientId === "northline" ? "OH" : "PA")
      const zip = query.zips?.[0] || (query.clientId === "northline" ? "43004" : "19103")
      const county = query.counties?.[0] || (query.clientId === "northline" ? "Franklin" : "Philadelphia")
      const pool = [1, 2, 3, 4, 5].map((index) => mockRecord(query.clientId, index, city, state, zip, county)).filter((row) => matchesGeo(row, query))
      const start = (page - 1) * pageSize
      const sliced = pool.slice(start, start + Math.min(pageSize, limit))
      if (!validateResult(sliced)) {
        return {
          ok: false,
          adapterId,
          mode: "mock",
          records: [],
          page,
          pageSize,
          nextPage: null,
          externalCalls: 0,
          error: "Mock adapter response failed validation.",
          usage: { requested: limit, returned: 0, limited: true },
        }
      }
      return {
        ok: true,
        adapterId,
        mode: "mock",
        records: sliced,
        page,
        pageSize,
        nextPage: start + sliced.length < pool.length ? page + 1 : null,
        externalCalls: 0,
        error: null,
        usage: { requested: limit, returned: sliced.length, limited: sliced.length < pool.length },
      }
    },
  }
}

export const MOCK_PROPERTY_ADAPTERS: Record<string, PropertyDataAdapter> = {
  "mock-attom": createMockPropertyAdapter("mock-attom", "Mock ATTOM-shaped adapter"),
  "mock-regrid": createMockPropertyAdapter("mock-regrid", "Mock Regrid-shaped adapter"),
  "mock-estated": createMockPropertyAdapter("mock-estated", "Mock Estated-shaped adapter"),
  "mock-county": createMockPropertyAdapter("mock-county", "Mock permitted county dataset adapter"),
}

export function runMockAdapter(adapterId: string, query: PropertyAdapterQuery): PropertyAdapterResult {
  const adapter = MOCK_PROPERTY_ADAPTERS[adapterId]
  if (!adapter) {
    return {
      ok: false,
      adapterId,
      mode: "mock",
      records: [],
      page: 1,
      pageSize: 0,
      nextPage: null,
      externalCalls: 0,
      error: "Unknown mock adapter. Live providers are not enabled.",
      usage: { requested: 0, returned: 0, limited: true },
    }
  }
  return adapter.search(query)
}

export function liveProviderDisabled(providerName: string) {
  return `${providerName} is not enabled. Live credentials, paid access, and external calls require separate owner approval.`
}
