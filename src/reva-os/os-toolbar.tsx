import { AlertTriangle, CheckCircle2, CircleDashed, ShieldAlert } from "lucide-react"
import type { OsAction, OsState, Role } from "@/reva-os/types"

const fieldClass =
  "h-8 min-w-0 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 text-xs text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

export function OsToolbar({
  state,
  unread,
  health,
  run,
  demonstration = true,
  onNotifications,
}: {
  state: OsState
  unread: number
  health: string
  run: (action: OsAction) => Promise<unknown>
  demonstration?: boolean
  onNotifications: () => void
}) {
  const client = state.clients.find((row) => row.id === state.selectedClientId)
  const mock = state.automationMode === "mock"
  const healthOk = health === "Local sandbox store ready"

  return (
    <section className="reva-panel mb-4 px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <StatusChip label="Environment" value="Sandbox" tone="warn" />
        <StatusChip label="Automation" value={mock ? "Mock" : "Connected Test"} tone="warn" />
        <StatusChip label="Health" value={health} tone={healthOk ? "ok" : "warn"} />
        <label className="flex min-w-[10rem] flex-1 items-center gap-2 text-xs text-[var(--ink-soft)]">
          Client workspace
          <select
            className={`${fieldClass} flex-1`}
            value={state.selectedClientId}
            onChange={(event) => void run({ type: "setClient", clientId: event.target.value })}
          >
            {state.clients.filter((row) => !row.archived).map((row) => (
              <option key={row.id} value={row.id}>{row.name}</option>
            ))}
          </select>
        </label>
        {demonstration ? (
        <label className="flex min-w-[10rem] flex-1 items-center gap-2 text-xs text-[var(--ink-soft)]">
          Demonstration perspective
          <select
            className={`${fieldClass} flex-1`}
            value={state.perspective}
            onChange={(event) => void run({ type: "setPerspective", perspective: event.target.value as Role })}
          >
            <option value="client">Client</option>
            <option value="va">Virtual Assistant</option>
            <option value="csm">Client Services Manager</option>
          </select>
        </label>
        ) : (
          <StatusChip label="Account role" value={state.perspective} tone="ok" />
        )}
        {!demonstration && state.actingPersonId ? (
          <StatusChip label="Workspace person" value={state.people.find((row) => row.id === state.actingPersonId)?.name ?? state.actingPersonId} tone="ok" />
        ) : null}
        {!demonstration && (state.identityMappingStatus === "ambiguous" || state.identityMappingStatus === "unmapped") ? (
          <StatusChip label="Workspace person" value="Unmapped" tone="bad" />
        ) : null}
        {demonstration ? (
        <label className="flex items-center gap-2 text-xs text-[var(--ink-soft)]">
          Mode
          <select
            className={fieldClass}
            value={state.automationMode}
            onChange={(event) => void run({ type: "setAutomationMode", mode: event.target.value as OsState["automationMode"] })}
          >
            <option value="mock">Mock</option>
            <option value="connected_test">Connected Test</option>
          </select>
        </label>
        ) : null}
        <button
          type="button"
          className="reva-focus motion-spring h-8 rounded-lg border border-[var(--line)] px-3 text-xs"
          onClick={onNotifications}
        >
          Notifications {unread}
        </button>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-[var(--ink-soft)]">
        {demonstration
          ? `${client?.name ?? "Workspace"} is a fictional sandbox client. Client, VA, and CSM switching is a demonstration perspective only. It does not replace sign-in or grant production authorization. Connected Test is a local label and does not mean a live integration is connected.`
          : `${client?.name ?? "Workspace"} is shown from the authenticated account membership. Perspective switching is disabled.`}
      </p>
    </section>
  )
}

function StatusChip({ label, value, tone }: { label: string; value: string; tone: "ok" | "warn" | "bad" | "inactive" }) {
  const color = tone === "ok" ? "var(--status-ok)" : tone === "warn" ? "var(--status-warn)" : tone === "bad" ? "var(--status-bad)" : "var(--status-inactive)"
  const Icon = tone === "ok" ? CheckCircle2 : tone === "warn" ? AlertTriangle : tone === "bad" ? ShieldAlert : CircleDashed
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-2 py-1 text-xs">
      <Icon className="size-3.5" style={{ color }} aria-hidden="true" />
      <span className="text-[var(--ink-soft)]">{label}</span>
      <span className="font-medium" style={{ color }}>{value}</span>
    </span>
  )
}
