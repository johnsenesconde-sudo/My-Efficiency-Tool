import { useEffect, useRef, useState } from "react"
import { getSupabase } from "@/lib/supabase"
import { deskStateFromRuns, type SyncPhase } from "@/shell/sync-phase"

export type { SyncPhase }

export type SyncEventRow = {
  sequence: number
  status: string
  stage: string | null
  counts: Record<string, number> | null
  reported_at: string
}

type RunRow = {
  id: string
  status: string
  error: string | null
  counts: Record<string, number> | null
  started_at: string
  finished_at: string | null
  last_event_at: string | null
}

const labels: Record<SyncPhase, string> = {
  ready: "Ready",
  connecting: "Connecting",
  synchronizing: "Synchronizing",
  completed: "Completed",
  failed: "Failed",
  already_running: "Already running",
  not_configured: "Integration not configured",
}

export function syncLabel(phase: SyncPhase) {
  return labels[phase]
}

const ACCEPTED = "n8n accepted the sync. Mail shows up here only after n8n writes it back."

export function useSync(accessToken: string, enabled = true) {
  const supabase = getSupabase()
  const [phase, setPhase] = useState<SyncPhase>("ready")
  const [detail, setDetail] = useState("Ready to ask n8n for a sync.")
  const [health, setHealth] = useState("Health check is not deployed yet.")
  const [run, setRun] = useState<RunRow | null>(null)
  const [events, setEvents] = useState<SyncEventRow[]>([])
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [history, setHistory] = useState<RunRow[]>([])
  const started = useRef(false)

  async function refreshRun(runId: string) {
    if (!supabase) return
    const [runResult, eventResult] = await Promise.all([
      supabase.from("sync_runs").select("id,status,error,counts,started_at,finished_at,last_event_at").eq("id", runId).maybeSingle(),
      supabase.from("sync_events").select("sequence,status,stage,counts,reported_at").eq("sync_run_id", runId).order("sequence", { ascending: true }),
    ])
    if (runResult.error) {
      setDetail(runResult.error.message)
      return
    }
    if (!runResult.data) return
    const next = runResult.data as RunRow
    setRun(next)
    setEvents((eventResult.data ?? []) as SyncEventRow[])
    const derived = deskStateFromRuns([next])
    setPhase(derived.phase)
    setDetail(next.error || (derived.phase === "synchronizing" ? ACCEPTED : derived.detail))
  }

  async function loadHistory() {
    if (!supabase) return
    const { data, error } = await supabase
      .from("sync_runs")
      .select("id,status,error,counts,started_at,finished_at,last_event_at")
      .order("started_at", { ascending: false })
      .limit(8)
    if (error) {
      setPhase("failed")
      setDetail(error.message)
      return
    }
    const rows = (data ?? []) as RunRow[]
    setHistory(rows)
    const derived = deskStateFromRuns(rows)
    const current = derived.runIndex === null ? null : rows[derived.runIndex]
    setRun(current)
    setPhase(derived.phase)
    setDetail(derived.detail)
    if (current && (derived.phase === "synchronizing" || derived.phase === "connecting")) {
      await refreshRun(current.id)
    }
  }

  useEffect(() => {
    if (!enabled) {
      setPhase("not_configured")
      setDetail("This account cannot use Email Assistant.")
      setHealth("Email Assistant is not authorized for this account.")
      setRun(null)
      setEvents([])
      setHistory([])
      return
    }
    const url = import.meta.env.VITE_SUPABASE_URL
    const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
    if (!url || !key || !accessToken) {
      setPhase("not_configured")
      setDetail("Integration not configured.")
      return
    }
    let cancelled = false
    void loadHistory()
    void fetch(`${url}/functions/v1/test-connection`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, apikey: key },
    })
      .then(async (response) => {
        if (cancelled || started.current) return
        if (!response.ok && response.status !== 503) {
          setHealth("Health check is not deployed yet.")
          return
        }
        const body = (await response.json()) as { configured?: boolean; message?: string; health_check?: string; state?: string }
        if (cancelled || started.current) return
        setHealth(body.health_check === "not_deployed" ? "Health check is not deployed yet." : body.message || "Health check responded.")
        if (!body.configured || body.state === "not_configured") {
          setPhase("not_configured")
          setDetail(body.message || "Integration not configured.")
        }
      })
      .catch(() => {
        if (cancelled || started.current) return
        setHealth("Health check is not deployed yet.")
      })
    return () => {
      cancelled = true
    }
  }, [accessToken, enabled])

  useEffect(() => {
    if (phase !== "synchronizing" && phase !== "connecting" && phase !== "already_running") return
    const timer = window.setInterval(() => {
      void loadHistory()
    }, 4000)
    return () => window.clearInterval(timer)
  }, [phase])

  async function start() {
    if (!enabled) return
    const url = import.meta.env.VITE_SUPABASE_URL
    const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
    if (!url || !key) {
      setPhase("not_configured")
      setDetail("Integration not configured.")
      return
    }
    started.current = true
    setPhase("connecting")
    setDetail("Connecting")
    setDrawerOpen(true)
    try {
      const response = await fetch(`${url}/functions/v1/sync-start`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          apikey: key,
          "Content-Type": "application/json",
        },
        body: "{}",
      })
      const raw = await response.text()
      let body: { error?: string; message?: string; state?: SyncPhase; sync_run_id?: string } = {}
      try {
        body = JSON.parse(raw) as typeof body
      } catch {
        body = {}
      }
      const serverMessage = body.error || body.message || raw.slice(0, 240) || `HTTP ${response.status}`
      if (response.status === 409 && body.sync_run_id) {
        setPhase("already_running")
        setDetail(serverMessage || "Already running")
        await refreshRun(body.sync_run_id)
        return
      }
      if (response.status === 404 || response.status === 503 || body.state === "not_configured") {
        setPhase("not_configured")
        setDetail(
          response.status === 404
            ? `Integration not configured. ${serverMessage}`
            : serverMessage || "Integration not configured.",
        )
        return
      }
      if (!response.ok || !body.sync_run_id) {
        setPhase("failed")
        setDetail(serverMessage || "Sync did not start.")
        return
      }
      setPhase("synchronizing")
      setDetail(ACCEPTED)
      await refreshRun(body.sync_run_id)
    } catch {
      setPhase("not_configured")
      setDetail("Integration not configured. The sync function is not deployed yet.")
    }
  }

  return {
    phase,
    detail,
    health,
    run,
    events,
    history,
    drawerOpen,
    setDrawerOpen,
    start,
  }
}
