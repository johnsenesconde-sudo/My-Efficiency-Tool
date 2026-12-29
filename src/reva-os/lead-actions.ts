import { actingPerson, hasPermission } from "./permissions.ts"
import {
  completeLead,
  contactFromLead,
  contactIdForLead,
  demoCampaign,
  outreachAllowed,
  propertyFromLead,
  propertyIdForLead,
} from "./lead-model.ts"
import {
  discoverOpportunities,
  publishedCriteria,
  recordsFromCsv,
  recordsFromLeads,
  recordsFromSynthetic,
  validateCampaignInput,
  validateProspectingCriteria,
  type DiscoveryInput,
} from "./lead-generation-core.ts"
import {
  completeDiscoverySchedule,
  defaultFieldMapping,
  parseDatasetRows,
  previewPropertyDataset,
  recordsFromMappedRows,
  sanitizeDatasetFileName,
  schedulePeriodKey,
  sourceAllowsLocalImport,
} from "./lead-generation-v2.ts"
import { liveProviderDisabled, runMockAdapter } from "./property-data-adapter.ts"
import type {
  CampaignReviewProcedure,
  Lead,
  LeadPermission,
  Notification,
  OsAction,
  OsState,
  Person,
  ProspectingCampaign,
  ProspectingCriteria,
} from "./types.ts"

const LEAD_ACTIONS = new Set([
  "createLead",
  "updateLead",
  "assignLead",
  "createCampaign",
  "saveCampaignCriteria",
  "publishCampaign",
  "runDiscovery",
  "reviewOpportunity",
  "submitOpportunityResearch",
  "approveOpportunity",
  "rejectOpportunity",
  "transferOpportunity",
  "surfaceDeadLeadOpportunities",
  "saveLeadSourceMapping",
  "previewPropertyDataset",
  "importPropertyDataset",
  "recordReferralIntake",
  "recordInboundSellerIntake",
  "runMockPropertyAdapter",
  "saveDiscoverySchedule",
  "evaluateDiscoverySchedules",
])

