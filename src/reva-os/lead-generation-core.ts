import { parseCsv } from "./lead-enrichment-core.ts"
import { SYNTHETIC_PROPERTY_DATASET, type SyntheticPropertyRecord } from "./lead-generation-fixtures.ts"
import { applicableQualificationConfig, qualifyWithBusinessRules } from "./lead-generation-v2.ts"
import { SCORE_VERSION, defaultProspectingCriteria, normalizeKey, outreachAllowed } from "./lead-model.ts"
import type {
  DiscoveryRun,
  Lead,
  LeadPermission,
  Opportunity,
  OpportunityMatch,
  OpportunityStatus,
  OsState,
  ProspectingCampaign,
  ProspectingCriteria,
  ScoreFactor,
} from "./types.ts"

export type DiscoveryInput = {
  id: string
  clientId: string
  ownerName: string
  phone: string | null
  address: string
  city: string
  state: string
  zip: string
  county: string
  propertyType: string
  estimatedValue: number | null
  estimatedEquityPercent: number | null
  ownershipYears: number | null
  condition: string | null
  absenteeOwner: boolean | null
  vacant: boolean | null
  listingStatus: string | null
  permission: LeadPermission
  restrictions: string[]
  original: Record<string, string>
}

function text(value: unknown) {
  return value == null ? "" : String(value).trim()
}

function numberOrNull(value: unknown) {
  if (value == null || value === "") return null
  const parsed = Number(String(value).replace(/[$,%\s]/g, ""))
  return Number.isFinite(parsed) ? parsed : null
}

function boolOrNull(value: unknown) {
  const raw = text(value).toLowerCase()
  if (!raw) return null
  if (["true", "yes", "1", "y"].includes(raw)) return true
  if (["false", "no", "0", "n"].includes(raw)) return false
  return null
}

function permissionOf(value: unknown, restrictions: string[]): LeadPermission {
  const raw = text(value).toLowerCase()
  if (restrictions.length || ["denied", "restricted", "dnc", "do not contact"].includes(raw)) return "denied"
  if (["approved", "yes", "permitted"].includes(raw)) return "approved"
  return "unknown"
}

export function validateProspectingCriteria(criteria: ProspectingCriteria) {
  const errors: string[] = []
  if (!criteria.states.length && !criteria.cities.length && !criteria.zips.length && !criteria.markets.length && !criteria.counties.length) {
    errors.push("Add at least one geographic criterion.")
  }
  if (criteria.minValue != null && criteria.maxValue != null && criteria.minValue > criteria.maxValue) {
    errors.push("Minimum estimated value cannot exceed the maximum.")
  }
  const weights = criteria.weights
  const total = weights.geographic + weights.propertyType + weights.estimatedValue + weights.estimatedEquity + weights.ownershipDuration
  if (total !== 100) errors.push("Scoring weights must add up to 100.")
  if (Object.values(weights).some((value) => value < 0)) errors.push("Scoring weights cannot be negative.")
  return errors
}

export function validateCampaignInput(input: { name: string; targetCount: number; sourceId: string; criteria: ProspectingCriteria }) {
  const errors = validateProspectingCriteria(input.criteria)
  if (!input.name.trim()) errors.push("Campaign name is required.")
  if (!Number.isFinite(input.targetCount) || input.targetCount < 1) errors.push("Target candidate count must be at least 1.")
  if (!input.sourceId.trim()) errors.push("An approved data source is required.")
  return errors
}

function includesLoose(list: string[], value: string) {
  if (!list.length) return true
  const key = normalizeKey(value)
  return list.some((item) => normalizeKey(item) === key)
}

function factor(name: string, sourceValue: string, weight: number, matched: boolean | null, explanation: string): ScoreFactor {
  const missing = matched == null
  return {
    factor: name,
    sourceValue,
    weight,
    points: missing || !matched ? 0 : weight,
    missing,
    explanation,
  }
}

