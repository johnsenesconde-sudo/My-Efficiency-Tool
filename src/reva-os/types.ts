export type Role = "client" | "va" | "csm"
export type TeamRole =
  | "client_admin"
  | "client_user"
  | "va"
  | "acquisition_specialist"
  | "transaction_coordinator"
  | "csm"
  | "authorized_approver"
export type PermissionArea = "records" | "tasks" | "documents" | "configuration" | "reporting" | "approvals" | "sensitive"
export type ConfigLifecycle = "Draft" | "Under Review" | "Approved" | "Published" | "Archived"
export type OnboardingStatus = "Not started" | "In progress" | "Ready for review" | "Complete"
export type IntegrationName = "Five9" | "Podio" | "Smarter Contact" | "Google Drive" | "n8n"
export type IntegrationState = "mock" | "disconnected" | "authorized_test"
export type AutomationMode = "mock" | "connected_test"
export type TaskStatus =
  | "Not Started"
  | "Assigned"
  | "In Progress"
  | "Awaiting Client"
  | "Awaiting VA"
  | "Awaiting Third Party"
  | "Submitted for Review"
  | "Revision Required"
  | "Blocked"
  | "Completed"
  | "Cancelled"
export type ApprovalStatus = "Draft" | "Pending Review" | "Approved" | "Rejected" | "Revision Requested" | "Withdrawn" | "Expired"
export type DealStage =
  | "New Lead"
  | "Contact Attempted"
  | "Seller Interested"
  | "Qualified"
  | "Under Evaluation"
  | "Offer Preparation"
  | "Offer Submitted"
  | "Under Contract"
  | "Due Diligence"
  | "Title and Escrow"
  | "Closing Scheduled"
  | "Closed"
  | "Lost"
  | "Disqualified"
  | "On Hold"
  | "Cancelled"

export type Client = {
  id: string
  name: string
  synthetic: true
  timezone: string
  markets: string[]
  code: string
  archived: boolean
  onboardingStatus: OnboardingStatus
  assignedVaId: string | null
  assignedCsmId: string | null
}

export type Person = {
  id: string
  clientId: string
  name: string
  role: Role
  title: string
  teamRole: TeamRole
}

export type LeadPermission = "approved" | "unknown" | "denied"
export type LeadReviewStatus = "none" | "pending" | "approved" | "rejected" | "restricted"
export type LeadSourceState = "Connected" | "Mock" | "Not Configured" | "Unavailable"
export type OpportunityStatus =
  | "Discovered"
  | "Pending verification"
  | "Verified"
  | "Pending approval"
  | "Approved"
  | "Rejected"
  | "Restricted"
  | "Transferred to Lead Management"
export type OpportunityMatch = "matching" | "nonmatching" | "review"
export type CampaignStatus = "Draft" | "Published" | "Archived"
export type CampaignReviewProcedure = "csm" | "client" | "csm_then_client"

export type LeadProvenance = {
  sourceType: string
  sourceId: string
  originalRecordId: string
  importedAt: string
}

export type LeadActivity = {
  id: string
  actorId: string
  text: string
  createdAt: string
}

export type Lead = {
  id: string
  clientId: string
  dealId: string
  address: string
  seller: string
  source: string
  permission: LeadPermission
  qualified: boolean
  stage: string
  contactId: string
  propertyId: string
  campaignId: string | null
  assignedVaId: string | null
  status: string
  qualificationScore: number | null
  contactRestrictions: string[]
  provenance: LeadProvenance
  lastContactAt: string | null
  nextFollowUpAt: string | null
  reviewStatus: LeadReviewStatus
  aiFindings: string[]
  activity: LeadActivity[]
  sellerMotivation: string | null
  askingPrice: number | null
  propertyCondition: string | null
  sellingTimeline: string | null
  decisionMaker: string | null
}

export type LeadContact = {
  id: string
  clientId: string
  name: string
  phone: string | null
  email: string | null
  permission: LeadPermission
  restrictions: string[]
}

export type LeadProperty = {
  id: string
  clientId: string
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
}

export type LeadSourceAuthorization = "authorized_local" | "not_authorized" | "pending_approval"
export type LeadSourceDuplicatePolicy = "independent_until_reviewed"

