import type {
  BusinessRules,
  Lead,
  LeadContact,
  LeadPermission,
  LeadProperty,
  LeadSource,
  OsState,
  ProspectingCampaign,
  ProspectingCriteria,
} from "./types.ts"

export const SCORE_VERSION = "lg-score-v1"

export function defaultScoringWeights() {
  return {
    geographic: 25,
    propertyType: 20,
    estimatedValue: 20,
    estimatedEquity: 20,
    ownershipDuration: 15,
  }
}

export function completeBusinessRules(rules: Partial<BusinessRules> | BusinessRules | undefined): BusinessRules {
  const weights = rules?.scoringWeights ?? defaultScoringWeights()
  return {
    leadQualificationCriteria: Array.isArray(rules?.leadQualificationCriteria) ? rules!.leadQualificationCriteria : [],
    requiredLeadFields: Array.isArray(rules?.requiredLeadFields) ? rules!.requiredLeadFields : [],
    acceptedMarkets: Array.isArray(rules?.acceptedMarkets) ? rules!.acceptedMarkets : [],
    propertyTypes: Array.isArray(rules?.propertyTypes) ? rules!.propertyTypes : [],
    sellerMotivationCriteria: Array.isArray(rules?.sellerMotivationCriteria) ? rules!.sellerMotivationCriteria : [],
    followUpRules: Array.isArray(rules?.followUpRules) ? rules!.followUpRules : [],
    contactRestrictions: Array.isArray(rules?.contactRestrictions) ? rules!.contactRestrictions : [],
    underwritingParameters: Array.isArray(rules?.underwritingParameters) ? rules!.underwritingParameters : [],
    rejectionConditions: Array.isArray(rules?.rejectionConditions) ? rules!.rejectionConditions : [],
    escalationConditions: Array.isArray(rules?.escalationConditions) ? rules!.escalationConditions : [],
    minValue: rules?.minValue ?? null,
    maxValue: rules?.maxValue ?? null,
    minEquityPercent: rules?.minEquityPercent ?? null,
    minOwnershipYears: rules?.minOwnershipYears ?? null,
    exclusions: Array.isArray(rules?.exclusions) ? rules!.exclusions : [],
    scoringWeights: {
      geographic: Number(weights.geographic ?? 25),
      propertyType: Number(weights.propertyType ?? 20),
      estimatedValue: Number(weights.estimatedValue ?? 20),
      estimatedEquity: Number(weights.estimatedEquity ?? 20),
      ownershipDuration: Number(weights.ownershipDuration ?? 15),
    },
  }
}

export function defaultProspectingCriteria(): ProspectingCriteria {
  return {
    states: ["PA"],
    counties: [],
    cities: ["Philadelphia"],
    zips: [],
    markets: ["Philadelphia"],
    propertyTypes: ["Single Family"],
    minValue: 150000,
    maxValue: 300000,
    minEquityPercent: 30,
    minOwnershipYears: 5,
    propertyCondition: null,
    absenteeOwner: null,
    vacant: null,
    listingStatus: "Off Market",
    exclusions: [],
    weights: defaultScoringWeights(),
  }
}

export function completeLeadSource(source: Partial<LeadSource> & Pick<LeadSource, "id" | "clientId" | "name" | "kind">): LeadSource {
  const state = source.state ?? "Not Configured"
  const local = ["csv", "xlsx", "existing_leads", "crm_export", "manual", "synthetic", "referral", "inbound_form"].includes(source.kind)
  return {
    id: source.id,
    clientId: source.clientId,
    name: source.name,
    kind: source.kind,
    state,
    enabled: source.enabled ?? local,
    notes: source.notes ?? "",
    providerName: source.providerName || source.name,
    authorizationStatus: source.authorizationStatus ?? (local || state === "Mock" ? "authorized_local" : "not_authorized"),
    connectionStatus: source.connectionStatus ?? state,
    lastSuccessfulImport: source.lastSuccessfulImport ?? null,
    fieldMapping: source.fieldMapping ?? {},
    dataProvenance: source.dataProvenance || (local ? "Local authorized intake. Original source values are preserved." : "No live provider connection is configured."),
    usageRestrictions: source.usageRestrictions ?? (local
      ? ["Local sandbox use only", "Do not treat unknown permission as outreach approval", "The app must never send email"]
      : ["Live access is not authorized", "Do not scrape private contact information", "Do not simulate a successful live connection"]),
    duplicatePolicy: "independent_until_reviewed",
    errorHistory: Array.isArray(source.errorHistory) ? source.errorHistory : [],
  }
}