export function scoreOpportunity(record: DiscoveryInput, criteria: ProspectingCriteria) {
  const missing: string[] = []
  const conflicts: string[] = []
  const geoConfigured = Boolean(criteria.states.length || criteria.cities.length || criteria.zips.length || criteria.counties.length || criteria.markets.length)
  const geoMissing = geoConfigured && (
    (criteria.states.length > 0 && !record.state)
    || (criteria.cities.length > 0 && !record.city)
    || (criteria.zips.length > 0 && !record.zip)
    || (criteria.counties.length > 0 && !record.county)
  )
  const geoMatch = !geoConfigured ? true : geoMissing ? null : (
    includesLoose(criteria.states, record.state)
    && includesLoose(criteria.cities, record.city)
    && includesLoose(criteria.zips, record.zip)
    && includesLoose(criteria.counties, record.county)
    && (criteria.markets.length === 0 || criteria.markets.some((market) => normalizeKey(record.city) === normalizeKey(market) || normalizeKey(record.state) === normalizeKey(market)))
  )
  if (geoMissing) missing.push("geography")
  if (record.city && record.county && normalizeKey(record.city) === "philadelphia" && normalizeKey(record.county) !== "philadelphia") {
    conflicts.push("City and county disagree.")
  }

  const typeMissing = criteria.propertyTypes.length > 0 && !record.propertyType
  const typeMatch = criteria.propertyTypes.length === 0 ? true : typeMissing ? null : includesLoose(criteria.propertyTypes, record.propertyType)
  if (typeMissing) missing.push("propertyType")

  const valueConfigured = criteria.minValue != null || criteria.maxValue != null
  const valueMissing = valueConfigured && record.estimatedValue == null
  const valueMatch = !valueConfigured ? true : valueMissing ? null : (
    (criteria.minValue == null || record.estimatedValue! >= criteria.minValue)
    && (criteria.maxValue == null || record.estimatedValue! <= criteria.maxValue)
  )
  if (valueMissing) missing.push("estimatedValue")

  const equityMissing = criteria.minEquityPercent != null && record.estimatedEquityPercent == null
  const equityMatch = criteria.minEquityPercent == null ? true : equityMissing ? null : record.estimatedEquityPercent! >= criteria.minEquityPercent
  if (equityMissing) missing.push("estimatedEquity")

  const tenureMissing = criteria.minOwnershipYears != null && record.ownershipYears == null
  const tenureMatch = criteria.minOwnershipYears == null ? true : tenureMissing ? null : record.ownershipYears! >= criteria.minOwnershipYears
  if (tenureMissing) missing.push("ownershipYears")

  if (criteria.listingStatus && !record.listingStatus) missing.push("listingStatus")
  if (criteria.propertyCondition && !record.condition) missing.push("propertyCondition")

  const listingMatch = !criteria.listingStatus ? true : !record.listingStatus ? null : normalizeKey(record.listingStatus) === normalizeKey(criteria.listingStatus)
  const conditionMatch = !criteria.propertyCondition ? true : !record.condition ? null : normalizeKey(record.condition) === normalizeKey(criteria.propertyCondition)
  const absenteeMatch = criteria.absenteeOwner == null ? true : record.absenteeOwner == null ? null : record.absenteeOwner === criteria.absenteeOwner
  const vacantMatch = criteria.vacant == null ? true : record.vacant == null ? null : record.vacant === criteria.vacant
  if (criteria.absenteeOwner != null && record.absenteeOwner == null) missing.push("absenteeOwner")
  if (criteria.vacant != null && record.vacant == null) missing.push("vacant")

  const excluded = criteria.exclusions.some((rule) => {
    const key = normalizeKey(rule)
    return [record.address, record.city, record.propertyType, record.listingStatus ?? ""].some((value) => normalizeKey(value).includes(key) && key)
  })

  const factors = [
    factor("geographic", [record.city, record.state, record.zip].filter(Boolean).join(", ") || "missing", criteria.weights.geographic, geoMatch, geoMatch == null ? "Geographic information is missing, so this is not a confirmed match." : geoMatch ? "Geography matches the published campaign criteria." : "Geography is outside the published campaign criteria."),
    factor("propertyType", record.propertyType || "missing", criteria.weights.propertyType, typeMatch, typeMatch == null ? "Property type is missing." : typeMatch ? "Property type matches." : "Property type does not match."),
    factor("estimatedValue", record.estimatedValue == null ? "missing" : String(record.estimatedValue), criteria.weights.estimatedValue, valueMatch, valueMatch == null ? "Estimated value is missing." : valueMatch ? "Estimated value is inside the published range." : "Estimated value is outside the published range."),
    factor("estimatedEquity", record.estimatedEquityPercent == null ? "missing" : String(record.estimatedEquityPercent), criteria.weights.estimatedEquity, equityMatch, equityMatch == null ? "Estimated equity is missing." : equityMatch ? "Estimated equity meets the published minimum." : "Estimated equity is below the published minimum."),
    factor("ownershipDuration", record.ownershipYears == null ? "missing" : String(record.ownershipYears), criteria.weights.ownershipDuration, tenureMatch, tenureMatch == null ? "Ownership duration is missing." : tenureMatch ? "Ownership duration meets the published minimum." : "Ownership duration is below the published minimum."),
  ]

  const extraFailed = listingMatch === false || conditionMatch === false || absenteeMatch === false || vacantMatch === false || excluded
  const extraMissing = listingMatch == null || conditionMatch == null || absenteeMatch == null || vacantMatch == null
  const score = factors.reduce((sum, row) => sum + row.points, 0)
  let match: OpportunityMatch = "matching"
  if (missing.length || extraMissing || conflicts.length) match = "review"
  else if (geoMatch === false || typeMatch === false || valueMatch === false || equityMatch === false || tenureMatch === false || extraFailed) match = "nonmatching"

  return {
    score,
    scoreVersion: SCORE_VERSION,
    factors,
    missing,
    conflicts,
    match,
    motivationInferred: false as const,
  }
}

