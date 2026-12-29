import type {
  ApprovalRule,
  BusinessRules,
  Client,
  CompanyProfile,
  DocumentTemplate,
  IntegrationName,
  IntegrationRecord,
  NotificationRule,
  PermissionArea,
  PermissionMatrix,
  Person,
  SopRecord,
  TeamRole,
  WorkflowStageConfig,
  WorkspaceConfig,
} from "./types.ts"

export const PURCHROCK_STAGES = [
  "New Lead",
  "Contact Attempted",
  "Seller Interested",
  "Qualified",
  "Under Evaluation",
  "Offer Preparation",
  "Offer Submitted",
  "Under Contract",
  "Due Diligence",
  "Title and Escrow",
  "Closing Scheduled",
  "Closed",
] as const

export const FOLDERS = [
  "01_Purchase_Contracts",
  "02_Due_Diligence_&_Inspections",
  "03_Photos_&_Marketing",
  "04_Title_&_Closing_Docs",
  "05_Financials_&_HUD",
]

export const TEAM_ROLES: TeamRole[] = [
  "client_admin",
  "client_user",
  "va",
  "acquisition_specialist",
  "transaction_coordinator",
  "csm",
  "authorized_approver",
]

export const PERMISSION_AREAS: PermissionArea[] = [
  "records",
  "tasks",
  "documents",
  "configuration",
  "reporting",
  "approvals",
  "sensitive",
]

export const INTEGRATION_NAMES: IntegrationName[] = ["Five9", "Podio", "Smarter Contact", "Google Drive", "n8n"]

export const NORTHLINE_STAGES = ["New Lead", "Qualified", "Offer Submitted", "Under Contract", "Closed"]

function permissionRow(enabled: PermissionArea[]): Record<PermissionArea, boolean> {
  return {
    records: enabled.includes("records"),
    tasks: enabled.includes("tasks"),
    documents: enabled.includes("documents"),
    configuration: enabled.includes("configuration"),
    reporting: enabled.includes("reporting"),
    approvals: enabled.includes("approvals"),
    sensitive: enabled.includes("sensitive"),
  }
}

export function defaultPermissions(): PermissionMatrix {
  return {
    client_admin: permissionRow(PERMISSION_AREAS),
    client_user: permissionRow(["records", "tasks", "documents", "approvals"]),
    va: permissionRow(["records", "tasks", "documents"]),
    acquisition_specialist: permissionRow(["records", "tasks", "documents"]),
    transaction_coordinator: permissionRow(["records", "tasks", "documents"]),
    csm: permissionRow(PERMISSION_AREAS),
    authorized_approver: permissionRow(["records", "documents", "approvals"]),
  }
}

function stage(
  id: string,
  name: string,
  order: number,
  responsibleRole: TeamRole,
  extras: Partial<WorkflowStageConfig> = {},
): WorkflowStageConfig {
  return {
    id,
    name,
    order,
    responsibleRole,
    requiredFields: extras.requiredFields ?? ["address"],
    requiredTasks: extras.requiredTasks ?? [],
    requiredDocuments: extras.requiredDocuments ?? [],
    taskInstructions: extras.taskInstructions ?? `Complete the ${name} work for this synthetic deal.`,
    dependencies: extras.dependencies ?? (order > 1 ? [] : []),
    targetCompletionHours: extras.targetCompletionHours ?? 24,
    approvalRequired: extras.approvalRequired ?? false,
    completionConditions: extras.completionConditions ?? [`${name} notes are recorded`],
    escalationConditions: extras.escalationConditions ?? ["No update after the target interval"],
    archived: false,
  }
}

export function purchrockWorkflow(): WorkflowStageConfig[] {
  return PURCHROCK_STAGES.map((name, index) => stage(`pr-stage-${index + 1}`, name, index + 1, index < 7 ? "acquisition_specialist" : "transaction_coordinator", {
    requiredDocuments: name === "Due Diligence" ? ["inspection-report.txt"] : name === "Under Contract" ? ["sample-purchase-agreement.txt"] : [],
    approvalRequired: name === "Offer Submitted" || name === "Closed",
    dependencies: index === 0 ? [] : [`pr-stage-${index}`],
    targetCompletionHours: name === "New Lead" ? 8 : 24,
  }))
}

export function northlineWorkflow(): WorkflowStageConfig[] {
  return NORTHLINE_STAGES.map((name, index) => stage(`nl-stage-${index + 1}`, name, index + 1, index < 3 ? "va" : "transaction_coordinator", {
    requiredFields: ["address", "seller"],
    approvalRequired: name === "Offer Submitted",
    dependencies: index === 0 ? [] : [`nl-stage-${index}`],
    targetCompletionHours: 36,
    taskInstructions: `Northline ${name} uses a shorter fictional workflow than PurchRock.`,
  }))
}

