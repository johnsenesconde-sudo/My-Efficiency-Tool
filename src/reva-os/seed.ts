import { migrateDocuments } from "./document-center.ts"
import { migrateLeadFoundation } from "./lead-model.ts"
import type { AutomationCard, Client, ClientConfig, OsState, Person } from "./types.ts"
import { FOLDERS, NORTHLINE_STAGES, PURCHROCK_STAGES, workspaceConfigFor } from "./workspace-defaults.ts"

export { FOLDERS, PURCHROCK_STAGES }

const automations: AutomationCard[] = [
  {
    id: "acquisitions-call-analyst",
    name: "AI Acquisitions Call Analyst",
    description: "Analyzes a synthetic acquisitions transcript and returns seller facts for human review.",
    department: "Acquisitions",
    implemented: true,
    progress: "Local console implemented",
    testingStatus: "Live n8n pass not verified",
    integration: "Existing dashboard console",
    lastExecution: null,
    lastSuccess: null,
    durationMs: null,
    blockers: "Live webhook authentication and Five9 relay remain unverified.",
    required: "N8N_ANALYSIS_KEY and signed-in backend",
    version: "V2.0",
    humanReview: true,
  },
  {
    id: "dead-lead-reactivation",
    name: "AI Dead Lead Reactivation",
    description: "Ranks eligible synthetic dead leads and prepares internal recommendations only.",
    department: "Lead management",
    implemented: true,
    progress: "Local console implemented",
    testingStatus: "Live n8n pass not verified",
    integration: "Existing dashboard console",
    lastExecution: null,
    lastSuccess: null,
    durationMs: null,
    blockers: "A validated live report has not been received.",
    required: "N8N_REACTIVATION_KEY and signed-in backend",
    version: "V1.2",
    humanReview: true,
  },
  {
    id: "lead-list-enrichment",
    name: "Lead List Enrichment V2",
    description: "Normalizes uploaded lead lists and prepares public business-contact proposals for human review.",
    department: "Lead management",
    implemented: true,
    progress: "Local module implemented",
    testingStatus: "Mock path available; live webhook not registered",
    integration: "Authenticated backend JSON sheets contract",
    lastExecution: null,
    lastSuccess: null,
    durationMs: null,
    blockers: "Production POST reva-real-estate-leads/v2 is not registered. Activate the tested workflow in n8n and set N8N_LEAD_ENRICHMENT_KEY.",
    required: "N8N_LEAD_ENRICHMENT_KEY and signed-in backend",
    version: "V2.1",
    humanReview: true,
  },
  ...[
    ["motivated-seller-qualification", "Motivated Seller Qualification", "Lead management"],
    ["sop-configuration-assistant", "Client SOP Configuration Assistant", "Client configuration"],
    ["acquisition-handoff-auditor", "Acquisition Handoff Auditor", "Acquisitions"],
    ["revenue-leakage-auditor", "Revenue Leakage Auditor", "Operations"],
    ["crm-accuracy-auditor", "CRM Accuracy Auditor", "CRM"],
    ["contract-extraction", "Contract Extraction and Completeness Checker", "Transactions"],
    ["transaction-milestone-monitor", "Transaction Milestone Monitor", "Transactions"],
    ["client-accountability-analyst", "Client Accountability Analyst", "Client services"],
    ["executive-briefing-generator", "Executive Briefing Generator", "Executive"],
    ["operational-exception-monitor", "Operational Exception Monitor", "Operations"],
  ].map(([id, name, department]) => ({
    id,
    name,
    description: "Placeholder for a future automation. No workflow is connected.",
    department,
    implemented: false,
    progress: "Not Implemented",
    testingStatus: "Not Implemented",
    integration: "Not Implemented",
    lastExecution: null,
    lastSuccess: null,
    durationMs: null,
    blockers: "No workflow export is registered.",
    required: "A reviewed workflow export and backend contract",
    version: "None",
    humanReview: true,
  })),
]

function config(clientId: string, stages: readonly string[]): ClientConfig {
  return {
    clientId,
    version: 1,
    status: "Draft",
    stages: [...stages],
    folders: [...FOLDERS],
    escalationHours: { firstReminder: 2, secondReminder: 4, csm: 8, unresolved: 16 },
    notes: "Demonstration defaults only. These are not confirmed client policies.",
  }
}