export function duplicateCandidates(records: DiscoveryInput[], record: DiscoveryInput) {
  return records
    .filter((other) => other.id !== record.id && other.clientId === record.clientId)
    .filter((other) => (
      (record.address && normalizeKey(other.address) === normalizeKey(record.address) && normalizeKey(other.city) === normalizeKey(record.city))
      || (record.phone && other.phone && record.phone === other.phone)
      || (record.ownerName && normalizeKey(other.ownerName) === normalizeKey(record.ownerName) && record.address && normalizeKey(other.address) === normalizeKey(record.address))
    ))
    .map((other) => other.id)
}

function statusFor(record: DiscoveryInput, match: OpportunityMatch): OpportunityStatus {
  if (record.permission === "denied" || record.restrictions.length) return "Restricted"
  if (match === "review") return "Pending verification"
  if (match === "matching") return "Pending approval"
  return "Discovered"
}

export function recordsFromSynthetic(clientId: string): DiscoveryInput[] {
  return SYNTHETIC_PROPERTY_DATASET.filter((row) => row.clientId === clientId).map(fromSynthetic)
}

function fromSynthetic(row: SyntheticPropertyRecord): DiscoveryInput {
  return {
    id: row.id,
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
    original: Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value == null ? "" : String(value)])),
  }
}

export function recordsFromLeads(leads: Lead[], clientId: string): DiscoveryInput[] {
  return leads.filter((lead) => lead.clientId === clientId).map((lead) => ({
    id: lead.id,
    clientId: lead.clientId,
    ownerName: lead.seller,
    phone: null,
    address: lead.address,
    city: lead.address.split(",")[1]?.trim() ?? "",
    state: "",
    zip: "",
    county: "",
    propertyType: "",
    estimatedValue: lead.askingPrice,
    estimatedEquityPercent: null,
    ownershipYears: null,
    condition: lead.propertyCondition,
    absenteeOwner: null,
    vacant: null,
    listingStatus: null,
    permission: lead.permission,
    restrictions: lead.contactRestrictions,
    original: { leadId: lead.id, seller: lead.seller, address: lead.address, source: lead.source },
  }))
}

export function recordsFromCsv(csvText: string, clientId: string): DiscoveryInput[] {
  const parsed = parseCsv(csvText)
  return parsed.records.map((record, index) => {
    const raw = Object.fromEntries(Object.entries(record.fields).map(([key, value]) => [normalizeKey(key).replace(/\s+/g, ""), String(value ?? "")]))
    const restrictions = /dnc|do not contact|restricted/.test(`${raw.restrictions ?? ""} ${raw.dnc ?? ""} ${raw.notes ?? ""}`.toLowerCase()) ? ["Do not contact"] : []
    return {
      id: raw.leadid || raw.id || `CSV-${index + 1}`,
      clientId,
      ownerName: raw.ownername || raw.owner || raw.name || raw.seller || `CSV row ${index + 1}`,
      phone: raw.phone || null,
      address: raw.address || raw.propertyaddress || "",
      city: raw.city || "",
      state: raw.state || "",
      zip: raw.zip || raw.zipcode || "",
      county: raw.county || "",
      propertyType: raw.propertytype || raw.type || "",
      estimatedValue: numberOrNull(raw.estimatedvalue || raw.value),
      estimatedEquityPercent: numberOrNull(raw.estimatedequitypercent || raw.equity),
      ownershipYears: numberOrNull(raw.ownershipyears || raw.tenure),
      condition: raw.condition || null,
      absenteeOwner: boolOrNull(raw.absenteeowner || raw.absentee),
      vacant: boolOrNull(raw.vacant),
      listingStatus: raw.listingstatus || null,
      permission: permissionOf(raw.permission || raw.contactpermission, restrictions),
      restrictions,
      original: raw,
    }
  })
}

export function publishedCriteria(campaign: ProspectingCampaign) {
  const published = [...campaign.versions].reverse().find((row) => row.status === "Published")
  return published?.criteria ?? (campaign.status === "Published" ? campaign.criteria : null)
}