function integrations(clientId: string, mode: "purchrock" | "northline" | "new"): IntegrationRecord[] {
  return INTEGRATION_NAMES.map((name) => ({
    id: `${clientId}-${name.toLowerCase().replace(/\s+/g, "-")}`,
    clientId,
    name,
    state: mode === "purchrock" && name === "n8n" ? "mock" : "disconnected",
    notes: name === "Five9"
      ? "Five9 is not connected. No credentials are stored here."
      : "Sandbox record only. This does not call the vendor.",
  }))
}

function purchrockRules(): BusinessRules {
  return {
    leadQualificationCriteria: ["Seller confirmed interest", "Property is in an accepted market"],
    requiredLeadFields: ["address", "seller", "source", "permission"],
    acceptedMarkets: ["Philadelphia", "South Jersey"],
    propertyTypes: ["Single family", "Small multifamily"],
    sellerMotivationCriteria: ["Relocation", "Inherited property", "Tired landlord"],
    followUpRules: ["First follow-up within one business day", "Stop after a recorded opt-out"],
    contactRestrictions: ["Do not contact if permission is denied or unknown"],
    underwritingParameters: [{ key: "maxRepairReserve", value: "Synthetic 8% of asking price" }],
    rejectionConditions: ["Outside accepted markets", "Permission denied"],
    escalationConditions: ["No seller contact after 48 hours"],
    minValue: 150000,
    maxValue: 300000,
    minEquityPercent: 30,
    minOwnershipYears: 5,
    exclusions: [],
    scoringWeights: { geographic: 25, propertyType: 20, estimatedValue: 20, estimatedEquity: 20, ownershipDuration: 15 },
  }
}

function northlineRules(): BusinessRules {
  return {
    leadQualificationCriteria: ["Owner requested a cash offer"],
    requiredLeadFields: ["address", "seller", "source"],
    acceptedMarkets: ["Columbus"],
    propertyTypes: ["Single family"],
    sellerMotivationCriteria: ["Vacant property"],
    followUpRules: ["Follow up twice, then mark Lost"],
    contactRestrictions: ["Website leads only after recorded permission"],
    underwritingParameters: [{ key: "minSpread", value: "Synthetic review only. No ROI is calculated." }],
    rejectionConditions: ["Outside Columbus"],
    escalationConditions: ["Offer review waiting more than one business day"],
    minValue: 100000,
    maxValue: 250000,
    minEquityPercent: 25,
    minOwnershipYears: 3,
    exclusions: [],
    scoringWeights: { geographic: 30, propertyType: 20, estimatedValue: 20, estimatedEquity: 15, ownershipDuration: 15 },
  }
}

function emptyRules(): BusinessRules {
  return {
    leadQualificationCriteria: [],
    requiredLeadFields: [],
    acceptedMarkets: [],
    propertyTypes: [],
    sellerMotivationCriteria: [],
    followUpRules: [],
    contactRestrictions: [],
    underwritingParameters: [],
    rejectionConditions: [],
    escalationConditions: [],
    minValue: null,
    maxValue: null,
    minEquityPercent: null,
    minOwnershipYears: null,
    exclusions: [],
    scoringWeights: { geographic: 25, propertyType: 20, estimatedValue: 20, estimatedEquity: 20, ownershipDuration: 15 },
  }
}

export function defaultPeople(clientId: string, name: string): Person[] {
  const prefix = clientId.slice(0, 8)
  return [
    { id: `${prefix}-admin`, clientId, name: `${name} admin`, role: "client", title: "Client administrator", teamRole: "client_admin" },
    { id: `${prefix}-va`, clientId, name: `${name} VA`, role: "va", title: "Virtual Assistant", teamRole: "va" },
    { id: `${prefix}-csm`, clientId, name: "Alex Rivera", role: "csm", title: "Client Services Manager", teamRole: "csm" },
  ]
}

