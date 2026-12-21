import type { DeskRow, SyncRun } from "@/types"

export interface DeskMetrics {
  outstanding: number
  draftsWaiting: number
  statedDeadlines: number
  critical: number
  high: number
  needsReview: number
  unprocessed: number
  syncErrors: number
  lastSuccessAt: string | null
}

function isOutstanding(row: DeskRow) {
  return (
    row.action.inActionQueue &&
    row.action.status !== "Completed" &&
    row.action.status !== "Dismissed"
  )
}

export function deriveMetrics(rows: DeskRow[], syncRuns: SyncRun[]): DeskMetrics {
  const open = rows.filter(isOutstanding)
  let lastSuccessAt: string | null = null
  for (const run of syncRuns) {
    if (
      run.status === "success" &&
      run.finishedAt &&
      (!lastSuccessAt || run.finishedAt > lastSuccessAt)
    ) {
      lastSuccessAt = run.finishedAt
    }
  }
  return {
    outstanding: open.length,
    draftsWaiting: rows.filter(
      (row) =>
        row.draft?.verified &&
        !row.draft.blocked &&
        row.action.status !== "Completed" &&
        row.action.status !== "Dismissed",
    ).length,
    statedDeadlines: open.filter((row) => row.conversation.statedDeadline).length,
    critical: open.filter((row) => row.conversation.priority === "Critical").length,
    high: open.filter((row) => row.conversation.priority === "High").length,
    needsReview: rows.filter((row) => row.action.needsReview).length,
    unprocessed: rows.filter((row) => row.action.unprocessed).length,
    syncErrors: syncRuns.filter((run) => run.status === "error").length,
    lastSuccessAt,
  }
}