export type LeadSourceError = {
  at: string
  message: string
}

export type LeadSource = {
  id: string
  clientId: string
  name: string
  kind: string
  state: LeadSourceState
  enabled: boolean
  notes: string
  providerName: string
  authorizationStatus: LeadSourceAuthorization
  connectionStatus: LeadSourceState
  lastSuccessfulImport: string | null
  fieldMapping: Record<string, string>
  dataProvenance: string
  usageRestrictions: string[]
  duplicatePolicy: LeadSourceDuplicatePolicy
  errorHistory: LeadSourceError[]
}

export type ScoringWeights = {
  geographic: number
  propertyType: number
  estimatedValue: number
  estimatedEquity: number
  ownershipDuration: number
}

export type ProspectingCriteria = {
  states: string[]
  counties: string[]
  cities: string[]
  zips: string[]
  markets: string[]
  propertyTypes: string[]
  minValue: number | null
  maxValue: number | null
  minEquityPercent: number | null
  minOwnershipYears: number | null
  propertyCondition: string | null
  absenteeOwner: boolean | null
  vacant: boolean | null
  listingStatus: string | null
  exclusions: string[]
  weights: ScoringWeights
}

export type CampaignVersion = {
  version: number
  status: CampaignStatus
  criteria: ProspectingCriteria
  savedAt: string
  savedBy: string
}

export type ProspectingCampaign = {
  id: string
  clientId: string
  name: string
  status: CampaignStatus
  version: number
  publishedVersion: number | null
  sourceId: string
  targetCount: number
  assignedVaId: string | null
  reviewProcedure: CampaignReviewProcedure
  criteria: ProspectingCriteria
  versions: CampaignVersion[]
  createdAt: string
  updatedAt: string
}

export type ScoreFactor = {
  factor: string
  sourceValue: string
  weight: number
  points: number
  missing: boolean
  explanation: string
}

export type Opportunity = {
  id: string
  clientId: string
  campaignId: string
  runId: string
  sourceId: string
  sourceRecordId: string
  contactId: string | null
  propertyId: string | null
  existingLeadId: string | null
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
  match: OpportunityMatch
  score: number
  scoreVersion: string
  factors: ScoreFactor[]
  missing: string[]
  conflicts: string[]
  duplicateCandidateIds: string[]
  status: OpportunityStatus
  original: Record<string, string>
  reviewComments: { actorId: string; text: string; at: string }[]
  reviewedBy: string | null
  transferredLeadId: string | null
  assignedVaId: string | null
  createdAt: string
  businessRuleVersion: number | null
  businessRuleOrigin: "current" | "published_snapshot" | "never_published" | "none"
  qualificationExplanation: string[]
}

export type DiscoveryRun = {
  id: string
  clientId: string
  campaignId: string
  sourceId: string
  mode: "mock"
  status: "completed" | "failed"
  criteriaVersion: number
  counts: {
    reviewed: number
    matching: number
    nonmatching: number
    duplicates: number
    missing: number
    restricted: number
    pendingVerification: number
    pendingApproval: number
  }
  createdAt: string
  createdBy: string
  externalCalls: 0
  synthetic: boolean
  businessRuleVersion: number | null
  scheduleId: string | null
}

export type Deal = {
  id: string
  clientId: string
  address: string
  seller: string
  source: string
  stage: string
  vaId: string
  acquisitionsId: string
  coordinatorId: string
  blocked: boolean
  blockedReason: string | null
  askingPrice: number | null
  workflowVersion: number
}

export type Task = {
  id: string
  clientId: string
  dealId: string | null
  title: string
  description: string
  assignedTo: string
  createdBy: string
  priority: "Low" | "Medium" | "High" | "Urgent"
  dueAt: string
  status: TaskStatus
  waitingOn: "Client" | "CSM" | "VA" | "Third Party" | "Automation" | null
  evidence: string | null
  acknowledged: boolean
  createdAt: string
}

export type Message = {
  id: string
  clientId: string
  dealId: string | null
  taskId: string | null
  approvalId: string | null
  fromId: string
  body: string
  internal: boolean
  createdAt: string
  readBy: string[]
}

