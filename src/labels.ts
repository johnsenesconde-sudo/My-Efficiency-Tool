import type { DraftRecord } from "@/types"

/** Full names. Unknown labels on a record still render; they are not dropped. */
export const SUPPORTED_LABELS = [
  "Critical",
  "High",
  "Needs Reply",
  "Needs Approval",
  "To Do",
  "Needs Review",
  "Executive",
  "Development",
  "REVA Operations",
  "REVA OM",
  "Finance",
  "Vendors",
  "AI & Technology",
  "Product Updates",
  "Newsletters",
  "Processed",
  "Low Priority",
] as const

export const ACTION_STATUSES = [
  "Pending",
  "In Progress",
  "Waiting",
  "Completed",
  "Dismissed",
] as const

export function visibleLabels(labels: string[], hidden: string[]) {
  return labels.filter((label) => !hidden.includes(label))
}

export function priorityClass(priority: string) {
  if (priority === "Critical") return "font-medium text-critical"
  if (priority === "High") return "font-medium text-high"
  return "font-medium text-foreground"
}

export function draftText(draft: DraftRecord | null) {
  if (draft?.blocked) return "Blocked"
  if (draft?.verified) return "Verified draft"
  return "No verified draft"
}

export function draftClass(draft: DraftRecord | null) {
  if (draft?.blocked) return "font-medium text-critical"
  if (draft?.verified) return "font-medium text-draft"
  return "text-foreground"
}

export function deadlineText(stated: string | null) {
  return stated ?? "Not stated"
}

export function isReadyDraft(draft: DraftRecord | null) {
  return Boolean(draft?.verified && !draft.blocked)
}
