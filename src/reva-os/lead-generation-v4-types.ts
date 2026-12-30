export const US_STATES = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD",
  "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC",
  "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
] as const

export type UsState = (typeof US_STATES)[number]

export const PROPERTY_TYPES = [
  "single_family",
  "multi_family",
  "condo",
  "townhouse",
  "commercial",
  "vacant_land",
  "all",
] as const

export type PropertyTypeFilter = (typeof PROPERTY_TYPES)[number]

export const LEAD_LIMITS = [50, 100, 250, 500, 1000] as const

export type V4Mode = "health" | "demo" | "discover_sources" | "generate"
export type V4JobStatus = "queued" | "running" | "completed" | "failed" | "cancelled"
export type SourceAccess = "mock" | "webhook" | "api" | "manual" | "unavailable"
export type CredentialStatus = "not_configured" | "configured" | "not_required"
export type ReuseApproval = "approved" | "pending" | "denied" | "not_applicable"
export type SourceEnablement = "enabled" | "disabled" | "pending_approval"

export type SearchFilters = {
  bedroomsMin: number | null
  bathroomsMin: number | null
  sqftMin: number | null
  sqftMax: number | null
  yearBuiltMin: number | null
  yearBuiltMax: number | null
  lastSaleAfter: string | null
  listingStatus: string | null
  daysOnMarketMax: number | null
  entityOwnership: boolean | null
  minValue: number | null
  maxValue: number | null
}

export type SearchConfig = {
  states: string[]
  market: string
  city: string
  county: string
  zips: string[]
  propertyTypes: PropertyTypeFilter[]
  filters: SearchFilters
  limit: number
  sourceIds: string[]
}

export type ResolvedLocation = {
  zip: string
  state: string | null
  county: string | null
  city: string | null
  market: string | null
  resolved: boolean
  note: string
}

export type SourceRegistryEntry = {
  id: string
  name: string
  website: string
  state: string | null
  county: string | null
  dataAvailability: string
  supportedFilters: string[]
  accessMethod: SourceAccess
  credentialStatus: CredentialStatus
  reuseApproval: ReuseApproval
  lastSuccessAt: string | null
  reliability: "unverified" | "demo" | "approved"
  status: SourceEnablement
  future: boolean
  notes: string
}

export type PropertyLead = {
  propertyId: string
  parcelId: string | null
  address: string | null
  city: string | null
  county: string | null
  state: string | null
  zip: string | null
  ownerName: string | null
  propertyType: string | null
  bedrooms: number | null
  bathrooms: number | null
  squareFeet: number | null
  yearBuilt: number | null
  lastSaleDate: string | null
  lastSalePrice: number | null
  assessedValue: number | null
  estimatedMarketValue: number | null
  listingPrice: number | null
  listingStatus: string | null
  daysOnMarket: number | null
  source: string
  sourceUrl: string | null
  retrievedAt: string
  matchScore: number | null
  verificationStatus: "unverified" | "synthetic" | "review_required"
  reviewStatus: "pending" | "approved" | "rejected"
  isDemo: boolean
  missing: string[]
}

export type SourceCandidate = {
  title: string
  url: string
  approvalStatus: "unverified_candidate"
}

export type JobProgress = {
  sourcesChecked: string[]
  retrieved: number
  processed: number
  duplicatesRemoved: number
  incomplete: number
  qualified: number
  failedSources: string[]
  durationMs: number
}

export type GenerationJob = {
  id: string
  requestId: string
  clientId: string
  campaignId: string
  actorUserId: string
  actorRole: string | null
  mode: V4Mode
  status: V4JobStatus
  search: SearchConfig
  createdAt: string
  updatedAt: string
  error: string | null
  progress: JobProgress
  unsupportedFilters: string[]
  resolvedZips: ResolvedLocation[]
  leads: PropertyLead[]
  candidates: SourceCandidate[]
  csvFile: string | null
  apiUsage: { provider: string; units: number; paid: boolean }[]
  isDemo: boolean
  externalCalls: 0
}

export type GenerationStore = {
  jobs: GenerationJob[]
  registry: SourceRegistryEntry[]
  requestIndex: Record<string, string>
}