export function platformLeadSources(clientId: string): LeadSource[] {
  return [
    completeLeadSource({ id: `${clientId}-src-csv`, clientId, name: "Client-provided CSV", kind: "csv", state: "Mock", enabled: true, notes: "Local CSV intake. No external service is called." }),
    completeLeadSource({ id: `${clientId}-src-xlsx`, clientId, name: "Client-provided XLSX", kind: "xlsx", state: "Mock", enabled: true, notes: "Local workbook intake. Formulas and macros are not executed." }),
    completeLeadSource({ id: `${clientId}-src-leads`, clientId, name: "Existing Lead Management records", kind: "existing_leads", state: "Mock", enabled: true, notes: "Reads the canonical workspace lead records." }),
    completeLeadSource({ id: `${clientId}-src-crm`, clientId, name: "Existing CRM exports", kind: "crm_export", state: "Mock", enabled: true, notes: "Accepts a local export file. Live CRM sync is not configured." }),
    completeLeadSource({ id: `${clientId}-src-manual`, clientId, name: "Manually entered opportunities", kind: "manual", state: "Mock", enabled: true, notes: "Authorized users can enter a candidate for review." }),
    completeLeadSource({ id: `${clientId}-src-synthetic`, clientId, name: "Synthetic property dataset", kind: "synthetic", state: "Mock", enabled: true, notes: "Fictional local fixture used for demo campaigns." }),
    completeLeadSource({ id: `${clientId}-src-provider`, clientId, name: "Authorized property data providers", kind: "property_provider", state: "Not Configured", enabled: false, notes: "Mock adapter contract only. Live access requires separate approval.", authorizationStatus: "pending_approval" }),
    completeLeadSource({ id: `${clientId}-src-county`, clientId, name: "County property records", kind: "county_records", state: "Unavailable", enabled: false, notes: "Unavailable until a permitted public source is approved.", authorizationStatus: "pending_approval" }),
    completeLeadSource({ id: `${clientId}-src-ghl`, clientId, name: "GoHighLevel", kind: "ghl", state: "Not Configured", enabled: false, notes: "Mock adapter only. Live synchronization is not enabled." }),
    completeLeadSource({ id: `${clientId}-src-podio`, clientId, name: "Podio", kind: "podio", state: "Not Configured", enabled: false, notes: "Mock adapter only. Live synchronization is not enabled." }),
    completeLeadSource({ id: `${clientId}-src-referral`, clientId, name: "Referral intake", kind: "referral", state: "Mock", enabled: true, notes: "Local referral intake. No outreach is sent." }),
    completeLeadSource({ id: `${clientId}-src-inbound`, clientId, name: "Inbound seller forms", kind: "inbound_form", state: "Mock", enabled: true, notes: "Local inbound seller intake. Missing permission is not approval." }),
  ]
}

