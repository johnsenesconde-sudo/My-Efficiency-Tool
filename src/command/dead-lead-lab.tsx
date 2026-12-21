import { useEffect, useMemo, useState } from "react"
import {
  EXPECTED_COUNTS,
  MAX_LEADS,
  REQUIRED_FIELDS,
  SAMPLE_AS_OF_DATE,
  blockedColumns,
  defaultMapping,
  duplicateLeadIds,
  normalizeLeads,
  todayInTimeZone,
  type ColumnMapping,
  type DeadLeadReport,
  type RawRow,
} from "@/command/dead-lead-core"
import type { TestRun } from "@/command/types"

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

type SourceMode = "demo" | "upload"
type Connection = {
  configured: boolean
  webhookMode: string
  webhookStatus: string
  secretConfigured: boolean
}

type RunResponse = {
  ok: boolean
  requestId?: string
  httpStatus?: number
  durationMs?: number
  status: TestRun["status"]
  error?: string
  report?: DeadLeadReport
}

function readTimezone() {
  try {
    return localStorage.getItem("efficiency-timezone") || "America/New_York"
  } catch {
    return "America/New_York"
  }
}

async function fileToBase64(file: File) {
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  let binary = ""
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return btoa(binary)
}

export function DeadLeadLab({
  accessToken,
  projectId,
  onRun,
}: {
  accessToken: string
  projectId: string
  onRun: (run: TestRun) => void
}) {
  const [source, setSource] = useState<SourceMode>("demo")
  const [connection, setConnection] = useState<Connection | null>(null)
  const [filename, setFilename] = useState("")
  const [headers, setHeaders] = useState<string[]>([])
  const [rows, setRows] = useState<RawRow[]>([])
  const [mapping, setMapping] = useState<ColumnMapping>(defaultMapping([]))
  const [asOfDate, setAsOfDate] = useState(SAMPLE_AS_OF_DATE)
  const [authorized, setAuthorized] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [status, setStatus] = useState<TestRun["status"]>("not_tested")
  const [report, setReport] = useState<DeadLeadReport | null>(null)
  const [query, setQuery] = useState("")
  const [priority, setPriority] = useState("any")
  const [openLead, setOpenLead] = useState<string | null>(null)
  const [startedAt, setStartedAt] = useState<string | null>(null)
  const [finishedAt, setFinishedAt] = useState<string | null>(null)
  const [durationMs, setDurationMs] = useState<number | null>(null)
  const [httpStatus, setHttpStatus] = useState<number | null>(null)
  const [raw, setRaw] = useState<unknown>(null)

  useEffect(() => {
    void fetch("/api/dead-lead/status", { headers: { Authorization: `Bearer ${accessToken}` } })
      .then(async (response) => {
        const body = await response.json() as Connection & { ok?: boolean; error?: string }
        if (!response.ok) throw new Error(body.error || "The connection status could not be read.")
        setConnection(body)
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "The connection status could not be read."))
  }, [accessToken])

  const normalized = useMemo(() => (rows.length ? normalizeLeads(rows, mapping) : []), [rows, mapping])
  const duplicates = duplicateLeadIds(normalized)
  const blocked = blockedColumns(headers)

  async function previewFile(file: File) {
    setError(null)
    setReport(null)
    setStatus("not_tested")
    const contentBase64 = await fileToBase64(file)
    const response = await fetch("/api/dead-lead/preview", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ filename: file.name, contentBase64 }),
    })
    const body = await response.json() as {
      ok: boolean
      error?: string
      filename?: string
      headers?: string[]
      rows?: RawRow[]
      mapping?: ColumnMapping
      overLimit?: boolean
    }
    if (!response.ok || !body.ok || !body.rows || !body.headers || !body.mapping) {
      setError(body.error || "The file could not be read.")
      return
    }
    setSource("upload")
    setFilename(body.filename || file.name)
    setHeaders(body.headers)
    setRows(body.rows)
    setMapping(body.mapping)
    setAuthorized(false)
    if (body.overLimit) setError(`This file has ${body.rows.length} records. A submission can include at most ${MAX_LEADS}.`)
  }

  async function loadSampleCsv() {
    const response = await fetch("/dead-lead-sample-24.csv")
    const blob = await response.blob()
    await previewFile(new File([blob], "REVA_Dead_Lead_Sample_24_Leads.csv", { type: "text/csv" }))
    setAsOfDate(SAMPLE_AS_OF_DATE)
  }

  async function runAnalysis(scenario: "demo" | "sample" | "custom") {
    if (running) return
    setError(null)
    setRunning(true)
    setStatus("running")
    setReport(null)
    const started = new Date().toISOString()
    setStartedAt(started)
    setFinishedAt(null)
    try {
      const payload = scenario === "demo"
        ? { mode: "demo" }
        : {
            mode: "custom",
            scenario,
            as_of_date: asOfDate,
            processing_authorized: authorized,
            mapping,
            rows,
          }
      const response = await fetch("/api/dead-lead/run", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const body = await response.json() as RunResponse
      const finished = new Date().toISOString()
      setFinishedAt(finished)
      setDurationMs(body.durationMs ?? null)
      setHttpStatus(body.httpStatus ?? response.status)
      setRaw(body.report ?? body)
      setStatus(body.status || "failed")
      if (body.report) setReport(body.report)
      if (body.error) setError(body.error)
      onRun({
        id: body.requestId || crypto.randomUUID(),
        projectId,
        workflowVersion: "REVA | Dead Lead Reactivation V1.2 - Lead List Intake",
        scenario,
        status: body.status || "failed",
        request: scenario === "demo" ? { mode: "demo" } : { mode: "custom", as_of_date: asOfDate, lead_count: rows.length },
        expected: scenario === "custom" ? { report: "validated review report" } : EXPECTED_COUNTS,
        actual: body.report?.counts ?? body.error ?? null,
        validation: body.report ? `Report status ${body.report.status}. HTTP ${body.httpStatus ?? response.status} was not treated as a pass by itself.` : (body.error || "No report"),
        error: body.error ?? null,
        startedAt: started,
        finishedAt: finished,
        durationMs: body.durationMs ?? null,
        notes: "",
        source: "dashboard",
      })
    } catch (reason) {
      setStatus("failed")
      setError(reason instanceof Error ? reason.message : "The analysis could not be started.")
    } finally {
      setRunning(false)
    }
  }

  const visibleLeads = (report?.review_queue ?? []).filter((lead) => {
    if (priority !== "any" && lead.priority !== priority) return false
    return lead.lead_id.toLowerCase().includes(query.toLowerCase())
  })

  return (
    <section className="mt-4 grid gap-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Dead Lead Reactivation</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--ink-soft)]">
          This console reviews leads and prepares drafts for a person to check. It does not send messages, place calls, or update a CRM.
        </p>
      </div>
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
        <p>Connection: {connection?.configured ? "Server secret is stored" : "Not configured"}</p>
        <p className="mt-1 text-[var(--ink-soft)]">
          Webhook mode: {connection?.webhookMode ?? "unknown"}. Registration check: {connection?.webhookStatus ?? "checking"}.
        </p>
        {connection?.webhookStatus === "not_registered" ? (
          <p className="mt-2">The n8n webhook is not registered yet. Import and activate the V1.2 workflow, or listen on the editor test URL.</p>
        ) : null}
      </article>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`h-10 rounded-full px-4 text-sm ${source === "demo" ? "bg-[var(--reva-blue)] text-white" : "border border-[var(--line)]"}`} onClick={() => setSource("demo")}>
          Use sample data
        </button>
        <button type="button" className="h-10 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void loadSampleCsv()}>
          Load sample CSV
        </button>
      </div>
      {source === "demo" ? (
        <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
          <p>The workflow already contains the 24 fictional leads and uses December 18, 2026 as the reference date.</p>
          <button type="button" disabled={running} className="mt-4 h-10 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white disabled:opacity-50" onClick={() => void runAnalysis("demo")}>
            {running ? "Running" : "Run Lead Analysis"}
          </button>
        </article>
      ) : (
        <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <label
            className="grid min-h-28 place-items-center rounded-3xl border border-dashed border-[var(--line)] px-4 text-sm"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              const file = event.dataTransfer.files[0]
              if (file) void previewFile(file)
            }}
          >
            Drop a CSV, XLSX, or JSON file here, or choose a file
            <input
              className="mt-3 text-sm"
              type="file"
              accept=".csv,.xlsx,.json,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void previewFile(file)
              }}
            />
          </label>
          {filename ? (
            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
              <p>{filename} · {rows.length} rows</p>
              <button type="button" className="text-[var(--reva-blue)]" onClick={() => { setFilename(""); setRows([]); setHeaders([]); setAuthorized(false) }}>
                Remove file
              </button>
            </div>
          ) : <p className="mt-3 text-sm text-[var(--ink-soft)]">No file selected.</p>}
          {blocked.length > 0 ? <p className="mt-2 text-sm">These columns will not be sent to the workflow: {blocked.join(", ")}</p> : null}
          {duplicates.length > 0 ? <p className="mt-2 text-sm">Duplicate lead IDs: {duplicates.join(", ")}. The workflow will exclude those records.</p> : null}
          {headers.length > 0 ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {REQUIRED_FIELDS.map((field) => (
                <label key={field} className="grid gap-1 text-sm">
                  {field}
                  <select className={fieldClass} value={mapping[field]} onChange={(event) => setMapping({ ...mapping, [field]: event.target.value })}>
                    <option value="">Not mapped</option>
                    {headers.map((header) => <option key={header} value={header}>{header}</option>)}
                  </select>
                </label>
              ))}
            </div>
          ) : null}
          {rows.length > 0 ? (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr>{REQUIRED_FIELDS.map((field) => <th key={field} className="px-3 py-2">{field}</th>)}</tr>
                </thead>
                <tbody>
                  {normalized.slice(0, 8).map((lead, index) => (
                    <tr key={`${lead.lead_id ?? "row"}-${index}`} className="border-t border-[var(--line)]">
                      {REQUIRED_FIELDS.map((field) => <td key={field} className="px-3 py-2">{String(lead[field] ?? "")}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <label className="mt-4 grid gap-1 text-sm">
            Reference date
            <input className={fieldClass} type="date" value={asOfDate} onChange={(event) => setAsOfDate(event.target.value)} />
          </label>
          <button type="button" className="mt-2 text-sm text-[var(--reva-blue)]" onClick={() => setAsOfDate(todayInTimeZone(readTimezone()))}>
            Use today in the saved timezone
          </button>
          <label className="mt-4 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={authorized} onChange={(event) => setAuthorized(event.target.checked)} />
            I confirm this list is authorized synthetic or minimized data for internal review.
          </label>
          <button
            type="button"
            disabled={running || rows.length === 0 || rows.length > MAX_LEADS || !authorized}
            className="mt-4 h-10 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white disabled:opacity-50"
            onClick={() => void runAnalysis(filename.includes("Sample_24") ? "sample" : "custom")}
          >
            {running ? "Running" : "Run Lead Analysis"}
          </button>
        </article>
      )}
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
        <p>Status: {status.replace("_", " ")}</p>
        <p className="mt-1">Started: {startedAt ?? "Not started"}</p>
        <p className="mt-1">Finished: {finishedAt ?? "Not finished"}</p>
        <p className="mt-1">Duration: {durationMs == null ? "Not available" : `${durationMs} ms`}</p>
        <p className="mt-1">Response status: {httpStatus ?? "Not available"}</p>
        {error ? <p className="mt-2" role="alert">{error}</p> : null}
      </article>
      {report ? <Results report={report} query={query} priority={priority} openLead={openLead} visibleLeads={visibleLeads} raw={raw} onQuery={setQuery} onPriority={setPriority} onOpen={setOpenLead} /> : null}
    </section>
  )
}

function Results({
  report,
  query,
  priority,
  openLead,
  visibleLeads,
  raw,
  onQuery,
  onPriority,
  onOpen,
}: {
  report: DeadLeadReport
  query: string
  priority: string
  openLead: string | null
  visibleLeads: DeadLeadReport["review_queue"]
  raw: unknown
  onQuery: (value: string) => void
  onPriority: (value: string) => void
  onOpen: (value: string | null) => void
}) {
  const metrics = [
    ["Total leads reviewed", report.counts.reviewed],
    ["Eligible leads", report.counts.eligible],
    ["Excluded leads", report.counts.excluded],
    ["High priority", report.counts.high_priority],
    ["Medium priority", report.counts.medium_priority],
    ["Low priority", report.counts.low_priority],
    ["AI candidates", report.counts.ai_candidates],
    ["Evidence-matched recommendations", report.counts.evidence_matched],
    ["Missing or invalid AI results", report.counts.ai_missing_or_invalid],
  ] as const
  return (
    <div className="grid gap-4">
      <p className="text-sm">Report status: {report.status}. Human review is required. AI analyzed up to {report.counts.ai_candidates} eligible candidates.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map(([label, value]) => (
          <article key={label} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] px-4 py-4">
            <p className="text-sm text-[var(--ink-soft)]">{label}</p>
            <p className="mt-3 text-2xl font-semibold">{value ?? "Not returned"}</p>
          </article>
        ))}
      </div>
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <h3 className="font-medium">Expected sample counts</h3>
        <ul className="mt-3 grid gap-1 text-sm">
          {Object.entries(EXPECTED_COUNTS).map(([key, value]) => (
            <li key={key}>{key}: expected {value}, actual {report.counts[key] ?? "missing"}</li>
          ))}
        </ul>
        <p className="mt-2 text-sm">Demo filter test: {report.demo_filter_test ?? "null"}</p>
      </article>
      <div className="flex flex-wrap gap-2">
        <input className={fieldClass + " max-w-xs"} value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Search lead ID" />
        <select className={fieldClass + " max-w-xs"} value={priority} onChange={(event) => onPriority(event.target.value)}>
          <option value="any">Any priority</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <button type="button" className="h-11 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void navigator.clipboard.writeText(JSON.stringify(report, null, 2))}>
          Copy report
        </button>
        <button
          type="button"
          className="h-11 rounded-full border border-[var(--line)] px-4 text-sm"
          onClick={() => {
            const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" })
            const url = URL.createObjectURL(blob)
            const link = document.createElement("a")
            link.href = url
            link.download = `${report.request_id}.json`
            link.click()
            URL.revokeObjectURL(url)
          }}
        >
          Download report
        </button>
      </div>
      <div className="overflow-x-auto rounded-3xl border border-[var(--line)]">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr>
              {["Rank", "Lead ID", "Priority", "Score", "Days inactive", "Follow-up date", "AI status"].map((column) => (
                <th key={column} className="px-3 py-2">{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleLeads.map((lead) => (
              <tr key={lead.lead_id} className="border-t border-[var(--line)]">
                <td className="px-3 py-2">{lead.rank}</td>
                <td className="px-3 py-2">
                  <button type="button" className="text-[var(--reva-blue)]" onClick={() => onOpen(openLead === lead.lead_id ? null : lead.lead_id)}>{lead.lead_id}</button>
                </td>
                <td className="px-3 py-2">{lead.priority}</td>
                <td className="px-3 py-2">{lead.score}</td>
                <td className="px-3 py-2">{lead.days_inactive}</td>
                <td className="px-3 py-2">{lead.next_followup_date ?? "None"}</td>
                <td className="px-3 py-2">{lead.ai_status === "not_in_ai_batch" ? "Ranked, not sent to AI" : lead.ai_status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {visibleLeads.filter((lead) => lead.lead_id === openLead).map((lead) => (
        <article key={lead.lead_id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
          <h3 className="font-medium">{lead.lead_id}</h3>
          <p className="mt-2">Score breakdown: {JSON.stringify(lead.score_breakdown)}</p>
          <p className="mt-2">AI summary: {lead.summary ?? "No AI summary"}</p>
          <p className="mt-2">Original supporting evidence: {lead.evidence ?? "No evidence returned"}</p>
          <p className="mt-2">Suggested follow-up draft: {lead.follow_up_draft ?? "No draft returned"}</p>
          {lead.follow_up_draft ? (
            <button type="button" className="mt-2 text-[var(--reva-blue)]" onClick={() => void navigator.clipboard.writeText(lead.follow_up_draft || "")}>
              Copy follow-up draft
            </button>
          ) : null}
          <p className="mt-2">Quality flags: {lead.flags.join(", ") || "None"}</p>
        </article>
      ))}
      <div className="overflow-x-auto rounded-3xl border border-[var(--line)]">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr>
              <th className="px-3 py-2">Record</th>
              <th className="px-3 py-2">Lead ID</th>
              <th className="px-3 py-2">Exclusion reason</th>
            </tr>
          </thead>
          <tbody>
            {report.excluded_records.map((row) => (
              <tr key={`${row.record_index}-${row.lead_id}`} className="border-t border-[var(--line)]">
                <td className="px-3 py-2">{row.record_index}</td>
                <td className="px-3 py-2">{row.lead_id ?? "Missing"}</td>
                <td className="px-3 py-2">{row.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <pre className="overflow-x-auto rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-xs">{JSON.stringify(raw, null, 2)}</pre>
    </div>
  )
}