export function discoverOpportunities(input: {
  state: OsState
  campaign: ProspectingCampaign
  records: DiscoveryInput[]
  runId: string
  sourceId: string
  now: string
}) {
  const criteria = publishedCriteria(input.campaign)
  if (!criteria) throw new Error("Discovery requires published client-approved criteria.")
  const qualification = applicableQualificationConfig(input.state, input.campaign.clientId)
  if (qualification.errors.length) throw new Error(`Published business rules are invalid: ${qualification.errors.join(" ")}`)
  const scoped = input.records.filter((row) => row.clientId === input.campaign.clientId)
  const opportunities: Opportunity[] = scoped.map((record) => {
    const scored = scoreOpportunity(record, criteria)
    const qualified = qualifyWithBusinessRules(record, scored, qualification)
    const duplicates = duplicateCandidates(scoped, record)
    return {
      id: `OPP-${input.runId.slice(-6)}-${record.id}`,
      clientId: record.clientId,
      campaignId: input.campaign.id,
      runId: input.runId,
      sourceId: input.sourceId,
      sourceRecordId: record.id,
      contactId: null,
      propertyId: null,
      existingLeadId: input.state.leads.some((lead) => lead.id === record.id && lead.clientId === record.clientId) ? record.id : null,
      ownerName: record.ownerName,
      phone: record.phone,
      address: record.address,
      city: record.city,
      state: record.state,
      zip: record.zip,
      county: record.county,
      propertyType: record.propertyType,
      estimatedValue: record.estimatedValue,
      estimatedEquityPercent: record.estimatedEquityPercent,
      ownershipYears: record.ownershipYears,
      condition: record.condition,
      absenteeOwner: record.absenteeOwner,
      vacant: record.vacant,
      listingStatus: record.listingStatus,
      permission: record.permission,
      restrictions: record.restrictions,
      match: qualified.match,
      score: scored.score,
      scoreVersion: scored.scoreVersion,
      factors: scored.factors,
      missing: qualified.missing,
      conflicts: scored.conflicts,
      duplicateCandidateIds: duplicates,
      status: statusFor(record, qualified.match),
      original: record.original,
      reviewComments: [],
      reviewedBy: null,
      transferredLeadId: null,
      assignedVaId: input.campaign.assignedVaId,
      createdAt: input.now,
      businessRuleVersion: qualification.version,
      businessRuleOrigin: qualification.origin,
      qualificationExplanation: qualified.explanation,
    }
  })
  const run: DiscoveryRun = {
    id: input.runId,
    clientId: input.campaign.clientId,
    campaignId: input.campaign.id,
    sourceId: input.sourceId,
    mode: "mock",
    status: "completed",
    criteriaVersion: input.campaign.publishedVersion ?? input.campaign.version,
    counts: {
      reviewed: opportunities.length,
      matching: opportunities.filter((row) => row.match === "matching").length,
      nonmatching: opportunities.filter((row) => row.match === "nonmatching").length,
      duplicates: opportunities.filter((row) => row.duplicateCandidateIds.length > 0).length,
      missing: opportunities.filter((row) => row.missing.length > 0).length,
      restricted: opportunities.filter((row) => row.status === "Restricted").length,
      pendingVerification: opportunities.filter((row) => row.status === "Pending verification").length,
      pendingApproval: opportunities.filter((row) => row.status === "Pending approval").length,
    },
    createdAt: input.now,
    createdBy: "",
    externalCalls: 0,
    synthetic: input.sourceId.endsWith("-src-synthetic"),
    businessRuleVersion: qualification.version,
    scheduleId: null,
  }
  return { opportunities, run, outreachAuthorized: opportunities.some((row) => outreachAllowed(row.permission, row.restrictions) && row.match === "matching") }
}

export function campaignMetrics(state: OsState, clientId = state.selectedClientId) {
  const opportunities = state.opportunities.filter((row) => row.clientId === clientId)
  const leads = state.leads.filter((row) => row.clientId === clientId)
  return {
    recordsReviewed: opportunities.length,
    matching: opportunities.filter((row) => row.match === "matching").length,
    nonmatching: opportunities.filter((row) => row.match === "nonmatching").length,
    duplicates: opportunities.filter((row) => row.duplicateCandidateIds.length > 0).length,
    missing: opportunities.filter((row) => row.missing.length > 0).length,
    restricted: opportunities.filter((row) => row.status === "Restricted" || row.permission === "denied").length,
    pendingVerification: opportunities.filter((row) => row.status === "Pending verification").length,
    pendingApproval: opportunities.filter((row) => row.status === "Pending approval").length,
    approved: opportunities.filter((row) => row.status === "Approved").length,
    transferred: opportunities.filter((row) => row.status === "Transferred to Lead Management").length,
    assigned: leads.filter((row) => row.assignedVaId).length,
    synthetic: state.discoveryRuns.some((row) => row.clientId === clientId && row.synthetic),
  }
}

export function defaultCriteriaOrFallback(criteria?: ProspectingCriteria) {
  return criteria ?? defaultProspectingCriteria()
}