export function demoCampaign(clientId: string, now: string, assignedVaId: string | null): ProspectingCampaign {
  const criteria = defaultProspectingCriteria()
  return {
    id: clientId === "purchrock" ? "CMP-PR-DEMO" : clientId === "northline" ? "CMP-NL-DEMO" : `CMP-${clientId.slice(0, 2).toUpperCase()}-DEMO`,
    clientId,
    name: clientId === "purchrock" ? "PurchRock Philadelphia Demo Campaign" : `${clientId} demo campaign`,
    status: "Published",
    version: 1,
    publishedVersion: 1,
    sourceId: `${clientId}-src-synthetic`,
    targetCount: 30,
    assignedVaId,
    reviewProcedure: "csm",
    criteria,
    versions: [{ version: 1, status: "Published", criteria, savedAt: now, savedBy: "system" }],
    createdAt: now,
    updatedAt: now,
  }
}

function asPermission(value: unknown): LeadPermission {
  return value === "approved" || value === "denied" || value === "unknown" ? value : "unknown"
}

export function contactIdForLead(leadId: string) {
  return `C-${leadId}`
}

export function propertyIdForLead(leadId: string) {
  return `P-${leadId}`
}

export function completeLead(input: Partial<Lead> & Pick<Lead, "id" | "clientId" | "address" | "seller" | "source">): Lead {
  const importedAt = input.provenance?.importedAt ?? "2026-12-20T15:00:00.000Z"
  return {
    id: input.id,
    clientId: input.clientId,
    dealId: input.dealId ?? "",
    address: input.address,
    seller: input.seller,
    source: input.source,
    permission: asPermission(input.permission),
    qualified: Boolean(input.qualified),
    stage: input.stage ?? "New Lead",
    contactId: input.contactId || contactIdForLead(input.id),
    propertyId: input.propertyId || propertyIdForLead(input.id),
    campaignId: input.campaignId ?? null,
    assignedVaId: input.assignedVaId ?? null,
    status: input.status ?? input.stage ?? "New Lead",
    qualificationScore: input.qualificationScore ?? null,
    contactRestrictions: Array.isArray(input.contactRestrictions) ? input.contactRestrictions : input.permission === "denied" ? ["Contact restricted"] : [],
    provenance: input.provenance ?? {
      sourceType: "legacy",
      sourceId: "lead-management",
      originalRecordId: input.id,
      importedAt,
    },
    lastContactAt: input.lastContactAt ?? null,
    nextFollowUpAt: input.nextFollowUpAt ?? null,
    reviewStatus: input.reviewStatus ?? (input.permission === "denied" ? "restricted" : "approved"),
    aiFindings: Array.isArray(input.aiFindings) ? input.aiFindings : [],
    activity: Array.isArray(input.activity) ? input.activity : [],
    sellerMotivation: input.sellerMotivation ?? null,
    askingPrice: input.askingPrice ?? null,
    propertyCondition: input.propertyCondition ?? null,
    sellingTimeline: input.sellingTimeline ?? null,
    decisionMaker: input.decisionMaker ?? null,
  }
}

function splitAddress(address: string) {
  const parts = address.split(",").map((part) => part.trim()).filter(Boolean)
  return {
    street: parts[0] ?? address,
    city: parts[1] ?? "",
    state: parts[2] ?? "",
    zip: parts[3] ?? "",
  }
}

export function contactFromLead(lead: Lead, phone: string | null = null, email: string | null = null): LeadContact {
  return {
    id: lead.contactId,
    clientId: lead.clientId,
    name: lead.seller,
    phone,
    email,
    permission: lead.permission,
    restrictions: lead.contactRestrictions,
  }
}

export function propertyFromLead(lead: Lead, extras: Partial<LeadProperty> = {}): LeadProperty {
  const parsed = splitAddress(lead.address)
  return {
    id: lead.propertyId,
    clientId: lead.clientId,
    address: extras.address ?? lead.address,
    city: extras.city ?? parsed.city,
    state: extras.state ?? parsed.state,
    zip: extras.zip ?? parsed.zip,
    county: extras.county ?? "",
    propertyType: extras.propertyType ?? "",
    estimatedValue: extras.estimatedValue ?? lead.askingPrice,
    estimatedEquityPercent: extras.estimatedEquityPercent ?? null,
    ownershipYears: extras.ownershipYears ?? null,
    condition: extras.condition ?? lead.propertyCondition,
    absenteeOwner: extras.absenteeOwner ?? null,
    vacant: extras.vacant ?? null,
    listingStatus: extras.listingStatus ?? null,
  }
}

