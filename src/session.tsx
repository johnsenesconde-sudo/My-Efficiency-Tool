import { createContext, useContext, useState, type ReactNode } from "react"
import { exampleDeskRows, exampleSyncRuns } from "@/data/example-layout"
import { TIMEZONES } from "@/lib/time"
import type { ActionStatus, DeskRow, SyncRun } from "@/types"

export type DataMode = "disconnected" | "example" | "loading" | "error"

const TZ_KEY = "efficiency-timezone"
const HIDDEN_KEY = "efficiency-hidden-labels"
const EMAIL_KEY = "efficiency-show-email"

interface SessionValue {
  entered: boolean
  mode: DataMode
  rows: DeskRow[]
  syncRuns: SyncRun[]
  statusNote: string
  timezone: string
  hiddenLabels: string[]
  showEmail: boolean
  enterPreview: (mode: "disconnected" | "example") => void
  leave: () => void
  setMode: (mode: DataMode) => void
  setStatus: (actionId: string, status: ActionStatus, name: string) => void
  setTimezone: (timezone: string) => void
  toggleLabel: (label: string) => void
  setShowEmail: (show: boolean) => void
}

const SessionContext = createContext<SessionValue | null>(null)

function readTimezone() {
  try {
    const value = localStorage.getItem(TZ_KEY)
    if (value && TIMEZONES.includes(value as (typeof TIMEZONES)[number])) return value
  } catch {
    /* storage unavailable */
  }
  return "UTC"
}

function readHidden() {
  try {
    const raw = localStorage.getItem(HIDDEN_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === "string")) return parsed
  } catch {
    /* ignore broken storage */
  }
  return []
}

function readShowEmail() {
  try {
    return localStorage.getItem(EMAIL_KEY) !== "0"
  } catch {
    return true
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [entered, setEntered] = useState(false)
  const [mode, setMode] = useState<DataMode>("disconnected")
  const [rows, setRows] = useState<DeskRow[]>(() => exampleDeskRows())
  const [statusNote, setStatusNote] = useState("")
  const [timezone, setTimezoneState] = useState(readTimezone)
  const [hiddenLabels, setHiddenLabels] = useState<string[]>(readHidden)
  const [showEmail, setShowEmailState] = useState(readShowEmail)

  const enterPreview = (next: "disconnected" | "example") => {
    setRows(exampleDeskRows())
    setStatusNote("")
    setMode(next)
    setEntered(true)
  }

  const leave = () => {
    setEntered(false)
    setMode("disconnected")
    setStatusNote("")
    setRows(exampleDeskRows())
  }

  const setStatus = (actionId: string, status: ActionStatus, name: string) => {
    setRows((current) =>
      current.map((row) =>
        row.action.id === actionId ? { ...row, action: { ...row.action, status } } : row,
      ),
    )
    setStatusNote(
      `Status for ${name} is now ${status}. Status changes are local to this preview and will not modify a mailbox.`,
    )
  }

  const setTimezone = (value: string) => {
    setTimezoneState(value)
    try {
      localStorage.setItem(TZ_KEY, value)
    } catch {
      /* storage unavailable */
    }
  }

  const toggleLabel = (label: string) => {
    setHiddenLabels((current) => {
      const next = current.includes(label)
        ? current.filter((item) => item !== label)
        : [...current, label]
      try {
        localStorage.setItem(HIDDEN_KEY, JSON.stringify(next))
      } catch {
        /* storage unavailable */
      }
      return next
    })
  }

  const setShowEmail = (show: boolean) => {
    setShowEmailState(show)
    try {
      localStorage.setItem(EMAIL_KEY, show ? "1" : "0")
    } catch {
      /* storage unavailable */
    }
  }

  return (
    <SessionContext.Provider
      value={{
        entered,
        mode,
        rows,
        syncRuns: exampleSyncRuns,
        statusNote,
        timezone,
        hiddenLabels,
        showEmail,
        enterPreview,
        leave,
        setMode,
        setStatus,
        setTimezone,
        toggleLabel,
        setShowEmail,
      }}
    >
      {children}
    </SessionContext.Provider>
  )
}

export function useSession() {
  const value = useContext(SessionContext)
  if (!value) throw new Error("SessionProvider is missing")
  return value
}
