export type SyncPhase =
  | "ready"
  | "connecting"
  | "synchronizing"
  | "completed"
  | "failed"
  | "already_running"
  | "not_configured"

export type SyncRunLike = {
  status: string
  error: string | null
  started_at: string
  last_event_at: string | null
}

export const STALE_RUN_MS = 15 * 60 * 1000
export const OPEN_STATUSES = ["accepted", "running", "connecting", "synchronizing"]
export const TERMINAL_STATUSES = ["completed", "completed_with_errors", "failed"]

const ACCEPTED = "n8n accepted the sync. Mail shows up here only after n8n writes it back."
const STALE =
  "This run went quiet and is no longer in progress. The desk is not locked."

export function isOpenStatus(status: string) {
  return OPEN_STATUSES.includes(status)
}

export function phaseFromRun(status: string): SyncPhase {
  if (status === "completed" || status === "completed_with_errors") return "completed"
  if (status === "failed") return "failed"
  if (status === "connecting") return "connecting"
  return "synchronizing"
}

export function isStaleOpenRun(run: SyncRunLike, nowMs = Date.now()) {
  if (!isOpenStatus(run.status)) return false
  const heartbeat = Date.parse(run.last_event_at || run.started_at)
  if (!Number.isFinite(heartbeat)) return true
  return nowMs - heartbeat > STALE_RUN_MS
}

export function deskStateFromRuns(rows: SyncRunLike[], nowMs = Date.now()): {
  phase: SyncPhase
  detail: string
  runIndex: number | null
} {
  const openIndex = rows.findIndex((row) => isOpenStatus(row.status))
  if (openIndex >= 0) {
    const open = rows[openIndex]
    if (isStaleOpenRun(open, nowMs)) {
      return { phase: "failed", detail: open.error || STALE, runIndex: openIndex }
    }
    const phase = phaseFromRun(open.status)
    return {
      phase,
      detail: open.error || (phase === "synchronizing" ? ACCEPTED : "Connecting"),
      runIndex: openIndex,
    }
  }
  if (rows[0]) {
    const latest = rows[0]
    const phase = phaseFromRun(latest.status)
    return {
      phase,
      detail: latest.error || (phase === "failed" ? "Failed" : phase === "completed" ? "Completed" : "Ready to ask n8n for a sync."),
      runIndex: 0,
    }
  }
  return { phase: "ready", detail: "Ready to ask n8n for a sync.", runIndex: null }
}
