import { parseCsv } from "./lead-enrichment-core.ts"
import { completeBusinessRules, normalizeKey, outreachAllowed } from "./lead-model.ts"
import { publishedWorkspaceConfig } from "./workspace-config.ts"
import type {
  BusinessRules,
  DatasetImport,
  DiscoverySchedule,
  LeadSource,
  OsState,
  ScoringWeights,
} from "./types.ts"
import type { DiscoveryInput, scoreOpportunity } from "./lead-generation-core.ts"

function duplicateCandidates(records: DiscoveryInput[], record: DiscoveryInput) {
  return records
    .filter((other) => other.id !== record.id && other.clientId === record.clientId)
    .filter((other) => (
      (record.address && normalizeKey(other.address) === normalizeKey(record.address) && normalizeKey(other.city) === normalizeKey(record.city))
      || (record.phone && other.phone && record.phone === other.phone)
      || (record.ownerName && normalizeKey(other.ownerName) === normalizeKey(record.ownerName) && record.address && normalizeKey(other.address) === normalizeKey(record.address))
    ))
    .map((other) => other.id)
}

export const CANONICAL_IMPORT_FIELDS = [
  "sourceRecordId",
  "ownerName",
  "phone",
  "email",
  "address",
  "city",
  "state",
  "zip",
  "county",
  "propertyType",
  "estimatedValue",
  "estimatedEquityPercent",
  "ownershipYears",
  "condition",
  "listingStatus",
  "permission",
] as const

export type CanonicalImportField = (typeof CANONICAL_IMPORT_FIELDS)[number]

export type QualificationConfig = {
  version: number | null
  origin: "current" | "published_snapshot" | "never_published" | "none"
  status: string
  rules: BusinessRules | null
  errors: string[]
}

const FIELD_ALIASES: Record<CanonicalImportField, string[]> = {
  sourceRecordId: ["sourcerecordid", "leadid", "id", "parcel", "apn", "pin"],
  ownerName: ["ownername", "owner", "name", "seller", "owner1"],
  phone: ["phone", "phonenumber", "mobile"],
  email: ["email", "emailaddress"],
  address: ["address", "propertyaddress", "siteaddress", "location"],
  city: ["city", "propertycity"],
  state: ["state", "propertystate"],
  zip: ["zip", "zipcode", "postalcode"],
  county: ["county"],
  propertyType: ["propertytype", "type", "landuse"],
  estimatedValue: ["estimatedvalue", "value", "marketvalue", "askingprice"],
  estimatedEquityPercent: ["estimatedequitypercent", "equity", "equitypercent"],
  ownershipYears: ["ownershipyears", "tenure", "yearsowned"],
  condition: ["condition", "propertycondition"],
  listingStatus: ["listingstatus", "status"],
  permission: ["permission", "contactpermission"],
}

function text(value: unknown) {
  return value == null ? "" : String(value).trim()
}

function numberOrNull(value: unknown) {
  if (value == null || value === "") return null
  const parsed = Number(String(value).replace(/[$,%\s]/g, ""))
  return Number.isFinite(parsed) ? parsed : null
}

export function validateBusinessRulesForQualification(rules: BusinessRules) {
  const errors: string[] = []
  if (rules.minValue != null && rules.maxValue != null && rules.minValue > rules.maxValue) {
    errors.push("Published minimum estimated value cannot exceed the maximum.")
  }
  if (rules.minEquityPercent != null && (rules.minEquityPercent < 0 || rules.minEquityPercent > 100)) {
    errors.push("Equity requirement must be between 0 and 100.")
  }
  if (rules.minOwnershipYears != null && rules.minOwnershipYears < 0) {
    errors.push("Ownership duration cannot be negative.")
  }
  const weights = rules.scoringWeights
  const total = weights.geographic + weights.propertyType + weights.estimatedValue + weights.estimatedEquity + weights.ownershipDuration
  if (total !== 100) errors.push("Published scoring weights must add up to 100.")
  if (Object.values(weights).some((value) => value < 0)) errors.push("Published scoring weights cannot be negative.")
  return errors
}

export function applicableQualificationConfig(state: OsState, clientId: string): QualificationConfig {
  const current = state.workspaceConfigs.find((row) => row.clientId === clientId) ?? null
  if (!current) return { version: null, origin: "none", status: "Missing", rules: null, errors: ["No workspace configuration is available."] }
  const applicable = publishedWorkspaceConfig(state, clientId)
  if (!applicable) return { version: null, origin: "none", status: current.status, rules: null, errors: ["No applicable workspace business rules are available."] }
  const origin = current.status === "Published"
    ? "current"
    : current.publishedVersion != null
      ? "published_snapshot"
      : "never_published"
  const rules = completeBusinessRules(applicable.businessRules)
  return {
    version: applicable.version,
    origin,
    status: applicable.status,
    rules,
    errors: validateBusinessRulesForQualification(rules),
  }
}