export function migrateLeadFoundation(state: OsState): OsState {
  const leads = (state.leads ?? []).map((lead) => completeLead(lead))
  const contacts = [...(state.contacts ?? [])]
  const properties = [...(state.properties ?? [])]
  for (const lead of leads) {
    if (!contacts.some((row) => row.id === lead.contactId && row.clientId === lead.clientId)) {
      contacts.push(contactFromLead(lead))
    }
    if (!properties.some((row) => row.id === lead.propertyId && row.clientId === lead.clientId)) {
      properties.push(propertyFromLead(lead))
    }
  }
  const leadSources = [...(state.leadSources ?? [])].map((source) => completeLeadSource(source))
  for (const client of state.clients ?? []) {
    for (const source of platformLeadSources(client.id)) {
      const index = leadSources.findIndex((row) => row.id === source.id)
      if (index < 0) leadSources.push(source)
      else {
        const current = leadSources[index]!
        const upgradeLocalIntake = (current.kind === "referral" || current.kind === "inbound_form") && current.state === "Not Configured" && /Extension point only/.test(current.notes)
        leadSources[index] = completeLeadSource({
          ...source,
          ...current,
          ...(upgradeLocalIntake ? { state: source.state, enabled: source.enabled, notes: source.notes, connectionStatus: source.state } : {}),
          state: current.state === "Connected" ? source.state : (upgradeLocalIntake ? source.state : current.state),
          connectionStatus: current.state === "Connected" ? source.state : (upgradeLocalIntake ? source.state : (current.connectionStatus ?? current.state)),
        })
      }
    }
  }
  const workspaceConfigs = (state.workspaceConfigs ?? []).map((config) => ({
    ...config,
    businessRules: completeBusinessRules(config.businessRules),
  }))
  const configVersions = (state.configVersions ?? []).map((row) => ({
    ...row,
    snapshot: row.snapshot ? { ...row.snapshot, businessRules: completeBusinessRules(row.snapshot.businessRules) } : row.snapshot,
  }))
  const campaigns = [...(state.campaigns ?? [])]
  for (const client of state.clients ?? []) {
    const demo = demoCampaign(client.id, state.simulatedNow ?? "2026-12-20T15:00:00.000Z", client.assignedVaId)
    if (!campaigns.some((row) => row.id === demo.id)) campaigns.push(demo)
  }
  return {
    ...state,
    leads,
    contacts,
    properties,
    leadSources,
    campaigns,
    opportunities: Array.isArray(state.opportunities) ? state.opportunities.map((row) => ({
      ...row,
      businessRuleVersion: row.businessRuleVersion ?? null,
      businessRuleOrigin: row.businessRuleOrigin ?? "none",
      qualificationExplanation: Array.isArray(row.qualificationExplanation) ? row.qualificationExplanation : [],
    })) : [],
    discoveryRuns: Array.isArray(state.discoveryRuns) ? state.discoveryRuns.map((row) => ({
      ...row,
      businessRuleVersion: row.businessRuleVersion ?? null,
      scheduleId: row.scheduleId ?? null,
    })) : [],
    discoverySchedules: Array.isArray(state.discoverySchedules) ? state.discoverySchedules : [],
    datasetImports: Array.isArray(state.datasetImports) ? state.datasetImports : [],
    adapterUsage: Array.isArray(state.adapterUsage) ? state.adapterUsage : [],
    workspaceConfigs,
    configVersions,
  }
}

export function outreachAllowed(permission: LeadPermission, restrictions: string[] = []) {
  return permission === "approved" && restrictions.length === 0
}

export function normalizeKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
}
