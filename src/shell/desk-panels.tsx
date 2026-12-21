import { ACTION_STATUSES } from "@/labels"
import { gmailThreadUrl } from "@/lib/email-text"
import type { ActionRow, MailRow } from "@/shell/use-desk"
import { syncLabel, type SyncEventRow, type SyncPhase, type useSync } from "@/shell/use-sync"

type SyncApi = ReturnType<typeof useSync>

const buttonClass =
  "motion-spring h-10 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white disabled:opacity-60"

export function SyncButton({ sync }: { sync: SyncApi }) {
  const busy = sync.phase === "connecting" || sync.phase === "synchronizing"
  return (
    <div className="grid justify-items-start gap-2">
      <button type="button" className={buttonClass} disabled={busy} onClick={() => void sync.start()}>
        {busy ? syncLabel(sync.phase) : "Sync Inbox"}
      </button>
      {sync.phase !== "ready" ? (
        <p className="max-w-xl text-sm text-[var(--ink-soft)]" role="status">
          {sync.detail}
        </p>
      ) : null}
    </div>
  )
}

export function SyncDrawer({ sync }: { sync: SyncApi }) {
  if (!sync.drawerOpen) return null
  const counts = sync.events.at(-1)?.counts ?? sync.run?.counts ?? null
  const started = sync.run?.started_at ? Date.parse(sync.run.started_at) : NaN
  const ended = sync.run?.finished_at ? Date.parse(sync.run.finished_at) : Date.now()
  const elapsed = Number.isFinite(started) ? Math.max(0, Math.round((ended - started) / 1000)) : null
  return (
    <aside className="fixed right-4 bottom-4 z-30 w-[min(24rem,calc(100vw-2rem))] rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 text-sm shadow-[0_10px_30px_rgba(0,0,0,0.18)]">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-base font-semibold">Sync</h2>
        <button type="button" className="text-sm text-[var(--reva-blue)]" onClick={() => sync.setDrawerOpen(false)}>
          Close
        </button>
      </div>
      <p className="mt-2">{syncLabel(sync.phase)}</p>
      <p className="mt-1 text-[var(--ink-soft)]">{sync.detail}</p>
      <dl className="mt-4 grid gap-2">
        <div>
          <dt className="text-[var(--ink-soft)]">Stage</dt>
          <dd>{sync.run?.status || "No report yet"}</dd>
        </div>
        <Count label="Discovered" value={counts?.discovered} />
        <Count label="Processed" value={counts?.processed} />
        <Count label="Synchronized" value={counts?.synchronized} />
        <Count label="Verified drafts" value={counts?.drafts_verified} />
        <Count label="Errors" value={counts?.errors} />
        <div>
          <dt className="text-[var(--ink-soft)]">Elapsed</dt>
          <dd>{elapsed === null ? "Not started" : `${elapsed} seconds`}</dd>
        </div>
        <div>
          <dt className="text-[var(--ink-soft)]">Last report</dt>
          <dd>{sync.events.at(-1)?.reported_at || sync.run?.last_event_at || "No report yet"}</dd>
        </div>
      </dl>
      {sync.events.length === 0 ? (
        <p className="mt-3 text-[var(--ink-soft)]">Progress appears here only after n8n writes a sync event.</p>
      ) : null}
    </aside>
  )
}

function Count({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div>
      <dt className="text-[var(--ink-soft)]">{label}</dt>
      <dd>{typeof value === "number" ? String(value) : "Not reported"}</dd>
    </div>
  )
}

export function metricValue(schemaReady: boolean | null, count: number) {
  if (schemaReady === false) return "Not connected"
  return String(count)
}