function includesLoose(list: string[], value: string) {
  if (!list.length) return true
  const key = normalizeKey(value)
  return list.some((item) => normalizeKey(item) === key)
}

export function qualifyWithBusinessRules(record: DiscoveryInput, campaignScore: ReturnType<typeof scoreOpportunity>, config: QualificationConfig) {
  const explanation: string[] = []
  if (!config.rules || config.origin === "none") {
    explanation.push("No applicable workspace business rules were available. Campaign criteria were used.")
    return { match: campaignScore.match, missing: campaignScore.missing, explanation, failed: false }
  }
  if (config.errors.length) {
    explanation.push(`Business-rule version ${config.version} is invalid: ${config.errors.join(" ")}`)
    return { match: "review" as const, missing: campaignScore.missing, explanation, failed: true }
  }
  const rules = config.rules
  explanation.push(`Evaluated workspace business-rule version ${config.version} from the ${config.origin.replace("_", " ")} configuration.`)
  const missing = [...campaignScore.missing]
  let failed = campaignScore.match === "nonmatching"
  let review = campaignScore.match === "review"

  if (rules.acceptedMarkets.length) {
    const marketValue = record.city || record.county || record.state
    if (!marketValue) {
      missing.push("market")
      review = true
      explanation.push("Target market is missing, so the workspace market rule needs review.")
    } else if (!includesLoose(rules.acceptedMarkets, record.city) && !includesLoose(rules.acceptedMarkets, record.county) && !includesLoose(rules.acceptedMarkets, `${record.city} ${record.state}`)) {
      failed = true
      explanation.push(`Market ${marketValue} is outside published accepted markets: ${rules.acceptedMarkets.join(", ")}.`)
    } else {
      explanation.push(`Market ${marketValue} matches published accepted markets.`)
    }
  }

  if (rules.propertyTypes.length) {
    if (!record.propertyType) {
      missing.push("propertyType")
      review = true
      explanation.push("Property type is missing, so the workspace property-type rule needs review.")
    } else if (!includesLoose(rules.propertyTypes, record.propertyType)) {
      failed = true
      explanation.push(`Property type ${record.propertyType} is outside published property types: ${rules.propertyTypes.join(", ")}.`)
    } else {
      explanation.push(`Property type ${record.propertyType} matches published property types.`)
    }
  }

  const checks: Array<[string, number | null, number | null, number | null, string]> = [
    ["estimatedValue", record.estimatedValue, rules.minValue, rules.maxValue, "value range"],
    ["estimatedEquity", record.estimatedEquityPercent, rules.minEquityPercent, null, "equity requirement"],
    ["ownershipYears", record.ownershipYears, rules.minOwnershipYears, null, "ownership duration"],
  ]
  for (const [field, value, min, max, label] of checks) {
    if (min == null && max == null) continue
    if (value == null) {
      missing.push(field)
      review = true
      explanation.push(`${label} cannot be confirmed because ${field} is missing.`)
    } else if ((min != null && value < min) || (max != null && value > max)) {
      failed = true
      explanation.push(`${field} ${value} failed the published ${label}.`)
    } else {
      explanation.push(`${field} ${value} meets the published ${label}.`)
    }
  }

  const excluded = [...rules.exclusions, ...rules.rejectionConditions].some((rule) => {
    const key = normalizeKey(rule)
    if (!key) return false
    if (key.includes("outside accepted market")) return false
    if (key.includes("permission denied")) return false
    return [record.address, record.city, record.propertyType, record.listingStatus ?? ""].some((value) => normalizeKey(value).includes(key))
  })
  if (excluded) {
    failed = true
    explanation.push("The record matched a published exclusion or rejection condition.")
  }

  for (const field of rules.requiredLeadFields) {
    const key = normalizeKey(field).replace(/\s+/g, "")
    const present = key === "address" ? record.address
      : key === "seller" || key === "owner" || key === "ownername" ? record.ownerName
      : key === "source" ? record.id
      : key === "permission" ? record.permission
      : key === "city" ? record.city
      : "present"
    if (!present) {
      missing.push(field)
      review = true
      explanation.push(`Required lead field ${field} is missing.`)
    }
  }

  if (!outreachAllowed(record.permission, record.restrictions) && record.permission !== "denied") {
    explanation.push("Contact permission is unknown or restricted. Missing permission is not outreach approval.")
  }
  if (campaignScore.match === "matching" && !failed && !review) explanation.push("Campaign criteria and published business rules both matched.")
  if (campaignScore.match === "nonmatching") explanation.push("Campaign criteria did not match.")

  let match = campaignScore.match
  if (review || missing.length > campaignScore.missing.length) match = "review"
  else if (failed) match = "nonmatching"
  return { match, missing: [...new Set(missing)], explanation, failed }
}

