/** Records the later Supabase schema will store. This build does not load them from a server. */

export type ActionStatus =
  | "Pending"
  | "In Progress"
  | "Waiting"
  | "Completed"
  | "Dismissed"

export type HumanReviewStatus =
  | "Not required"
  | "Needs review"
  | "Reviewed"
  | "Blocked"

export type SyncStatus = "success" | "error" | "running"

export interface Profile {
  id: string
  email: string
  displayName: string
  role: "owner" | "administrator" | "member"
  timezone: string
}

export interface Mailbox {
  id: string
  address: string
  connected: boolean
  lastSuccessfulSyncAt: string | null
}

export interface Message {
  id: string
  conversationId: string
  mailboxId: string
  fromName: string
  fromEmail: string
  subject: string
  bodyExcerpt: string
  receivedAt: string
  labels: string[]
}

export interface Conversation {
  id: string
  mailboxId: string
  subject: string
  senderName: string
  senderEmail: string
  ask: string
  /** Words from the message, such as "Friday". Never an invented calendar date. */
  statedDeadline: string | null
  priority: string
  department: string
  labels: string[]
  receivedAt: string
  lastSyncedAt: string | null
  humanReviewStatus: HumanReviewStatus
}

export interface DraftRecord {
  id: string
  conversationId: string
  verified: boolean
  blocked: boolean
  blockReason: string | null
}

export interface ActionItem {
  id: string
  conversationId: string
  status: ActionStatus
  inActionQueue: boolean
  needsReview: boolean
  reviewReasons: string[]
  unprocessed: boolean
}

export interface SyncRun {
  id: string
  mailboxId: string
  startedAt: string
  finishedAt: string | null
  status: SyncStatus
  messagesSeen: number
  error: string | null
}

/** Joined read model for the tables. Example layout only in this build. */
export interface DeskRow {
  message: Message
  conversation: Conversation
  action: ActionItem
  draft: DraftRecord | null
}