export type DocumentCategory =
  | "Purchase Contracts"
  | "Due Diligence and Inspections"
  | "Property Photos and Marketing"
  | "Title and Closing Documents"
  | "Financials and Settlement Statements"
  | "Disclosures"
  | "Other Documents"

export type DocumentFileKind = "pdf" | "docx" | "image" | "legacy-text"

export type DocumentComment = {
  id: string
  authorId: string
  text: string
  kind: "comment" | "submission" | "revision" | "approval"
  createdAt: string
}

export type DocumentVersion = {
  version: number
  storageId: string | null
  fileName: string
  mimeType: string | null
  sizeBytes: number | null
  uploadedBy: string | null
  uploadedAt: string
  kind: DocumentFileKind | null
}

export type ContractFieldKey =
  | "buyerNames"
  | "sellerNames"
  | "propertyAddress"
  | "purchasePrice"
  | "earnestMoney"
  | "effectiveDate"
  | "closingDate"
  | "inspectionPeriod"
  | "contingencies"
  | "signatureIndicators"
  | "referencedDisclosures"

export type FindingConfidence = "verified" | "uncertain" | "missing"
export type FindingReviewStatus = "pending_review" | "confirmed" | "corrected" | "rejected" | "needs_re_review" | "superseded"
export type ContractFindingKind = "field" | "missing_information" | "conflicting_dates" | "ocr_required" | "unsupported" | "instruction_ignored" | "legal_disclaimer"

export type ContractExtractedField = {
  key: ContractFieldKey
  label: string
  value: string | null
  confidence: FindingConfidence
  evidence: string
  documentId: string
  version: number
  sourceExcerpt: string
}

export type ContractFinding = {
  id: string
  documentId: string
  version: number
  kind: ContractFindingKind
  fieldKey: ContractFieldKey | null
  label: string
  detail: string
  evidence: string
  confidence: FindingConfidence
  status: FindingReviewStatus
  originalValue: string | null
  correctedValue: string | null
  reviewedBy: string | null
  reviewedAt: string | null
  reviewComment: string | null
}

export type ProposedFollowUp = {
  id: string
  documentId: string
  version: number
  title: string
  description: string
  dueAt: string | null
  assignedTo: string | null
  status: "pending_approval" | "approved" | "rejected" | "superseded"
  createdTaskId: string | null
  decidedBy: string | null
  decidedAt: string | null
  decisionComment: string | null
}

export type ContractAnalysisRun = {
  id: string
  documentId: string
  version: number
  mode: "mock"
  startedAt: string
  completedAt: string
  actorId: string
  extractionStatus: "not_started" | "pending_human_review" | "verified" | "ocr_required" | "unsupported" | "needs_re_review"
  ocrRequired: boolean
  unsupported: boolean
  legalDetermination: false
  externalCalls: 0
  paidAiCalls: 0
  sourceText: string
  notes: string[]
}

export type DocumentExtraction = {
  text: string
  ocrRequired: boolean
  unsupported: boolean
  reason: string | null
  kind: DocumentFileKind | null
}

export type DocumentIntelligence = {
  extractionStatus: "not_started" | "pending_human_review" | "verified" | "ocr_required" | "unsupported" | "needs_re_review"
  fields: { key: string; value: string; evidence: string }[]
  missingSignatures: { label: string; evidence: string }[]
  missingRequirements: { label: string; evidence: string }[]
  dates: { label: string; value: string; evidence: string }[]
  contingencies: { label: string; status: string; evidence: string }[]
  checklist: { label: string; satisfied: boolean; evidence: string }[]
  findings: { label: string; evidence: string; verified: boolean }[]
  humanVerified: boolean
  analysisMode?: "mock" | null
  currentVersion?: number | null
  ocrRequired?: boolean
  extractedText?: string
  extractedFields?: ContractExtractedField[]
  reviewQueue?: ContractFinding[]
  proposedFollowUps?: ProposedFollowUp[]
  analysisHistory?: ContractAnalysisRun[]
  legalDisclaimer?: string
  lastAnalyzedAt?: string | null
  lastAnalyzedVersion?: number | null
}