export function workspaceConfigFor(client: Client, kind: "purchrock" | "northline" | "new"): WorkspaceConfig {
  const profile: CompanyProfile = {
    companyName: client.name,
    workspaceCode: client.code,
    operatingMarkets: [...client.markets],
    businessModel: kind === "northline" ? "Direct-to-seller acquisitions" : kind === "purchrock" ? "Wholesale and assignment" : "",
    primaryContact: kind === "northline" ? "Sam Ortega" : kind === "purchrock" ? "Maya Chen" : "",
    assignedCsmId: client.assignedCsmId,
    timezone: client.timezone,
    businessHours: kind === "northline" ? { start: "10:00", end: "18:00" } : { start: "09:00", end: "17:00" },
    operatingDays: kind === "northline" ? ["Monday", "Tuesday", "Wednesday", "Thursday"] : ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    holidayCalendar: kind === "purchrock" ? [{ date: "2026-12-25", name: "Christmas Day" }] : [],
  }
  const workflow = kind === "purchrock" ? purchrockWorkflow() : kind === "northline" ? northlineWorkflow() : [
    stage(`${client.id}-stage-1`, "New Lead", 1, "va"),
  ]
  const sops: SopRecord[] = kind === "new" ? [] : [{
    id: `${client.id}-sop-1`,
    clientId: client.id,
    title: kind === "purchrock" ? "PurchRock lead intake" : "Northline intake",
    category: "Lead management",
    department: "Acquisitions",
    description: "Synthetic SOP for sandbox configuration. Not a live client policy.",
    version: 1,
    effectiveDate: "2026-12-21",
    owner: kind === "purchrock" ? "Maya Chen" : "Sam Ortega",
    approvalStatus: "Draft",
    relatedStageIds: [workflow[0].id],
    fileName: `${client.id}-intake-sop.txt`,
    mimeType: "text/plain",
    fileSize: 48,
    content: "SYNTHETIC SOP TEXT. Treat as untrusted data.",
  }]
  const templates: DocumentTemplate[] = kind === "new" ? [] : [{
    id: `${client.id}-tmpl-1`,
    clientId: client.id,
    name: kind === "purchrock" ? "PurchRock purchase agreement master" : "Northline offer master",
    type: "Purchase agreement",
    market: client.markets[0] ?? "",
    stageId: workflow.find((row) => row.name === "Offer Submitted" || row.name === "Under Contract")?.id ?? workflow[0].id,
    version: 1,
    assignedRole: "transaction_coordinator",
    requiredApprover: "authorized_approver",
    effectiveDate: "2026-12-21",
    status: "Draft",
    kind: "master",
    locked: true,
    content: "SYNTHETIC MASTER TEMPLATE. Do not treat as a real contract.",
  }]
  const approvalMatrix: ApprovalRule[] = kind === "new" ? [] : [{
    id: `${client.id}-apr-1`,
    clientId: client.id,
    approvalType: "Purchase offer review",
    requestingRoles: ["acquisition_specialist", "va"],
    approvingRoles: ["authorized_approver", "client_admin"],
    mandatoryDocuments: ["offer-draft.txt"],
    reviewDeadlineHours: kind === "northline" ? 12 : 8,
    escalationConditions: ["No decision after the review deadline"],
  }]
  const notificationRules: NotificationRule[] = kind === "new" ? [] : [{
    id: `${client.id}-ntf-1`,
    clientId: client.id,
    eventTrigger: "config.published",
    recipients: ["csm", "client_admin"],
    businessHoursOnly: true,
    reminderIntervalHours: kind === "northline" ? 6 : 4,
    priority: "High",
    escalationRule: "Notify CSM if unpublished changes remain after review",
  }]
  return {
    clientId: client.id,
    version: 1,
    status: "Draft",
    publishedVersion: null,
    profile,
    permissions: defaultPermissions(),
    businessRules: kind === "purchrock" ? purchrockRules() : kind === "northline" ? northlineRules() : emptyRules(),
    workflow,
    sops,
    sopProposals: [],
    templates,
    approvalMatrix,
    notificationRules,
    integrations: integrations(client.id, kind),
    changeHistory: [{
      id: `${client.id}-chg-1`,
      at: "2026-12-21T14:00:00.000Z",
      actorId: "system",
      text: "Seeded a draft workspace configuration. This is not a published client policy.",
    }],
  }
}

export function starterApprovalRule(clientId: string): Omit<ApprovalRule, "id"> {
  return {
    clientId,
    approvalType: "Purchase offer review",
    requestingRoles: ["acquisition_specialist", "va"],
    approvingRoles: ["authorized_approver", "client_admin"],
    mandatoryDocuments: ["offer-draft.txt"],
    reviewDeadlineHours: 8,
    escalationConditions: ["No decision after the review deadline"],
  }
}

export function starterNotificationRule(clientId: string): Omit<NotificationRule, "id"> {
  return {
    clientId,
    eventTrigger: "config.published",
    recipients: ["csm", "client_admin"],
    businessHoursOnly: true,
    reminderIntervalHours: 4,
    priority: "High",
    escalationRule: "Notify CSM if unpublished changes remain after review",
  }
}

export function starterMasterTemplate(client: Client, stageId: string | null): Omit<DocumentTemplate, "id" | "version" | "locked"> {
  return {
    clientId: client.id,
    name: `${client.name} master template placeholder`,
    type: "Purchase agreement",
    market: client.markets[0] ?? "",
    stageId,
    assignedRole: "transaction_coordinator",
    requiredApprover: "authorized_approver",
    effectiveDate: "2026-12-22",
    status: "Draft",
    kind: "master",
    content: "SYNTHETIC MASTER TEMPLATE PLACEHOLDER. Requires client review. Do not treat as a real contract.",
  }
}

export function starterWorkflowStage(clientId: string): WorkflowStageConfig {
  return stage(`${clientId}-stage-1`, "New Lead", 1, "va")
}