export function sanitizeDatasetFileName(fileName: string) {
  const base = fileName.replace(/\\/g, "/").split("/").pop()?.trim() ?? ""
  const cleaned = base.replace(/[^\w.\- ()]/g, "_").slice(0, 120)
  return cleaned || "dataset.csv"
}

export function validateDatasetUpload(fileName: string, content: string) {
  const safe = sanitizeDatasetFileName(fileName)
  if (!/\.(csv|txt)$/i.test(safe) && content.includes("\0")) return "Uploaded dataset contents must be treated as untrusted text or a parsed workbook."
  if (content.length > 2_000_000) return "The dataset is larger than the 2 MB local import limit."
  if (/\.(exe|js|mjs|html|htm|bat|cmd|ps1)$/i.test(safe)) return "Executable or script files are not accepted."
  return null
}

export function defaultFieldMapping(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {}
  for (const field of CANONICAL_IMPORT_FIELDS) {
    const found = headers.find((header) => FIELD_ALIASES[field].includes(normalizeKey(header).replace(/\s+/g, "")))
    if (found) mapping[field] = found
  }
  return mapping
}

export function parseDatasetRows(input: { csvText?: string; rows?: Record<string, string>[] }) {
  if (input.rows?.length) {
    const headers = [...new Set(input.rows.flatMap((row) => Object.keys(row)))]
    return { headers, rows: input.rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, text(value)]))) }
  }
  if (!input.csvText?.trim()) throw new Error("A CSV or mapped workbook dataset is required.")
  const parsed = parseCsv(input.csvText)
  return {
    headers: Object.keys(parsed.records[0]?.fields ?? {}),
    rows: parsed.records.map((record) => Object.fromEntries(Object.entries(record.fields).map(([key, value]) => [key, text(value)]))),
  }
}

function mappedValue(row: Record<string, string>, mapping: Record<string, string>, field: CanonicalImportField) {
  const source = mapping[field]
  if (source && row[source] != null) return text(row[source])
  const alias = Object.keys(row).find((header) => FIELD_ALIASES[field].includes(normalizeKey(header).replace(/\s+/g, "")))
  return alias ? text(row[alias]) : ""
}

export function recordsFromMappedRows(rows: Record<string, string>[], mapping: Record<string, string>, clientId: string, sourceId: string): DiscoveryInput[] {
  return rows.map((row, index) => {
    const restrictions = /dnc|do not contact|restricted/.test(`${mappedValue(row, mapping, "permission")} ${row.restrictions ?? ""} ${row.notes ?? ""}`.toLowerCase()) ? ["Do not contact"] : []
    const permissionRaw = mappedValue(row, mapping, "permission").toLowerCase()
    const permission = restrictions.length || ["denied", "restricted", "dnc", "do not contact"].includes(permissionRaw)
      ? "denied" as const
      : ["approved", "yes", "permitted"].includes(permissionRaw)
        ? "approved" as const
        : "unknown" as const
    return {
      id: mappedValue(row, mapping, "sourceRecordId") || `${sourceId}-${index + 1}`,
      clientId,
      ownerName: mappedValue(row, mapping, "ownerName") || `Imported row ${index + 1}`,
      phone: mappedValue(row, mapping, "phone") || null,
      address: mappedValue(row, mapping, "address"),
      city: mappedValue(row, mapping, "city"),
      state: mappedValue(row, mapping, "state"),
      zip: mappedValue(row, mapping, "zip"),
      county: mappedValue(row, mapping, "county"),
      propertyType: mappedValue(row, mapping, "propertyType"),
      estimatedValue: numberOrNull(mappedValue(row, mapping, "estimatedValue")),
      estimatedEquityPercent: numberOrNull(mappedValue(row, mapping, "estimatedEquityPercent")),
      ownershipYears: numberOrNull(mappedValue(row, mapping, "ownershipYears")),
      condition: mappedValue(row, mapping, "condition") || null,
      absenteeOwner: null,
      vacant: null,
      listingStatus: mappedValue(row, mapping, "listingStatus") || null,
      permission,
      restrictions,
      original: { ...row, __sourceId: sourceId, __row: String(index + 1) },
    }
  })
}