export type DocumentRecord = {
  id: string
  clientId: string
  dealId: string
  folder: string
  name: string
  version: number
  status: "Missing" | "Uploaded" | "In Review" | "Approved" | "Revision Required"
  content: string
  uploadedBy: string | null
  updatedAt: string
  category?: DocumentCategory
  comments?: DocumentComment[]
  versions?: DocumentVersion[]
  submittedBy?: string | null
  reviewerId?: string | null
  approvalId?: string | null
  storageId?: string | null
  mimeType?: string | null
  sizeBytes?: number | null
  sanitizedFileName?: string | null
  originalFileName?: string | null
  fileKind?: DocumentFileKind | null
  intelligence?: DocumentIntelligence
}

export type Approval = {
  id: string
  clientId: string
  dealId: string
  taskId: string | null
  type: string
  submittedBy: string
  approverId: string
  version: number
  submission: string
  status: ApprovalStatus
  submittedAt: string
  decidedAt: string | null
  comments: string[]
}

export type NotificationKind = "notice" | "reminder" | "escalation"
export type NotificationDeliveryStatus = "deferred" | "delivered"
export type NotificationRelatedType = "task" | "approval" | "document" | "deal" | "workspace" | "lead" | "opportunity" | "campaign"

export type Notification = {
  id: string
  clientId: string
  userId: string
  role: Role
  title: string
  body: string
  priority: "Low" | "Medium" | "High" | "Urgent"
  actionRequired: boolean
  read: boolean
  resolved: boolean
  href: string
  dedupeKey: string
  createdAt: string
  kind?: NotificationKind
  deliveryStatus?: NotificationDeliveryStatus
  relatedType?: NotificationRelatedType
  relatedId?: string
  relatedDealId?: string | null
  responsibleUserId?: string
  nextAction?: string
  ruleId?: string
  eventTrigger?: string
}

export type Activity = {
  id: string
  clientId: string
  dealId: string | null
  taskId: string | null
  actorId: string
  text: string
  createdAt: string
}

export type AutomationCard = {
  id: string
  name: string
  description: string
  department: string
  implemented: boolean
  progress: string
  testingStatus: string
  integration: string
  lastExecution: string | null
  lastSuccess: string | null
  durationMs: number | null
  blockers: string
  required: string
  version: string
  humanReview: boolean
}

export type ClientConfig = {
  clientId: string
  version: number
  status: "Draft" | "Proposed" | "Approved"
  stages: string[]
  folders: string[]
  escalationHours: { firstReminder: number; secondReminder: number; csm: number; unresolved: number }
  notes: string
}

export type CompanyProfile = {
  companyName: string
  workspaceCode: string
  operatingMarkets: string[]
  businessModel: string
  primaryContact: string
  assignedCsmId: string | null
  timezone: string
  businessHours: { start: string; end: string }
  operatingDays: string[]
  holidayCalendar: { date: string; name: string }[]
}

export type PermissionMatrix = Record<TeamRole, Record<PermissionArea, boolean>>

export type BusinessRules = {
  leadQualificationCriteria: string[]
  requiredLeadFields: string[]
  acceptedMarkets: string[]
  propertyTypes: string[]
  sellerMotivationCriteria: string[]
  followUpRules: string[]
  contactRestrictions: string[]
  underwritingParameters: { key: string; value: string }[]
  rejectionConditions: string[]
  escalationConditions: string[]
  minValue: number | null
  maxValue: number | null
  minEquityPercent: number | null
  minOwnershipYears: number | null
  exclusions: string[]
  scoringWeights: ScoringWeights
}

export type WorkflowStageConfig = {
  id: string
  name: string
  order: number
  responsibleRole: TeamRole
  requiredFields: string[]
  requiredTasks: string[]
  requiredDocuments: string[]
  taskInstructions: string
  dependencies: string[]
  targetCompletionHours: number
  approvalRequired: boolean
  completionConditions: string[]
  escalationConditions: string[]
  archived: boolean
}

export type SopRecord = {
  id: string
  clientId: string
  title: string
  category: string
  department: string
  description: string
  version: number
  effectiveDate: string
  owner: string
  approvalStatus: ConfigLifecycle
  relatedStageIds: string[]
  fileName: string
  mimeType: string
  fileSize: number
  content: string
}