export function seedOsState(): OsState {
  const now = "2026-12-21T14:00:00.000Z"
  const seedClients: Client[] = [
    { id: "purchrock", name: "PurchRock Demo", synthetic: true, timezone: "America/New_York", markets: ["Philadelphia", "South Jersey"], code: "PR", archived: false, onboardingStatus: "In progress", assignedVaId: "pr-va-acq", assignedCsmId: "pr-csm" },
    { id: "northline", name: "Northline Demo", synthetic: true, timezone: "America/Chicago", markets: ["Columbus"], code: "NL", archived: false, onboardingStatus: "Not started", assignedVaId: "nl-va", assignedCsmId: "nl-csm" },
  ]
  const seedPeople: Person[] = [
    { id: "pr-client", clientId: "purchrock", name: "Maya Chen", role: "client", title: "PurchRock owner", teamRole: "client_admin" },
    { id: "pr-va-acq", clientId: "purchrock", name: "Jordan Hale", role: "va", title: "Acquisitions VA", teamRole: "acquisition_specialist" },
    { id: "pr-va-tc", clientId: "purchrock", name: "Priya Shah", role: "va", title: "Transaction Coordination VA", teamRole: "transaction_coordinator" },
    { id: "pr-csm", clientId: "purchrock", name: "Alex Rivera", role: "csm", title: "Client Services Manager", teamRole: "csm" },
    { id: "nl-client", clientId: "northline", name: "Sam Ortega", role: "client", title: "Northline owner", teamRole: "client_admin" },
    { id: "nl-va", clientId: "northline", name: "Riley Quinn", role: "va", title: "Northline VA", teamRole: "va" },
    { id: "nl-csm", clientId: "northline", name: "Alex Rivera", role: "csm", title: "Client Services Manager", teamRole: "csm" },
  ]
  const state = {
    version: 2 as const,
    environment: "sandbox" as const,
    simulatedNow: now,
    selectedClientId: "purchrock",
    perspective: "client" as const,
    automationMode: "mock" as const,
    clients: seedClients,
    people: seedPeople,
    leads: [
      { id: "L-PR-001", clientId: "purchrock", dealId: "PR-2026-001", address: "18 Fictional Lane, Philadelphia", seller: "Taylor Brooks", source: "Direct mail", permission: "approved", qualified: false, stage: "New Lead" },
      { id: "L-PR-002", clientId: "purchrock", dealId: "PR-2026-002", address: "44 Demo Street, Camden", seller: "Morgan Ellis", source: "PPC", permission: "unknown", qualified: true, stage: "Qualified" },
      { id: "L-PR-003", clientId: "purchrock", dealId: "PR-2026-003", address: "123 Sample Street, Philadelphia", seller: "Casey Nguyen", source: "Referral", permission: "approved", qualified: true, stage: "Under Evaluation" },
      { id: "L-PR-004", clientId: "purchrock", dealId: "PR-2026-004", address: "9 Test Court, Cherry Hill", seller: "Jamie Patel", source: "Cold call", permission: "approved", qualified: true, stage: "Offer Submitted" },
      { id: "L-PR-005", clientId: "purchrock", dealId: "PR-2026-005", address: "70 Placeholder Road, Philadelphia", seller: "Avery Kim", source: "Direct mail", permission: "approved", qualified: true, stage: "Under Contract" },
      { id: "L-PR-006", clientId: "purchrock", dealId: "PR-2026-006", address: "2 Closed Example Ave, Philadelphia", seller: "Robin Shaw", source: "Referral", permission: "approved", qualified: true, stage: "Closed" },
      { id: "L-NL-001", clientId: "northline", dealId: "NL-2026-001", address: "5 Isolation Way, Columbus", seller: "Chris Nolan", source: "Website", permission: "approved", qualified: false, stage: "New Lead" },
    ],
    deals: [
      { id: "PR-2026-001", clientId: "purchrock", address: "18 Fictional Lane, Philadelphia", seller: "Taylor Brooks", source: "Direct mail", stage: "New Lead", vaId: "pr-va-acq", acquisitionsId: "pr-va-acq", coordinatorId: "pr-va-tc", blocked: false, blockedReason: null, askingPrice: 210000, workflowVersion: 1 },
      { id: "PR-2026-002", clientId: "purchrock", address: "44 Demo Street, Camden", seller: "Morgan Ellis", source: "PPC", stage: "Qualified", vaId: "pr-va-acq", acquisitionsId: "pr-va-acq", coordinatorId: "pr-va-tc", blocked: false, blockedReason: null, askingPrice: 175000, workflowVersion: 1 },
      { id: "PR-2026-003", clientId: "purchrock", address: "123 Sample Street, Philadelphia", seller: "Casey Nguyen", source: "Referral", stage: "Under Evaluation", vaId: "pr-va-acq", acquisitionsId: "pr-va-acq", coordinatorId: "pr-va-tc", blocked: false, blockedReason: null, askingPrice: 185000, workflowVersion: 1 },
      { id: "PR-2026-004", clientId: "purchrock", address: "9 Test Court, Cherry Hill", seller: "Jamie Patel", source: "Cold call", stage: "Offer Submitted", vaId: "pr-va-acq", acquisitionsId: "pr-va-acq", coordinatorId: "pr-va-tc", blocked: false, blockedReason: null, askingPrice: 240000, workflowVersion: 1 },
      { id: "PR-2026-005", clientId: "purchrock", address: "70 Placeholder Road, Philadelphia", seller: "Avery Kim", source: "Direct mail", stage: "Under Contract", vaId: "pr-va-tc", acquisitionsId: "pr-va-acq", coordinatorId: "pr-va-tc", blocked: true, blockedReason: "Inspection report is missing.", askingPrice: 198000, workflowVersion: 1 },
      { id: "PR-2026-006", clientId: "purchrock", address: "2 Closed Example Ave, Philadelphia", seller: "Robin Shaw", source: "Referral", stage: "Closed", vaId: "pr-va-tc", acquisitionsId: "pr-va-acq", coordinatorId: "pr-va-tc", blocked: false, blockedReason: null, askingPrice: 160000, workflowVersion: 1 },
      { id: "NL-2026-001", clientId: "northline", address: "5 Isolation Way, Columbus", seller: "Chris Nolan", source: "Website", stage: "New Lead", vaId: "nl-va", acquisitionsId: "nl-va", coordinatorId: "nl-va", blocked: false, blockedReason: null, askingPrice: 150000, workflowVersion: 1 },
    ],
    tasks: [
      { id: "T-1001", clientId: "purchrock", dealId: "PR-2026-003", title: "Prepare underwriting packet", description: "Assemble fictional comps and a proposed analysis for client review.", assignedTo: "pr-va-acq", createdBy: "pr-client", priority: "High", dueAt: "2026-12-22T21:00:00.000Z", status: "Assigned", waitingOn: "VA", evidence: null, acknowledged: false, createdAt: now },
      { id: "T-1002", clientId: "purchrock", dealId: "PR-2026-004", title: "Review offer draft", description: "Client review of the fictional offer package.", assignedTo: "pr-client", createdBy: "pr-va-acq", priority: "Urgent", dueAt: "2026-12-20T21:00:00.000Z", status: "Submitted for Review", waitingOn: "Client", evidence: "Synthetic offer draft v1", acknowledged: true, createdAt: "2026-12-19T15:00:00.000Z" },
      { id: "T-1003", clientId: "purchrock", dealId: "PR-2026-005", title: "Collect inspection report", description: "Required due diligence document is missing.", assignedTo: "pr-va-tc", createdBy: "pr-csm", priority: "Urgent", dueAt: "2026-12-20T18:00:00.000Z", status: "Blocked", waitingOn: "Third Party", evidence: null, acknowledged: true, createdAt: "2026-12-18T15:00:00.000Z" },
      { id: "T-NL-1", clientId: "northline", dealId: "NL-2026-001", title: "Northline intake call", description: "Isolated Northline task.", assignedTo: "nl-va", createdBy: "nl-client", priority: "Medium", dueAt: "2026-12-23T21:00:00.000Z", status: "Assigned", waitingOn: "VA", evidence: null, acknowledged: false, createdAt: now },
    ],
    messages: [
      { id: "M-1", clientId: "purchrock", dealId: "PR-2026-003", taskId: "T-1001", approvalId: null, fromId: "pr-client", body: "Please use the fictional comps in the sample packet. This is synthetic test data.", internal: false, createdAt: now, readBy: ["pr-client"] },
      { id: "M-NL-1", clientId: "northline", dealId: "NL-2026-001", taskId: "T-NL-1", approvalId: null, fromId: "nl-client", body: "Northline-only instruction. PurchRock users must not see this.", internal: false, createdAt: now, readBy: ["nl-client"] },
    ],
    documents: [
      { id: "D-1", clientId: "purchrock", dealId: "PR-2026-005", folder: "01_Purchase_Contracts", name: "sample-purchase-agreement.txt", version: 1, status: "Uploaded", content: "SYNTHETIC TEST DOCUMENT. Not a real contract.", uploadedBy: "pr-va-tc", updatedAt: now },
      { id: "D-2", clientId: "purchrock", dealId: "PR-2026-005", folder: "02_Due_Diligence_&_Inspections", name: "inspection-report.txt", version: 0, status: "Missing", content: "", uploadedBy: null, updatedAt: now },
      { id: "D-NL-1", clientId: "northline", dealId: "NL-2026-001", folder: "03_Photos_&_Marketing", name: "northline-sample.txt", version: 1, status: "Uploaded", content: "Northline synthetic document.", uploadedBy: "nl-va", updatedAt: now },
    ],
    approvals: [
      { id: "AP-1001", clientId: "purchrock", dealId: "PR-2026-004", taskId: "T-1002", type: "Purchase offer review", submittedBy: "pr-va-acq", approverId: "pr-client", version: 1, submission: "Synthetic offer draft v1", status: "Pending Review", submittedAt: "2026-12-19T16:00:00.000Z", decidedAt: null, comments: [] },
    ],
    notifications: [
      { id: "N-1", clientId: "purchrock", userId: "pr-client", role: "client", title: "Contract requires approval", body: "AP-1001 is waiting for a client decision.", priority: "Urgent", actionRequired: true, read: false, resolved: false, href: "approvals", dedupeKey: "approval-pending:AP-1001:pr-client", createdAt: "2026-12-19T16:00:00.000Z" },
      { id: "N-2", clientId: "purchrock", userId: "pr-va-acq", role: "va", title: "New task assigned", body: "T-1001 Prepare underwriting packet.", priority: "High", actionRequired: true, read: false, resolved: false, href: "tasks", dedupeKey: "task-assigned:T-1001:pr-va-acq", createdAt: now },
      { id: "N-3", clientId: "purchrock", userId: "pr-csm", role: "csm", title: "Deal blocked", body: "PR-2026-005 is blocked because the inspection report is missing.", priority: "High", actionRequired: true, read: false, resolved: false, href: "deals", dedupeKey: "deal-blocked:PR-2026-005:pr-csm", createdAt: now },
    ],
    activities: [
      { id: "A-1", clientId: "purchrock", dealId: "PR-2026-005", taskId: "T-1003", actorId: "pr-csm", text: "Deal blocked pending missing inspection report. Synthetic seed event.", createdAt: now },
    ],
    automations,
    configs: [config("purchrock", PURCHROCK_STAGES), config("northline", NORTHLINE_STAGES)],
    workspaceConfigs: [
      workspaceConfigFor(seedClients[0], "purchrock"),
      workspaceConfigFor(seedClients[1], "northline"),
    ],
    configVersions: [],
    reminderLog: [],
    contacts: [],
    properties: [],
    leadSources: [],
    campaigns: [],
    opportunities: [],
    discoveryRuns: [],
    discoverySchedules: [],
    datasetImports: [],
    adapterUsage: [],
  }
  const migrated = migrateLeadFoundation(state as unknown as OsState)
  return { ...migrated, documents: migrateDocuments(migrated.documents) }
}