export function previewPropertyDataset(input: {
  state: OsState
  clientId: string
  sourceId: string
  fileName: string
  csvText?: string
  rows?: Record<string, string>[]
  fieldMapping?: Record<string, string>
}) {
  const fileError = validateDatasetUpload(input.fileName, input.csvText ?? JSON.stringify(input.rows ?? []))
  if (fileError) throw new Error(fileError)
  const parsed = parseDatasetRows(input)
  const mapping = { ...defaultFieldMapping(parsed.headers), ...(input.fieldMapping ?? {}) }
  const records = recordsFromMappedRows(parsed.rows, mapping, input.clientId, input.sourceId)
  const existing = [
    ...input.state.opportunities.filter((row) => row.clientId === input.clientId).map((row) => ({
      id: row.sourceRecordId,
      clientId: row.clientId,
      ownerName: row.ownerName,
      phone: row.phone,
      address: row.address,
      city: row.city,
      state: row.state,
      zip: row.zip,
      county: row.county,
      propertyType: row.propertyType,
      estimatedValue: row.estimatedValue,
      estimatedEquityPercent: row.estimatedEquityPercent,
      ownershipYears: row.ownershipYears,
      condition: row.condition,
      absenteeOwner: row.absenteeOwner,
      vacant: row.vacant,
      listingStatus: row.listingStatus,
      permission: row.permission,
      restrictions: row.restrictions,
      original: row.original,
    })),
    ...records,
  ]
  const preview = records.map((record) => {
    const missing = [
      !record.address ? "address" : "",
      !record.ownerName ? "ownerName" : "",
      !record.city ? "city" : "",
      record.estimatedValue == null ? "estimatedValue" : "",
    ].filter(Boolean)
    const duplicates = duplicateCandidates(existing, record)
    return {
      sourceRecordId: record.id,
      ownerName: record.ownerName,
      address: record.address,
      permission: record.permission,
      missing,
      duplicateCandidateIds: duplicates,
      reviewRequired: missing.length > 0 || record.permission !== "approved" || duplicates.length > 0,
      outreachAuthorized: outreachAllowed(record.permission, record.restrictions),
      original: record.original,
    }
  })
  return {
    fileName: sanitizeDatasetFileName(input.fileName),
    headers: parsed.headers,
    fieldMapping: mapping,
    rowCount: records.length,
    reviewRequired: preview.filter((row) => row.reviewRequired).length,
    duplicates: preview.filter((row) => row.duplicateCandidateIds.length > 0).length,
    restrictedOrUnknown: preview.filter((row) => row.permission !== "approved").length,
    outreachAuthorized: 0,
    records: preview,
    untrusted: true as const,
  }
}

export function schedulePeriodKey(now: string, cadence: "daily" | "weekly") {
  const date = new Date(now)
  if (Number.isNaN(date.getTime())) return now.slice(0, 10)
  if (cadence === "daily") return date.toISOString().slice(0, 10)
  const day = date.getUTCDay()
  const mondayOffset = (day + 6) % 7
  const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - mondayOffset))
  return `week-${monday.toISOString().slice(0, 10)}`
}

export function completeDiscoverySchedule(row: Partial<DiscoverySchedule> & Pick<DiscoverySchedule, "id" | "clientId" | "campaignId" | "sourceId">): DiscoverySchedule {
  return {
    id: row.id,
    clientId: row.clientId,
    campaignId: row.campaignId,
    sourceId: row.sourceId,
    cadence: row.cadence === "weekly" ? "weekly" : "daily",
    enabled: Boolean(row.enabled),
    automaticExternalExecution: false,
    lastEvaluatedAt: row.lastEvaluatedAt ?? null,
    lastRunKey: row.lastRunKey ?? null,
    lastRunId: row.lastRunId ?? null,
    notes: row.notes || "Local schedule configuration only. This is not a continuously running production scheduler. Automatic external execution stays disabled.",
  }
}

export function emptyDatasetImport(): DatasetImport[] {
  return []
}

export function sourceAllowsLocalImport(source: LeadSource) {
  return ["csv", "xlsx", "crm_export", "referral", "inbound_form", "manual"].includes(source.kind) && source.enabled && source.state === "Mock"
}

export type { ScoringWeights }
