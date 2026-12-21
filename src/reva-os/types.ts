export type Role = "client" | "va" | "csm"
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
}

export type Person = {
  id: string
  clientId: string
  name: string
  role: Role
  title: string
}

export type Lead = {
  id: string
  clientId: string
  dealId: string
  address: string
  seller: string
  source: string
  permission: "approved" | "unknown" | "denied"
  qualified: boolean
  stage: DealStage
}

export type Deal = {
  id: string
  clientId: string
  address: string
  seller: string
  source: string
  stage: DealStage
  vaId: string
  acquisitionsId: string
  coordinatorId: string
  blocked: boolean
  blockedReason: string | null
  askingPrice: number | null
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
  waitingOn: "Client" | "VA" | "Third Party" | "Automation" | null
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
  stages: DealStage[]
  folders: string[]
  escalationHours: { firstReminder: number; secondReminder: number; csm: number; unresolved: number }
  notes: string
}

export type OsState = {
  version: 1
  environment: "sandbox"
  simulatedNow: string
  selectedClientId: string
  perspective: Role
  automationMode: AutomationMode
  clients: Client[]
  people: Person[]
  leads: Lead[]
  deals: Deal[]
  tasks: Task[]
  messages: Message[]
  documents: DocumentRecord[]
  approvals: Approval[]
  notifications: Notification[]
  activities: Activity[]
  automations: AutomationCard[]
  configs: ClientConfig[]
  reminderLog: { id: string; approvalId: string; kind: string; createdAt: string }[]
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
  | { type: "resetClock" }
  | { type: "resetSandbox"; confirm: boolean }
  | { type: "uploadDocument"; dealId: string; folder: string; name: string; content: string }
  | { type: "changeStage"; dealId: string; stage: DealStage }
  | { type: "reassignTask"; taskId: string; assignedTo: string }
  | { type: "runScenario"; scenario: "A" | "B" | "C" | "D" | "H" }

export type ScenarioResult = {
  scenario: string
  status: "passed" | "failed" | "partial" | "blocked"
  expected: string
  actual: string
  logs: string[]
}