export function RecordTable({
  rows,
  statuses,
  onStatus,
}: {
  rows: ActionRow[]
  statuses: Record<string, string>
  onStatus: (row: ActionRow, status: string) => void
}) {
  if (rows.length === 0) return null
  return (
    <div className="mt-4 overflow-x-auto rounded-3xl border border-[var(--line)] bg-[var(--surface)]">
      <table className="w-full min-w-[52rem] text-left text-sm">
        <thead className="text-[var(--ink-soft)]">
          <tr>
            {["Who", "Ask", "Deadline", "Priority", "Department", "Draft", "Status", "Thread"].map((column) => (
              <th key={column} className="px-4 py-3 font-medium">{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const key = `${row.mailbox_id}:${row.gmail_thread_id}`
            const thread = gmailThreadUrl(row.gmail_thread_id)
            return (
              <tr key={row.id} className="border-t border-[var(--line)] align-top">
                <td className="px-4 py-3">{row.sender_name || row.sender_email || "Unknown sender"}</td>
                <td className="px-4 py-3">{row.request_quote || row.request_summary || "No quote stored"}</td>
                <td className="px-4 py-3">{row.deadline_text || "Not stated"}</td>
                <td className="px-4 py-3">{row.priority || "Not stated"}</td>
                <td className="px-4 py-3">{(row.labels ?? []).join(", ") || "None"}</td>
                <td className="px-4 py-3">{row.draft_exists && row.draft_id ? "Verified draft" : "No verified draft"}</td>
                <td className="px-4 py-3">
                  <select
                    aria-label={`Status for ${row.sender_name || "this item"}`}
                    className="h-9 rounded-lg border border-[var(--line)] bg-[var(--desk)] px-2"
                    value={statuses[key] || "Pending"}
                    onChange={(event) => onStatus(row, event.target.value)}
                  >
                    {ACTION_STATUSES.map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3">
                  {thread ? (
                    <a className="text-[var(--reva-blue)]" href={thread} target="_blank" rel="noreferrer">
                      Open thread
                    </a>
                  ) : (
                    "No thread link"
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function MailList({ rows }: { rows: MailRow[] }) {
  if (rows.length === 0) return null
  return (
    <div className="mt-4 grid gap-3">
      {rows.map((row) => (
        <article key={row.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
          <p className="font-medium">{row.sender_name || row.sender_email || "Unknown sender"}</p>
          <p className="mt-1">{row.subject || "No subject"}</p>
          <p className="mt-2 whitespace-pre-wrap text-[var(--ink-soft)]">{row.body_text || row.request_quote || "No message text stored."}</p>
        </article>
      ))}
    </div>
  )
}

export function IntegrationCard({
  sync,
  messageCount,
}: {
  sync: SyncApi
  messageCount: number
}) {
  const lastSuccess = sync.history.find((row) => row.status === "completed" || row.status === "completed_with_errors")
  const lastFailure = sync.history.find((row) => row.status === "failed")
  return (
    <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
      <h2 className="text-sm font-medium">Integration</h2>
      <dl className="mt-3 grid gap-3 text-sm">
        <div>
          <dt className="text-[var(--ink-soft)]">Status</dt>
          <dd>{sync.phase === "not_configured" ? "Integration not configured" : syncLabel(sync.phase)}</dd>
        </div>
        <div>
          <dt className="text-[var(--ink-soft)]">Email assistant</dt>
          <dd>n8n AI Email Sorter, not connected from this browser</dd>
        </div>
        <div>
          <dt className="text-[var(--ink-soft)]">Last successful sync</dt>
          <dd>{lastSuccess?.finished_at || "No successful sync yet"}</dd>
        </div>
        <div>
          <dt className="text-[var(--ink-soft)]">Current run</dt>
          <dd>{sync.run ? syncLabel(sync.phase) : "None"}</dd>
        </div>
        <div>
          <dt className="text-[var(--ink-soft)]">Last failed sync</dt>
          <dd>{lastFailure?.finished_at || lastFailure?.error || "None recorded"}</dd>
        </div>
        <div>
          <dt className="text-[var(--ink-soft)]">Synchronized messages</dt>
          <dd>{messageCount}</dd>
        </div>
        <div>
          <dt className="text-[var(--ink-soft)]">Health check</dt>
          <dd>{sync.health}</dd>
        </div>
      </dl>
      <p className="mt-3 text-sm leading-relaxed text-[var(--ink-soft)]">{sync.detail}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <SyncButton sync={sync} />
        <button type="button" className="h-10 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => sync.setDrawerOpen(true)}>
          {sync.health}
        </button>
      </div>
      {sync.history.length > 0 ? (
        <ul className="mt-4 grid gap-2 text-sm">
          {sync.history.map((row) => (
            <li key={row.id}>
              {row.started_at} — {row.status}
              {row.error ? ` — ${row.error}` : ""}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-[var(--ink-soft)]">No synchronization history is stored yet.</p>
      )}
    </article>
  )
}

export type { SyncEventRow, SyncPhase }