function id(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`
}

function notify(state: OsState, input: Omit<Notification, "id" | "read" | "resolved" | "createdAt">) {
  if (state.notifications.some((row) => row.dedupeKey === input.dedupeKey && !row.resolved)) return
  state.notifications.unshift({
    ...input,
    id: id("N"),
    read: false,
    resolved: false,
    createdAt: state.simulatedNow,
  })
}

function activity(state: OsState, actorId: string, text: string, dealId: string | null = null) {
  state.activities.unshift({
    id: id("A"),
    clientId: state.selectedClientId,
    dealId,
    taskId: null,
    actorId,
    text,
    createdAt: state.simulatedNow,
  })
}

function leadActivity(lead: Lead, actorId: string, text: string, now: string) {
  lead.activity = [{ id: id("LA"), actorId, text, createdAt: now }, ...(lead.activity ?? [])]
}

function requireRecords(state: OsState) {
  if (!hasPermission(state, "records")) return "The current sandbox role does not have records permission in the active workspace configuration."
  return null
}

function canConfigureCampaign(state: OsState, actor: Person) {
  return actor.role === "csm" || actor.role === "client" || state.accessPlatformRole === "super_admin"
}

function canReviewOpportunity(state: OsState, actor: Person) {
  if (actor.role === "va") return false
  if (state.accessPlatformRole === "super_admin" || actor.role === "csm") return true
  if (actor.role === "client") return true
  return false
}

function canApproveOpportunity(state: OsState, actor: Person, campaign: ProspectingCampaign | undefined) {
  if (actor.role === "va") return false
  if (state.accessPlatformRole === "super_admin") return true
  if (!campaign) return actor.role === "csm" || actor.role === "client"
  if (campaign.reviewProcedure === "csm") return actor.role === "csm"
  if (campaign.reviewProcedure === "client") return actor.role === "client"
  return actor.role === "csm" || actor.role === "client"
}

function workspaceLead(state: OsState, leadId: string) {
  return state.leads.find((row) => row.id === leadId && row.clientId === state.selectedClientId) ?? null
}

function workspaceOpportunity(state: OsState, opportunityId: string) {
  return state.opportunities.find((row) => row.id === opportunityId && row.clientId === state.selectedClientId) ?? null
}

function workspaceCampaign(state: OsState, campaignId: string) {
  return state.campaigns.find((row) => row.id === campaignId && row.clientId === state.selectedClientId) ?? null
}

function nextLeadId(state: OsState) {
  const prefix = state.selectedClientId === "purchrock" ? "L-PR" : state.selectedClientId === "northline" ? "L-NL" : `L-${state.selectedClientId.slice(0, 2).toUpperCase()}`
  let index = state.leads.filter((row) => row.clientId === state.selectedClientId).length + 1
  let candidate = `${prefix}-${String(index).padStart(3, "0")}`
  while (state.leads.some((row) => row.id === candidate)) {
    index += 1
    candidate = `${prefix}-${String(index).padStart(3, "0")}`
  }
  return candidate
}

function attachLeadGraph(state: OsState, lead: Lead, phone: string | null = null) {
  if (!state.contacts.some((row) => row.id === lead.contactId)) state.contacts.push(contactFromLead(lead, phone))
  if (!state.properties.some((row) => row.id === lead.propertyId)) state.properties.push(propertyFromLead(lead))
}

function reviewerFor(state: OsState, campaign: ProspectingCampaign | undefined) {
  const client = state.clients.find((row) => row.id === state.selectedClientId)
  if (campaign?.reviewProcedure === "client") {
    return state.people.find((row) => row.clientId === state.selectedClientId && row.role === "client") ?? null
  }
  return state.people.find((row) => row.id === client?.assignedCsmId) ?? state.people.find((row) => row.clientId === state.selectedClientId && row.role === "csm") ?? null
}

function commitDiscovery(state: OsState, actor: Person, campaign: ProspectingCampaign, sourceId: string, records: DiscoveryInput[], scheduleId: string | null = null) {
  const runId = id("DR")
  const discovered = discoverOpportunities({ state, campaign, records, runId, sourceId, now: state.simulatedNow })
  discovered.run.createdBy = actor.id
  discovered.run.scheduleId = scheduleId
  const fresh = discovered.opportunities.filter((row) => !state.opportunities.some((existing) => existing.clientId === row.clientId && existing.campaignId === row.campaignId && existing.sourceRecordId === row.sourceRecordId && existing.status !== "Rejected"))
  state.opportunities.unshift(...fresh)
  state.discoveryRuns.unshift(discovered.run)
  const reviewer = reviewerFor(state, campaign)
  if (reviewer && fresh.some((row) => row.status === "Pending approval" || row.status === "Pending verification")) {
    notify(state, {
      clientId: state.selectedClientId,
      userId: reviewer.id,
      role: reviewer.role,
      title: "Opportunity review required",
      body: `${fresh.length} discovery record(s) from ${campaign.name} need human review. No outreach was sent.`,
      priority: "High",
      actionRequired: true,
      href: "generation",
      dedupeKey: `opportunity-review:${runId}:${reviewer.id}`,
      relatedType: "campaign",
      relatedId: campaign.id,
    })
  }
  return { runId, freshCount: fresh.length, run: discovered.run }
}

function mappedRecordsFromAction(state: OsState, sourceId: string, csvText?: string, rows?: Record<string, string>[], fieldMapping?: Record<string, string>) {
  const parsed = parseDatasetRows({ csvText, rows })
  const source = state.leadSources.find((row) => row.id === sourceId && row.clientId === state.selectedClientId)
  const mapping = { ...defaultFieldMapping(parsed.headers), ...(source?.fieldMapping ?? {}), ...(fieldMapping ?? {}) }
  return { parsed, mapping, records: recordsFromMappedRows(parsed.rows, mapping, state.selectedClientId, sourceId) }
}

export function applyLeadAction(state: OsState, action: OsAction): { error?: string } | null {
  if (!LEAD_ACTIONS.has(action.type)) return null
  const actor = actingPerson(state)
  if (!actor) return { error: "No sandbox person exists for this client and perspective." }
  const recordsError = requireRecords(state)
  if (recordsError) return { error: recordsError }
  state.discoverySchedules = Array.isArray(state.discoverySchedules) ? state.discoverySchedules : []
  state.datasetImports = Array.isArray(state.datasetImports) ? state.datasetImports : []
  state.adapterUsage = Array.isArray(state.adapterUsage) ? state.adapterUsage : []
  state.leadSources = (state.leadSources ?? []).map((source) => source.providerName ? source : { ...source, providerName: source.name, authorizationStatus: source.authorizationStatus ?? "authorized_local", connectionStatus: source.connectionStatus ?? source.state, lastSuccessfulImport: source.lastSuccessfulImport ?? null, fieldMapping: source.fieldMapping ?? {}, dataProvenance: source.dataProvenance ?? source.notes, usageRestrictions: source.usageRestrictions ?? [], duplicatePolicy: "independent_until_reviewed", errorHistory: source.errorHistory ?? [] })

  if (action.type === "createLead") {
    if (actor.role === "va") return { error: "A VA cannot create a lead record." }
    const seller = action.seller.trim()
    const address = action.address.trim()
    if (!seller || !address) return { error: "Seller name and property address are required." }
    const assigned = action.assignedVaId ? state.people.find((row) => row.id === action.assignedVaId && row.clientId === state.selectedClientId && row.role === "va") : null
    if (action.assignedVaId && !assigned) return { error: "Assignee is outside the selected client workspace." }
    const leadId = nextLeadId(state)
    const lead = completeLead({
      id: leadId,
      clientId: state.selectedClientId,
      dealId: "",
      address,
      seller,
      source: action.source.trim() || "Manual entry",
      permission: action.permission,
      assignedVaId: assigned?.id ?? null,
      status: assigned ? "Assigned" : "New",
      stage: "New Lead",
      reviewStatus: action.permission === "denied" ? "restricted" : "pending",
      contactRestrictions: action.permission === "denied" ? ["Contact restricted"] : [],
      provenance: { sourceType: "manual", sourceId: "lead-management", originalRecordId: leadId, importedAt: state.simulatedNow },
    })
    lead.activity = [{ id: id("LA"), actorId: actor.id, text: `${actor.name} created lead ${lead.id}.`, createdAt: state.simulatedNow }]
    state.leads.unshift(lead)
    attachLeadGraph(state, lead, action.phone ?? null)
    const property = state.properties.find((row) => row.id === lead.propertyId)
    if (property) {
      property.city = action.city ?? property.city
      property.state = action.state ?? property.state
      property.zip = action.zip ?? property.zip
    }
    activity(state, actor.id, `${actor.name} created lead ${lead.id}.`)
    if (assigned) {
      notify(state, {
        clientId: state.selectedClientId,
        userId: assigned.id,
        role: "va",
        title: "Lead assigned",
        body: `${lead.id} ${lead.address} was assigned to you.`,
        priority: "Medium",
        actionRequired: true,
        href: "leads",
        dedupeKey: `lead-assigned:${lead.id}:${assigned.id}`,
        relatedType: "lead",
        relatedId: lead.id,
      })
    }
    return {}
  }

  if (action.type === "updateLead") {
    const lead = workspaceLead(state, action.leadId)
    if (!lead) return { error: "Lead is outside the selected client workspace." }
    if (actor.role === "va" && lead.assignedVaId !== actor.id) return { error: "A VA can update only an assigned lead." }
    if (action.seller != null) lead.seller = action.seller.trim() || lead.seller
    if (action.address != null) lead.address = action.address.trim() || lead.address
    if (action.source != null) lead.source = action.source.trim() || lead.source
    if (action.permission) {
      lead.permission = action.permission
      lead.contactRestrictions = action.permission === "denied" ? ["Contact restricted"] : []
      lead.reviewStatus = action.permission === "denied" ? "restricted" : lead.reviewStatus
    }
    if (action.status) lead.status = action.status
    if (action.stage) lead.stage = action.stage
    if (action.nextFollowUpAt !== undefined) lead.nextFollowUpAt = action.nextFollowUpAt
    if (action.sellerMotivation !== undefined) lead.sellerMotivation = action.sellerMotivation
    if (action.askingPrice !== undefined) lead.askingPrice = action.askingPrice
    if (action.propertyCondition !== undefined) lead.propertyCondition = action.propertyCondition
    if (action.sellingTimeline !== undefined) lead.sellingTimeline = action.sellingTimeline
    if (action.decisionMaker !== undefined) lead.decisionMaker = action.decisionMaker
    if (action.qualificationScore !== undefined) lead.qualificationScore = action.qualificationScore
    if (action.qualified !== undefined) lead.qualified = action.qualified
    if (action.assignedVaId !== undefined) {
      if (actor.role === "va") return { error: "A VA cannot reassign a lead." }
      if (action.assignedVaId) {
        const assigned = state.people.find((row) => row.id === action.assignedVaId && row.clientId === state.selectedClientId && row.role === "va")
        if (!assigned) return { error: "Assignee is outside the selected client workspace." }
        lead.assignedVaId = assigned.id
      } else lead.assignedVaId = null
    }
    leadActivity(lead, actor.id, `${actor.name} updated lead ${lead.id}.`, state.simulatedNow)
    const contact = state.contacts.find((row) => row.id === lead.contactId)
    if (contact) {
      contact.name = lead.seller
      contact.permission = lead.permission
      contact.restrictions = lead.contactRestrictions
    }
    const property = state.properties.find((row) => row.id === lead.propertyId)
    if (property) property.address = lead.address
    activity(state, actor.id, `${actor.name} updated lead ${lead.id}.`)
    return {}
  }

  if (action.type === "assignLead") {
    if (actor.role === "va") return { error: "A VA cannot assign a lead." }
    const lead = workspaceLead(state, action.leadId)
    if (!lead) return { error: "Lead is outside the selected client workspace." }
    const assigned = state.people.find((row) => row.id === action.assignedVaId && row.clientId === state.selectedClientId && row.role === "va")
    if (!assigned) return { error: "Assignee is outside the selected client workspace." }
    lead.assignedVaId = assigned.id
    lead.status = "Assigned"
    leadActivity(lead, actor.id, `${actor.name} assigned ${lead.id} to ${assigned.name}.`, state.simulatedNow)
    notify(state, {
      clientId: state.selectedClientId,
      userId: assigned.id,
      role: "va",
      title: "Lead assigned",
      body: `${lead.id} ${lead.address} was assigned to you.`,
      priority: "Medium",
      actionRequired: true,
      href: "leads",
      dedupeKey: `lead-assigned:${lead.id}:${assigned.id}`,
      relatedType: "lead",
      relatedId: lead.id,
    })
    activity(state, actor.id, `${actor.name} assigned ${lead.id} to ${assigned.name}.`)
    return {}
  }

  if (action.type === "createCampaign") {
    if (!canConfigureCampaign(state, actor)) return { error: "This role cannot configure a prospecting campaign." }
    const errors = validateCampaignInput(action)
    if (errors.length) return { error: errors.join(" ") }
    const source = state.leadSources.find((row) => row.id === action.sourceId && row.clientId === state.selectedClientId)
    if (!source || !source.enabled) return { error: "Select an enabled mock or local data source." }
    if (action.assignedVaId && !state.people.some((row) => row.id === action.assignedVaId && row.clientId === state.selectedClientId && row.role === "va")) {
      return { error: "Assigned VA is outside the selected client workspace." }
    }
    const campaign: ProspectingCampaign = {
      id: id("CMP"),
      clientId: state.selectedClientId,
      name: action.name.trim(),
      status: "Draft",
      version: 1,
      publishedVersion: null,
      sourceId: action.sourceId,
      targetCount: action.targetCount,
      assignedVaId: action.assignedVaId,
      reviewProcedure: action.reviewProcedure,
      criteria: action.criteria,
      versions: [{ version: 1, status: "Draft", criteria: action.criteria, savedAt: state.simulatedNow, savedBy: actor.id }],
      createdAt: state.simulatedNow,
      updatedAt: state.simulatedNow,
    }
    state.campaigns.unshift(campaign)
    activity(state, actor.id, `${actor.name} created campaign ${campaign.name}.`)
    return {}
  }

  if (action.type === "saveCampaignCriteria") {
    if (!canConfigureCampaign(state, actor)) return { error: "This role cannot edit prospecting criteria." }
    const campaign = workspaceCampaign(state, action.campaignId)
    if (!campaign) return { error: "Campaign is outside the selected client workspace." }
    const errors = validateProspectingCriteria(action.criteria)
    if (errors.length) return { error: errors.join(" ") }
    campaign.version += 1
    campaign.status = "Draft"
    campaign.criteria = action.criteria
    if (action.name) campaign.name = action.name.trim()
    if (action.sourceId) campaign.sourceId = action.sourceId
    if (action.targetCount) campaign.targetCount = action.targetCount
    if (action.assignedVaId !== undefined) campaign.assignedVaId = action.assignedVaId
    if (action.reviewProcedure) campaign.reviewProcedure = action.reviewProcedure
    campaign.versions.push({ version: campaign.version, status: "Draft", criteria: action.criteria, savedAt: state.simulatedNow, savedBy: actor.id })
    campaign.updatedAt = state.simulatedNow
    activity(state, actor.id, `${actor.name} saved campaign ${campaign.id} version ${campaign.version}.`)
    return {}
  }

  if (action.type === "publishCampaign") {
    if (!canConfigureCampaign(state, actor)) return { error: "This role cannot publish prospecting criteria." }
    const campaign = workspaceCampaign(state, action.campaignId)
    if (!campaign) return { error: "Campaign is outside the selected client workspace." }
    const errors = validateProspectingCriteria(campaign.criteria)
    if (errors.length) return { error: errors.join(" ") }
    campaign.status = "Published"
    campaign.publishedVersion = campaign.version
    const current = campaign.versions.find((row) => row.version === campaign.version)
    if (current) current.status = "Published"
    else campaign.versions.push({ version: campaign.version, status: "Published", criteria: campaign.criteria, savedAt: state.simulatedNow, savedBy: actor.id })
    campaign.updatedAt = state.simulatedNow
    activity(state, actor.id, `${actor.name} published campaign ${campaign.id} version ${campaign.version}.`)
    return {}
  }

  if (action.type === "runDiscovery") {
    if (actor.role === "va") return { error: "A VA cannot run opportunity discovery." }
    const campaign = workspaceCampaign(state, action.campaignId)
    if (!campaign) return { error: "Campaign is outside the selected client workspace." }
    if (!publishedCriteria(campaign)) return { error: "Publish client-approved criteria before running discovery." }
    const sourceId = action.sourceId || campaign.sourceId
    const source = state.leadSources.find((row) => row.id === sourceId && row.clientId === state.selectedClientId)
    if (!source) return { error: "The selected source is not in this workspace." }
    if (!source.enabled || source.state === "Not Configured" || source.state === "Unavailable") {
      return { error: `${source.name} is ${source.state}. Mock discovery cannot use an unconfigured source.` }
    }
    if (source.state === "Connected") return { error: "Connected discovery is not enabled in this local sandbox." }
    if (source.kind === "property_provider" || source.kind === "county_records") {
      return { error: liveProviderDisabled(source.providerName || source.name) }
    }
    let records = recordsFromSynthetic(state.selectedClientId)
    if (source.kind === "existing_leads") records = recordsFromLeads(state.leads, state.selectedClientId)
    if (source.kind === "csv" || source.kind === "crm_export" || source.kind === "xlsx" || action.csvText) {
      if (!action.csvText?.trim()) return { error: "A CSV file is required for this source." }
      try {
        records = recordsFromCsv(action.csvText, state.selectedClientId)
      } catch (error) {
        return { error: error instanceof Error ? error.message : "The CSV file could not be read." }
      }
    }
    if (source.kind === "manual") return { error: "Manual opportunities are entered as Lead Management records, then discovered from existing leads." }
    if (source.kind === "referral" || source.kind === "inbound_form") return { error: "Use referral or inbound intake to add a local candidate for review." }
    const committed = commitDiscovery(state, actor, campaign, sourceId, records)
    if (campaign.assignedVaId) {
      const va = state.people.find((row) => row.id === campaign.assignedVaId)
      if (va) {
        notify(state, {
          clientId: state.selectedClientId,
          userId: va.id,
          role: "va",
          title: "Research queue updated",
          body: `${campaign.name} added opportunity records for verification.`,
          priority: "Medium",
          actionRequired: true,
          href: "generation",
          dedupeKey: `opportunity-research:${committed.runId}:${va.id}`,
          relatedType: "campaign",
          relatedId: campaign.id,
        })
      }
    }
    activity(state, actor.id, `${actor.name} ran mock discovery for ${campaign.name}. External calls: 0.`)
    return {}
  }

  if (action.type === "reviewOpportunity" || action.type === "submitOpportunityResearch") {
    const opportunity = workspaceOpportunity(state, action.opportunityId)
    if (!opportunity) return { error: "Opportunity is outside the selected client workspace." }
    if (action.type === "submitOpportunityResearch") {
      if (actor.role === "va" && opportunity.assignedVaId && opportunity.assignedVaId !== actor.id) return { error: "A VA can research only an assigned opportunity." }
      const findings = action.findings.trim()
      if (findings.length < 8) return { error: "Research findings must be at least 8 characters." }
      opportunity.reviewComments.push({ actorId: actor.id, text: findings, at: state.simulatedNow })
      opportunity.status = opportunity.status === "Restricted" ? "Restricted" : "Verified"
      opportunity.reviewedBy = actor.id
      activity(state, actor.id, `${actor.name} submitted research for ${opportunity.id}.`)
      return {}
    }
    if (!canReviewOpportunity(state, actor)) return { error: "This role cannot review the opportunity." }
    if (action.comment.trim().length < 8) return { error: "A review comment of at least 8 characters is required." }
    if (action.fields) Object.assign(opportunity, action.fields)
    opportunity.reviewComments.push({ actorId: actor.id, text: action.comment.trim(), at: state.simulatedNow })
    opportunity.reviewedBy = actor.id
    if (opportunity.status === "Pending verification" || opportunity.status === "Discovered" || opportunity.status === "Verified") {
      opportunity.status = opportunity.permission === "denied" || opportunity.restrictions.length ? "Restricted" : "Pending approval"
    }
    activity(state, actor.id, `${actor.name} reviewed opportunity ${opportunity.id}.`)
    return {}
  }

  if (action.type === "approveOpportunity" || action.type === "rejectOpportunity") {
    const opportunity = workspaceOpportunity(state, action.opportunityId)
    if (!opportunity) return { error: "Opportunity is outside the selected client workspace." }
    const campaign = workspaceCampaign(state, opportunity.campaignId)
    if (!canApproveOpportunity(state, actor, campaign ?? undefined)) return { error: "This role cannot decide this opportunity review." }
    if (action.comment.trim().length < 8) return { error: "An approval comment of at least 8 characters is required." }
    if (opportunity.status === "Restricted" && action.type === "approveOpportunity") return { error: "Restricted records cannot be approved for outreach or transfer." }
    if (opportunity.missing.length && opportunity.status === "Pending verification") return { error: "Missing information must be verified before approval." }
    opportunity.reviewComments.push({ actorId: actor.id, text: action.comment.trim(), at: state.simulatedNow })
    opportunity.reviewedBy = actor.id
    opportunity.status = action.type === "approveOpportunity" ? "Approved" : "Rejected"
    activity(state, actor.id, `${actor.name} ${action.type === "approveOpportunity" ? "approved" : "rejected"} ${opportunity.id}.`)
    return {}
  }

  if (action.type === "transferOpportunity") {
    if (actor.role === "va") return { error: "A VA cannot transfer an opportunity into Lead Management." }
    const opportunity = workspaceOpportunity(state, action.opportunityId)
    if (!opportunity) return { error: "Opportunity is outside the selected client workspace." }
    if (opportunity.status === "Transferred to Lead Management" && opportunity.transferredLeadId) {
      return {}
    }
    if (opportunity.permission === "denied" || opportunity.restrictions.length) {
      return { error: "Restricted records cannot enter an actionable outreach queue." }
    }
    if (opportunity.status !== "Approved") return { error: "Only an approved opportunity can be transferred." }
    if (!outreachAllowed(opportunity.permission, opportunity.restrictions)) {
      return { error: "Unknown or missing contact permission is not approval to contact or transfer into an actionable queue." }
    }
    const assignedVaId = action.assignedVaId ?? opportunity.assignedVaId
    if (assignedVaId && !state.people.some((row) => row.id === assignedVaId && row.clientId === state.selectedClientId && row.role === "va")) {
      return { error: "Assignee is outside the selected client workspace." }
    }
    let lead = opportunity.existingLeadId ? workspaceLead(state, opportunity.existingLeadId) : null
    if (!lead && opportunity.transferredLeadId) lead = workspaceLead(state, opportunity.transferredLeadId)
    if (!lead) {
      const leadId = opportunity.sourceRecordId.startsWith("L-") && !state.leads.some((row) => row.id === opportunity.sourceRecordId)
        ? opportunity.sourceRecordId
        : nextLeadId(state)
      lead = completeLead({
        id: leadId,
        clientId: state.selectedClientId,
        dealId: "",
        address: [opportunity.address, opportunity.city, opportunity.state].filter(Boolean).join(", "),
        seller: opportunity.ownerName,
        source: opportunity.sourceId,
        permission: opportunity.permission,
        campaignId: opportunity.campaignId,
        assignedVaId: assignedVaId ?? null,
        status: assignedVaId ? "Assigned" : "New",
        qualificationScore: opportunity.score,
        reviewStatus: "approved",
        provenance: {
          sourceType: "lead-generation",
          sourceId: opportunity.sourceId,
          originalRecordId: opportunity.sourceRecordId,
          importedAt: state.simulatedNow,
        },
        contactId: contactIdForLead(leadId),
        propertyId: propertyIdForLead(leadId),
      })
      state.leads.unshift(lead)
      attachLeadGraph(state, lead, opportunity.phone)
      const property = state.properties.find((row) => row.id === lead!.propertyId)
      if (property) {
        property.city = opportunity.city
        property.state = opportunity.state
        property.zip = opportunity.zip
        property.county = opportunity.county
        property.propertyType = opportunity.propertyType
        property.estimatedValue = opportunity.estimatedValue
        property.estimatedEquityPercent = opportunity.estimatedEquityPercent
        property.ownershipYears = opportunity.ownershipYears
        property.condition = opportunity.condition
        property.absenteeOwner = opportunity.absenteeOwner
        property.vacant = opportunity.vacant
        property.listingStatus = opportunity.listingStatus
      }
    } else {
      lead.qualificationScore = opportunity.score
      lead.campaignId = opportunity.campaignId
      lead.reviewStatus = "approved"
      if (assignedVaId) lead.assignedVaId = assignedVaId
    }
    opportunity.status = "Transferred to Lead Management"
    opportunity.transferredLeadId = lead.id
    leadActivity(lead, actor.id, `${actor.name} transferred opportunity ${opportunity.id} to lead ${lead.id}.`, state.simulatedNow)
    if (assignedVaId) {
      const va = state.people.find((row) => row.id === assignedVaId)
      if (va) {
        notify(state, {
          clientId: state.selectedClientId,
          userId: va.id,
          role: "va",
          title: "Lead assigned",
          body: `${lead.id} was transferred from Lead Generation and assigned to you.`,
          priority: "Medium",
          actionRequired: true,
          href: "leads",
          dedupeKey: `lead-assigned:${lead.id}:${va.id}`,
          relatedType: "lead",
          relatedId: lead.id,
        })
      }
    }
    activity(state, actor.id, `${actor.name} transferred ${opportunity.id} to ${lead.id}. No outreach was sent.`)
    return {}
  }

  if (action.type === "surfaceDeadLeadOpportunities") {
    if (actor.role === "va") return { error: "A VA cannot surface reactivation opportunities." }
    const campaign = action.campaignId
      ? workspaceCampaign(state, action.campaignId)
      : state.campaigns.find((row) => row.clientId === state.selectedClientId && row.id.endsWith("DEMO")) ?? demoCampaign(state.selectedClientId, state.simulatedNow, state.clients.find((row) => row.id === state.selectedClientId)?.assignedVaId ?? null)
    if (!campaign) return { error: "A workspace campaign is required to surface reactivation opportunities." }
    if (!state.campaigns.some((row) => row.id === campaign.id)) state.campaigns.push(campaign)
    const eligible = state.leads.filter((lead) => lead.clientId === state.selectedClientId && !["Closed", "Lost", "Disqualified", "Cancelled"].includes(lead.stage) && ["New Lead", "Contact Attempted", "On Hold"].includes(lead.stage))
    let added = 0
    for (const lead of eligible) {
      if (state.opportunities.some((row) => row.clientId === lead.clientId && row.existingLeadId === lead.id && row.sourceId.endsWith("-src-leads"))) continue
      const records = recordsFromLeads([lead], lead.clientId)
      const discovered = discoverOpportunities({
        state,
        campaign: { ...campaign, sourceId: `${state.selectedClientId}-src-leads` },
        records,
        runId: id("DL"),
        sourceId: `${state.selectedClientId}-src-leads`,
        now: state.simulatedNow,
      })
      for (const opportunity of discovered.opportunities) {
        opportunity.existingLeadId = lead.id
        opportunity.sourceRecordId = lead.id
        state.opportunities.unshift(opportunity)
        added += 1
      }
    }
    activity(state, actor.id, `${actor.name} surfaced ${added} reactivation opportunit${added === 1 ? "y" : "ies"} from existing leads. No duplicate leads were created.`)
    return {}
  }

  if (action.type === "saveLeadSourceMapping") {
    if (!canConfigureCampaign(state, actor)) return { error: "This role cannot edit source field mapping." }
    const source = state.leadSources.find((row) => row.id === action.sourceId && row.clientId === state.selectedClientId)
    if (!source) return { error: "The selected source is not in this workspace." }
    source.fieldMapping = action.fieldMapping
    activity(state, actor.id, `${actor.name} saved field mapping for ${source.name}.`)
    return {}
  }

  if (action.type === "previewPropertyDataset") {
    if (actor.role === "va") return { error: "A VA cannot preview a property dataset import." }
    const source = state.leadSources.find((row) => row.id === action.sourceId && row.clientId === state.selectedClientId)
    if (!source) return { error: "The selected source is not in this workspace." }
    try {
      previewPropertyDataset({
        state,
        clientId: state.selectedClientId,
        sourceId: source.id,
        fileName: action.fileName,
        csvText: action.csvText,
        rows: action.rows,
        fieldMapping: action.fieldMapping,
      })
    } catch (error) {
      source.errorHistory.unshift({ at: state.simulatedNow, message: error instanceof Error ? error.message : "Preview failed." })
      return { error: error instanceof Error ? error.message : "The dataset preview failed." }
    }
    return {}
  }

  if (action.type === "importPropertyDataset") {
    if (actor.role === "va") return { error: "A VA cannot import a property dataset." }
    const campaign = workspaceCampaign(state, action.campaignId)
    if (!campaign) return { error: "Campaign is outside the selected client workspace." }
    if (!publishedCriteria(campaign)) return { error: "Publish client-approved criteria before importing a dataset." }
    const source = state.leadSources.find((row) => row.id === action.sourceId && row.clientId === state.selectedClientId)
    if (!source) return { error: "The selected source is not in this workspace." }
    if (!sourceAllowsLocalImport(source) && source.kind !== "xlsx") return { error: `${source.name} cannot accept a local dataset import.` }
    try {
      const preview = previewPropertyDataset({
        state,
        clientId: state.selectedClientId,
        sourceId: source.id,
        fileName: action.fileName,
        csvText: action.csvText,
        rows: action.rows,
        fieldMapping: action.fieldMapping,
      })
      const mapped = mappedRecordsFromAction(state, source.id, action.csvText, action.rows, action.fieldMapping ?? preview.fieldMapping)
      source.fieldMapping = mapped.mapping
      const committed = commitDiscovery(state, actor, campaign, source.id, mapped.records)
      source.lastSuccessfulImport = state.simulatedNow
      source.connectionStatus = source.state
      state.datasetImports.unshift({
        id: id("IMP"),
        clientId: state.selectedClientId,
        sourceId: source.id,
        campaignId: campaign.id,
        fileName: sanitizeDatasetFileName(action.fileName),
        importedAt: state.simulatedNow,
        importedBy: actor.id,
        rowCount: preview.rowCount,
        accepted: committed.freshCount,
        reviewRequired: preview.reviewRequired,
        duplicates: preview.duplicates,
        rejected: 0,
        fieldMapping: mapped.mapping,
        provenance: `${source.providerName} · ${sanitizeDatasetFileName(action.fileName)} · original values preserved`,
      })
      activity(state, actor.id, `${actor.name} imported ${preview.rowCount} untrusted dataset row(s) from ${sanitizeDatasetFileName(action.fileName)}. External calls: 0. No outreach was sent.`)
    } catch (error) {
      source.errorHistory.unshift({ at: state.simulatedNow, message: error instanceof Error ? error.message : "Import failed." })
      return { error: error instanceof Error ? error.message : "The dataset import failed." }
    }
    return {}
  }

  if (action.type === "recordReferralIntake" || action.type === "recordInboundSellerIntake") {
    if (actor.role === "va") return { error: "A VA cannot record intake candidates." }
    const campaign = workspaceCampaign(state, action.campaignId)
    if (!campaign) return { error: "Campaign is outside the selected client workspace." }
    const sourceId = `${state.selectedClientId}-${action.type === "recordReferralIntake" ? "src-referral" : "src-inbound"}`
    const source = state.leadSources.find((row) => row.id === sourceId && row.clientId === state.selectedClientId)
    if (!source || !source.enabled) return { error: "The local intake source is not available in this workspace." }
    const record: DiscoveryInput = {
      id: id(action.type === "recordReferralIntake" ? "REF" : "INB"),
      clientId: state.selectedClientId,
      ownerName: action.ownerName.trim(),
      phone: action.phone?.trim() || null,
      address: action.address.trim(),
      city: action.city.trim(),
      state: action.state.trim(),
      zip: action.zip.trim(),
      county: "",
      propertyType: "",
      estimatedValue: null,
      estimatedEquityPercent: null,
      ownershipYears: null,
      condition: null,
      absenteeOwner: null,
      vacant: null,
      listingStatus: null,
      permission: action.permission,
      restrictions: action.permission === "denied" ? ["Do not contact"] : [],
      original: {
        ownerName: action.ownerName,
        address: action.address,
        city: action.city,
        state: action.state,
        zip: action.zip,
        phone: action.phone ?? "",
        permission: action.permission,
        notes: action.notes ?? "",
        intake: action.type,
      },
    }
    if (!record.ownerName || !record.address) return { error: "Owner name and property address are required." }
    commitDiscovery(state, actor, campaign, source.id, [record])
    source.lastSuccessfulImport = state.simulatedNow
    activity(state, actor.id, `${actor.name} recorded a local ${action.type === "recordReferralIntake" ? "referral" : "inbound seller"} candidate. Missing information requires review. No outreach was sent.`)
    return {}
  }

  if (action.type === "runMockPropertyAdapter") {
    if (actor.role === "va") return { error: "A VA cannot run a property data adapter." }
    const campaign = workspaceCampaign(state, action.campaignId)
    if (!campaign) return { error: "Campaign is outside the selected client workspace." }
    const source = state.leadSources.find((row) => row.id === action.sourceId && row.clientId === state.selectedClientId)
    if (!source) return { error: "The selected source is not in this workspace." }
    if (source.state === "Connected") return { error: "A simulated live connection is not allowed." }
    const result = runMockAdapter(action.adapterId, {
      clientId: state.selectedClientId,
      cities: campaign.criteria.cities,
      states: campaign.criteria.states,
      limit: 5,
    })
    state.adapterUsage.unshift({
      id: id("ADP"),
      clientId: state.selectedClientId,
      adapterId: action.adapterId,
      sourceId: source.id,
      mode: "mock",
      requestedAt: state.simulatedNow,
      resultCount: result.records.length,
      externalCalls: 0,
      error: result.error,
    })
    if (!result.ok) {
      source.errorHistory.unshift({ at: state.simulatedNow, message: result.error || "Mock adapter failed." })
      return { error: result.error || "The mock adapter failed." }
    }
    commitDiscovery(state, actor, campaign, source.id, result.records)
    source.lastSuccessfulImport = state.simulatedNow
    source.connectionStatus = source.state
    activity(state, actor.id, `${actor.name} ran mock adapter ${action.adapterId}. External calls: 0. Live provider access remains disabled.`)
    return {}
  }

  if (action.type === "saveDiscoverySchedule") {
    if (!canConfigureCampaign(state, actor)) return { error: "This role cannot configure discovery schedules." }
    const campaign = workspaceCampaign(state, action.campaignId)
    if (!campaign) return { error: "Campaign is outside the selected client workspace." }
    const source = state.leadSources.find((row) => row.id === action.sourceId && row.clientId === state.selectedClientId)
    if (!source) return { error: "The selected source is not in this workspace." }
    const existing = state.discoverySchedules.find((row) => row.clientId === state.selectedClientId && row.campaignId === campaign.id && row.sourceId === source.id)
    if (existing) {
      existing.cadence = action.cadence
      existing.enabled = action.enabled
      existing.automaticExternalExecution = false
      existing.notes = "Local schedule configuration only. This is not a continuously running production scheduler. Automatic external execution stays disabled."
    } else {
      state.discoverySchedules.unshift(completeDiscoverySchedule({
        id: id("SCH"),
        clientId: state.selectedClientId,
        campaignId: campaign.id,
        sourceId: source.id,
        cadence: action.cadence,
        enabled: action.enabled,
      }))
    }
    activity(state, actor.id, `${actor.name} saved a local ${action.cadence} discovery schedule. Automatic external execution remains disabled.`)
    return {}
  }

  if (action.type === "evaluateDiscoverySchedules") {
    if (actor.role === "va") return { error: "A VA cannot evaluate discovery schedules." }
    const schedules = state.discoverySchedules.filter((row) => row.clientId === state.selectedClientId && row.enabled)
    let ran = 0
    for (const schedule of schedules) {
      schedule.lastEvaluatedAt = state.simulatedNow
      schedule.automaticExternalExecution = false
      const key = schedulePeriodKey(state.simulatedNow, schedule.cadence)
      if (schedule.lastRunKey === key) continue
      const source = state.leadSources.find((row) => row.id === schedule.sourceId && row.clientId === state.selectedClientId)
      const campaign = workspaceCampaign(state, schedule.campaignId)
      if (!source || !campaign) continue
      if (source.kind === "property_provider" || source.kind === "county_records" || source.state === "Not Configured" || source.state === "Unavailable") {
        schedule.lastRunKey = key
        activity(state, actor.id, `Schedule ${schedule.id} skipped external execution because no authorized live provider is configured.`)
        continue
      }
      if (source.kind !== "synthetic" && source.kind !== "existing_leads") {
        schedule.lastRunKey = key
        continue
      }
      const records = source.kind === "existing_leads" ? recordsFromLeads(state.leads, state.selectedClientId) : recordsFromSynthetic(state.selectedClientId)
      const committed = commitDiscovery(state, actor, campaign, source.id, records, schedule.id)
      schedule.lastRunKey = key
      schedule.lastRunId = committed.runId
      ran += 1
    }
    activity(state, actor.id, `${actor.name} evaluated local discovery schedules from the simulated clock. Runs started: ${ran}. This is not a production scheduler.`)
    return {}
  }

  return { error: "Unknown lead action." }
}

export function isLeadAction(type: string) {
  return LEAD_ACTIONS.has(type)
}

export type { CampaignReviewProcedure, LeadPermission, ProspectingCriteria }