export type SopProposal = {
  id: string
  clientId: string
  sopId: string | null
  status: "Draft"
  summary: string
  suggestedRules: string[]
  suggestedStages: string[]
  sourceExcerpt: string
  createdAt: string
}

export type DocumentTemplate = {
  id: string
  clientId: string
  name: string
  type: string
  market: string
  stageId: string | null
  version: number
  assignedRole: TeamRole
  requiredApprover: TeamRole
  effectiveDate: string
  status: ConfigLifecycle
  kind: "master" | "transaction"
  locked: boolean
  content: string
}

export type ApprovalRule = {
  id: string
  clientId: string
  approvalType: string
  requestingRoles: TeamRole[]
  approvingRoles: TeamRole[]
  mandatoryDocuments: string[]
  reviewDeadlineHours: number
  escalationConditions: string[]
}

export type NotificationRule = {
  id: string
  clientId: string
  eventTrigger: string
  recipients: TeamRole[]
  businessHoursOnly: boolean
  reminderIntervalHours: number
  priority: "Low" | "Medium" | "High" | "Urgent"
  escalationRule: string
}

export type IntegrationRecord = {
  id: string
  clientId: string
  name: IntegrationName
  state: IntegrationState
  notes: string
}

export type ConfigChange = {
  id: string
  at: string
  actorId: string
  text: string
}

export type WorkspaceConfig = {
  clientId: string
  version: number
  status: ConfigLifecycle
  publishedVersion: number | null
  profile: CompanyProfile
  permissions: PermissionMatrix
  businessRules: BusinessRules
  workflow: WorkflowStageConfig[]
  sops: SopRecord[]
  sopProposals: SopProposal[]
  templates: DocumentTemplate[]
  approvalMatrix: ApprovalRule[]
  notificationRules: NotificationRule[]
  integrations: IntegrationRecord[]
  changeHistory: ConfigChange[]
}

export type ConfigVersionSnapshot = {
  id: string
  clientId: string
  version: number
  status: ConfigLifecycle
  createdAt: string
  createdBy: string
  summary: string
  snapshot: WorkspaceConfig
}

export type WorkspaceSummary = {
  client: Client
  assignedVaName: string | null
  assignedCsmName: string | null
  configurationCompletion: number
  activeDealCount: number
  activeTaskCount: number
  configStatus: ConfigLifecycle | "Missing"
}

export type OsState = {
  version: 1 | 2
  environment: "sandbox"
  simulatedNow: string
  selectedClientId: string
  perspective: Role
  automationMode: AutomationMode
  clients: Client[]
  people: Person[]
  leads: Lead[]
  contacts: LeadContact[]
  properties: LeadProperty[]
  leadSources: LeadSource[]
  campaigns: ProspectingCampaign[]
  opportunities: Opportunity[]
  discoveryRuns: DiscoveryRun[]
  discoverySchedules: DiscoverySchedule[]
  datasetImports: DatasetImport[]
  adapterUsage: AdapterUsageRecord[]
  deals: Deal[]
  tasks: Task[]
  messages: Message[]
  documents: DocumentRecord[]
  approvals: Approval[]
  notifications: Notification[]
  activities: Activity[]
  automations: AutomationCard[]
  configs: ClientConfig[]
  workspaceConfigs: WorkspaceConfig[]
  configVersions: ConfigVersionSnapshot[]
  reminderLog: { id: string; approvalId: string; kind: string; createdAt: string }[]
  accessPlatformRole?: "super_admin" | "csm" | "client_admin" | "client_team_member" | "va" | null
  accessAccountId?: string | null
  actingPersonId?: string | null
  identityMappingStatus?: "mapped" | "ambiguous" | "unmapped" | "demonstration" | null
  identityMappingReason?: string | null
  identityMappingCandidates?: string[]
}

export type OsAction =
  | { type: "setPerspective"; perspective: Role }
  | { type: "setClient"; clientId: string }
  | { type: "setAutomationMode"; mode: AutomationMode }
  | { type: "createTask"; title: string; description: string; dealId: string | null; assignedTo: string; priority: Task["priority"]; dueAt: string }
  | { type: "acknowledgeTask"; taskId: string }
  | { type: "startTask"; taskId: string }
  | { type: "submitTask"; taskId: string; evidence: string }
  | { type: "decideApproval"; approvalId: string; decision: "Approved" | "Rejected" | "Revision Requested"; comment: string }
  | { type: "sendMessage"; body: string; dealId: string | null; taskId: string | null; internal: boolean }
  | { type: "markRead"; notificationId: string }
  | { type: "markAllRead" }
  | { type: "advanceTime"; hours: number }
  | { type: "evaluateNotifications" }
  | { type: "resetClock" }
  | { type: "resetSandbox"; confirm: boolean }
  | { type: "uploadDocument"; dealId: string; folder: string; name: string; content: string }
  | { type: "registerDocumentFile"; dealId: string; category: DocumentCategory; fileName: string; mimeType: string; sizeBytes: number; storageId: string; fileKind: DocumentFileKind }
  | { type: "uploadDocumentVersion"; documentId: string; fileName?: string; content?: string; storageId?: string; mimeType?: string; sizeBytes?: number; fileKind?: DocumentFileKind }
  | { type: "submitDocument"; documentId: string; comment: string }
  | { type: "decideDocumentReview"; documentId: string; decision: "Approved" | "Revision Required"; comment: string }
  | { type: "addDocumentComment"; documentId: string; comment: string }
  | { type: "analyzeDocument"; documentId: string }
  | { type: "reviewContractFinding"; documentId: string; findingId: string; decision: "confirmed" | "corrected" | "rejected"; correctedValue?: string; comment: string }
  | { type: "decideProposedFollowUp"; documentId: string; proposalId: string; decision: "approved" | "rejected"; comment: string; assignedTo?: string }
  | { type: "changeStage"; dealId: string; stage: string }
  | { type: "reassignTask"; taskId: string; assignedTo: string }
  | { type: "runScenario"; scenario: "A" | "B" | "C" | "D" | "H" }
  | { type: "createWorkspace"; name: string; code: string; timezone: string; markets: string[] }
  | { type: "updateWorkspace"; clientId: string; name: string; code: string; timezone: string; markets: string[]; assignedVaId: string | null; assignedCsmId: string | null; onboardingStatus: OnboardingStatus }
  | { type: "archiveWorkspace"; clientId: string }
  | { type: "openWorkspace"; clientId: string }
  | { type: "saveCompanyProfile"; clientId: string; profile: CompanyProfile }
  | { type: "savePermissions"; clientId: string; permissions: PermissionMatrix }
  | { type: "saveBusinessRules"; clientId: string; rules: BusinessRules }
  | { type: "addWorkflowStage"; clientId: string; stage: Omit<WorkflowStageConfig, "id" | "order" | "archived"> }
  | { type: "updateWorkflowStage"; clientId: string; stage: WorkflowStageConfig }
  | { type: "reorderWorkflowStages"; clientId: string; stageIds: string[] }
  | { type: "archiveWorkflowStage"; clientId: string; stageId: string }
  | { type: "saveSop"; clientId: string; sop: Omit<SopRecord, "id" | "clientId" | "version"> & { id?: string } }
  | { type: "proposeSopConfig"; clientId: string; sopId: string | null; content: string }
  | { type: "saveTemplate"; clientId: string; template: Omit<DocumentTemplate, "id" | "clientId" | "version" | "locked"> & { id?: string } }
  | { type: "saveApprovalRule"; clientId: string; rule: Omit<ApprovalRule, "id" | "clientId"> & { id?: string } }
  | { type: "saveNotificationRule"; clientId: string; rule: Omit<NotificationRule, "id" | "clientId"> & { id?: string } }
  | { type: "saveIntegration"; clientId: string; integration: IntegrationRecord }
  | { type: "applyStarterConfiguration"; clientId: string }
  | { type: "submitConfigReview"; clientId: string }
  | { type: "approveConfig"; clientId: string }
  | { type: "publishConfig"; clientId: string }
  | { type: "archiveConfig"; clientId: string }
  | { type: "migrateDealWorkflow"; dealId: string; version: number }
  | { type: "createLead"; seller: string; address: string; source: string; permission: LeadPermission; assignedVaId: string | null; phone?: string; city?: string; state?: string; zip?: string }
  | { type: "updateLead"; leadId: string; seller?: string; address?: string; source?: string; permission?: LeadPermission; status?: string; stage?: string; assignedVaId?: string | null; nextFollowUpAt?: string | null; sellerMotivation?: string | null; askingPrice?: number | null; propertyCondition?: string | null; sellingTimeline?: string | null; decisionMaker?: string | null; qualificationScore?: number | null; qualified?: boolean }
  | { type: "assignLead"; leadId: string; assignedVaId: string }
  | { type: "createCampaign"; name: string; sourceId: string; targetCount: number; assignedVaId: string | null; reviewProcedure: CampaignReviewProcedure; criteria: ProspectingCriteria }
  | { type: "saveCampaignCriteria"; campaignId: string; name?: string; sourceId?: string; targetCount?: number; assignedVaId?: string | null; reviewProcedure?: CampaignReviewProcedure; criteria: ProspectingCriteria }
  | { type: "publishCampaign"; campaignId: string }
  | { type: "runDiscovery"; campaignId: string; sourceId?: string; csvText?: string }
  | { type: "saveLeadSourceMapping"; sourceId: string; fieldMapping: Record<string, string>; clientId?: string }
  | { type: "previewPropertyDataset"; sourceId: string; fileName: string; csvText?: string; rows?: Record<string, string>[]; fieldMapping?: Record<string, string>; clientId?: string }
  | { type: "importPropertyDataset"; campaignId: string; sourceId: string; fileName: string; csvText?: string; rows?: Record<string, string>[]; fieldMapping?: Record<string, string>; clientId?: string }
  | { type: "recordReferralIntake"; campaignId: string; ownerName: string; address: string; city: string; state: string; zip: string; phone?: string; permission: LeadPermission; notes?: string; clientId?: string }
  | { type: "recordInboundSellerIntake"; campaignId: string; ownerName: string; address: string; city: string; state: string; zip: string; phone?: string; permission: LeadPermission; notes?: string; clientId?: string }
  | { type: "runMockPropertyAdapter"; campaignId: string; sourceId: string; adapterId: string; clientId?: string }
  | { type: "saveDiscoverySchedule"; campaignId: string; sourceId: string; cadence: "daily" | "weekly"; enabled: boolean; clientId?: string }
  | { type: "evaluateDiscoverySchedules"; clientId?: string }
  | { type: "reviewOpportunity"; opportunityId: string; comment: string; fields?: Partial<Pick<Opportunity, "ownerName" | "address" | "city" | "state" | "zip" | "propertyType" | "estimatedValue" | "estimatedEquityPercent" | "ownershipYears" | "permission">> }
  | { type: "submitOpportunityResearch"; opportunityId: string; findings: string }
  | { type: "approveOpportunity"; opportunityId: string; comment: string }
  | { type: "rejectOpportunity"; opportunityId: string; comment: string }
  | { type: "transferOpportunity"; opportunityId: string; assignedVaId?: string | null }
  | { type: "surfaceDeadLeadOpportunities"; campaignId?: string }

export type DiscoverySchedule = {
  id: string
  clientId: string
  campaignId: string
  sourceId: string
  cadence: "daily" | "weekly"
  enabled: boolean
  automaticExternalExecution: false
  lastEvaluatedAt: string | null
  lastRunKey: string | null
  lastRunId: string | null
  notes: string
}

export type DatasetImport = {
  id: string
  clientId: string
  sourceId: string
  campaignId: string
  fileName: string
  importedAt: string
  importedBy: string
  rowCount: number
  accepted: number
  reviewRequired: number
  duplicates: number
  rejected: number
  fieldMapping: Record<string, string>
  provenance: string
}

export type AdapterUsageRecord = {
  id: string
  clientId: string
  adapterId: string
  sourceId: string
  mode: "mock"
  requestedAt: string
  resultCount: number
  externalCalls: 0
  error: string | null
}

export type ScenarioResult = {
  scenario: string
  status: "passed" | "failed" | "partial" | "blocked"
  expected: string
  actual: string
  logs: string[]
}
