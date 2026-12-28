import { useEffect, useMemo, useState } from "react"
import type { EnrichmentMode, EnrichmentRow } from "@/reva-os/lead-enrichment-core"

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

type RunView = {
  id: string
  requestId: string
  mode: EnrichmentMode
  connection: "mock" | "connected_test"
  status: string
  reportStatus: string | null
  error: string | null
  createdAt: string
  results: EnrichmentRow[]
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

async function api(path: string, token: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init?.body ? { "Content-Type": "application/json" } : {}), ...(init?.headers ?? {}) },
  })
  const contentType = response.headers.get("content-type") || ""
  if (contentType.includes("text/csv")) {
    if (!response.ok) throw new Error("The result file could not be downloaded.")
    return { ok: true, csv: await response.text() }
  }
  const body = await response.json() as { ok: boolean; error?: string; [key: string]: unknown }
  if (!response.ok || body.ok === false) throw new Error(body.error || "The lead enrichment request failed.")
  return body
}

export function LeadEnrichmentPanel({
  accessToken,
  clientId,
  platformRole,
  allowConnectedTest,
}: {
  accessToken: string
  clientId: string
  platformRole: string | null
  allowConnectedTest: boolean
}) {
  const [filename, setFilename] = useState("")
  const [contentBase64, setContentBase64] = useState("")
  const [sheets, setSheets] = useState<{ name: string; rowCount: number }[]>([])
  const [selectedSheets, setSelectedSheets] = useState<string[]>([])
  const [headers, setHeaders] = useState<string[]>([])
  const [mapping, setMapping] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<{ sheet: string; row_number: number; fields: Record<string, unknown> }[]>([])
  const [mode, setMode] = useState<EnrichmentMode>("normalize_only")
  const [connection, setConnection] = useState<"mock" | "connected_test">("mock")
  const [processingAuthorized, setProcessingAuthorized] = useState(false)
  const [researchAuthorized, setResearchAuthorized] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [runs, setRuns] = useState<RunView[]>([])
  const [active, setActive] = useState<RunView | null>(null)
  const [comment, setComment] = useState("")

  const selected = active?.results ?? []
  const canReview = platformRole !== "va"

  async function reload() {
    const body = await api(`/api/lead-enrichment/runs?clientId=${encodeURIComponent(clientId)}`, accessToken)
    setRuns((body.runs as RunView[]) ?? [])
  }

  useEffect(() => {
    void reload().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "History could not be loaded."))
  }, [clientId, accessToken])

  useEffect(() => {
    if (!active || (active.status !== "queued" && active.status !== "running")) return
    const timer = window.setInterval(() => {
      void api(`/api/lead-enrichment/runs/${encodeURIComponent(active.id)}?clientId=${encodeURIComponent(clientId)}`, accessToken)
        .then((body) => {
          const run = body.run as RunView
          setActive(run)
          if (run.status !== "queued" && run.status !== "running") void reload()
        })
        .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "The run status could not be refreshed."))
    }, 800)
    return () => window.clearInterval(timer)
  }, [active, clientId, accessToken])

  async function previewFile(file: File, sheetNames = selectedSheets) {
    setBusy(true)
    setError(null)
    try {
      const encoded = await fileToBase64(file)
      setFilename(file.name)
      setContentBase64(encoded)
      const body = await api("/api/lead-enrichment/preview", accessToken, {
        method: "POST",
        body: JSON.stringify({ clientId, filename: file.name, contentBase64: encoded, sheetNames }),
      })
      setSheets((body.sheets as { name: string; rowCount: number }[]) ?? [])
      setSelectedSheets(sheetNames.length ? sheetNames : ((body.sheets as { name: string }[]) ?? []).map((sheet) => sheet.name))
      setHeaders((body.headers as string[]) ?? [])
      setMapping((body.mapping as Record<string, string>) ?? {})
      setPreview((body.preview as typeof preview) ?? [])
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The file could not be previewed.")
    } finally {
      setBusy(false)
    }
  }

  async function startRun() {
    setBusy(true)
    setError(null)
    try {
      const body = await api("/api/lead-enrichment/run", accessToken, {
        method: "POST",
        body: JSON.stringify({
          clientId,
          filename,
          contentBase64,
          sheetNames: selectedSheets,
          mapping,
          mode,
          connection: allowConnectedTest ? connection : "mock",
          processing_authorized: processingAuthorized,
          public_business_research_authorized: researchAuthorized,
        }),
      })
      setActive(body.run as RunView)
      await reload()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The run could not be started.")
    } finally {
      setBusy(false)
    }
  }

  async function review(rowId: string, decision: "approved" | "rejected" | "revision_requested") {
    if (!active) return
    setBusy(true)
    try {
      const body = await api(`/api/lead-enrichment/runs/${encodeURIComponent(active.id)}/review`, accessToken, {
        method: "POST",
        body: JSON.stringify({ clientId, rowId, decision, comment }),
      })
      setActive(body.run as RunView)
      setComment("")
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The review could not be saved.")
    } finally {
      setBusy(false)
    }
  }

  async function download() {
    if (!active) return
    const body = await api(`/api/lead-enrichment/runs/${encodeURIComponent(active.id)}/download?clientId=${encodeURIComponent(clientId)}`, accessToken)
    const blob = new Blob([String(body.csv ?? "")], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `reva-real-estate-leads-${active.requestId}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const progress = useMemo(() => {
    if (!active) return "No run yet"
    if (active.status === "queued") return "Queued"
    if (active.status === "running") return "Processing"
    if (active.status === "failed") return "Failed or partial"
    return active.reportStatus || "Completed"
  }, [active])

  return (
    <section className="grid gap-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
      <div>
        <h2 className="text-lg font-semibold">Lead List Enrichment</h2>
        <p className="mt-1 text-sm text-[var(--ink-soft)]">Upload a CSV or Excel lead list, review proposed updates, and keep original values. This module never contacts a lead or writes CRM records.</p>
      </div>
      {error ? <p className="text-sm text-[var(--status-bad)]" role="alert">{error}</p> : null}
      <label
        className="grid cursor-pointer gap-2 rounded-2xl border border-dashed border-[var(--line)] bg-[var(--desk)] p-4 text-sm"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          const file = event.dataTransfer.files[0]
          if (file) void previewFile(file, [])
        }}
      >
        Drag and drop a CSV or XLSX file, or choose one.
        <input className={fieldClass} type="file" accept=".csv,.xlsx" onChange={(event) => { const file = event.target.files?.[0]; if (file) void previewFile(file, []) }} />
      </label>
      {sheets.length > 1 ? (
        <div className="grid gap-2">
          <p className="text-sm font-medium">Worksheets</p>
          {sheets.map((sheet) => (
            <label key={sheet.name} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={selectedSheets.includes(sheet.name)} onChange={(event) => {
                const next = event.target.checked ? [...selectedSheets, sheet.name] : selectedSheets.filter((name) => name !== sheet.name)
                setSelectedSheets(next)
              }} />
              {sheet.name} · {sheet.rowCount} rows
            </label>
          ))}
        </div>
      ) : null}
      {headers.length ? (
        <div className="grid gap-2 md:grid-cols-2">
          {Object.keys(mapping).map((field) => (
            <label key={field} className="grid gap-1 text-sm">
              {field}
              <select className={fieldClass} value={mapping[field] ?? ""} onChange={(event) => setMapping({ ...mapping, [field]: event.target.value })}>
                <option value="">Not mapped</option>
                {headers.map((header) => <option key={header} value={header}>{header}</option>)}
              </select>
            </label>
          ))}
        </div>
      ) : null}
      {preview.length ? (
        <div className="overflow-auto rounded-2xl border border-[var(--line)]">
          <table className="min-w-full text-left text-sm">
            <thead><tr><th className="px-3 py-2">Sheet</th><th className="px-3 py-2">Row</th><th className="px-3 py-2">Preview</th></tr></thead>
            <tbody>
              {preview.map((row) => (
                <tr key={`${row.sheet}-${row.row_number}`} className="border-t border-[var(--line)]">
                  <td className="px-3 py-2">{row.sheet}</td>
                  <td className="px-3 py-2">{row.row_number}</td>
                  <td className="px-3 py-2">{Object.values(row.fields).slice(0, 4).map(String).join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm">Mode
          <select className={fieldClass} value={mode} onChange={(event) => setMode(event.target.value as EnrichmentMode)}>
            <option value="normalize_only">Normalize Only</option>
            <option value="enrich">Business Contact Enrichment</option>
          </select>
        </label>
        {allowConnectedTest ? (
          <label className="grid gap-1 text-sm">Execution
            <select className={fieldClass} value={connection} onChange={(event) => setConnection(event.target.value as "mock" | "connected_test")}>
              <option value="mock">Mock</option>
              <option value="connected_test">Connected Test</option>
            </select>
          </label>
        ) : <p className="text-sm text-[var(--ink-soft)]">This workspace uses Mock processing. Connected Test and automation secrets stay with Super Admin.</p>}
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={processingAuthorized} onChange={(event) => setProcessingAuthorized(event.target.checked)} /> I authorize processing of this lead list.</label>
      {mode === "enrich" ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={researchAuthorized} onChange={(event) => setResearchAuthorized(event.target.checked)} /> I separately authorize public business research. Private homeowner records will not be researched.</label> : null}
      <button type="button" className="h-11 w-fit rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white disabled:opacity-60" disabled={busy || !filename || !processingAuthorized || (mode === "enrich" && !researchAuthorized)} onClick={() => void startRun()}>
        {busy ? "Working…" : "Start enrichment"}
      </button>
      <p className="text-sm">Progress: {progress}</p>
      {active ? (
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void download()}>Download CSV</button>
            {canReview ? <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void api(`/api/lead-enrichment/runs/${encodeURIComponent(active.id)}/handoff`, accessToken, { method: "POST", body: JSON.stringify({ clientId }) }).then((body) => setActive(body.run as RunView)).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Handoff failed."))}>Prepare approved handoff</button> : null}
          </div>
          <label className="grid gap-1 text-sm">Review comment
            <input className={fieldClass} value={comment} onChange={(event) => setComment(event.target.value)} />
          </label>
          {selected.map((row) => (
            <article key={row.row_id} className="grid gap-2 rounded-2xl border border-[var(--line)] p-4">
              <p className="font-medium">{row.original.name || row.original.company || row.row_id} · {row.status}</p>
              <p className="text-sm text-[var(--ink-soft)]">{row.sheet} row {row.row_number} · Permission: {row.lead.permission_state} · Review: {row.review.decision}</p>
              {row.duplicates.length ? <p className="text-sm text-[var(--status-warn)]">Duplicate indicators: {row.duplicates.map((item) => item.match_type).join(", ")}</p> : null}
              {row.quality_flags.length ? <p className="text-sm">Missing or invalid data: {row.quality_flags.join(", ")}</p> : null}
              {row.status === "restricted" || row.flags.includes("dnc_ambiguous_review") ? <p className="text-sm text-[var(--status-bad)]">Restricted or ambiguous contact. No research or outreach.</p> : null}
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <p className="text-sm font-medium">Original</p>
                  <p className="text-sm text-[var(--ink-soft)]">{row.original.company} · {row.original.emails.join(", ")} · {row.original.phones.join(", ")} · {row.original.website}</p>
                </div>
                <div>
                  <p className="text-sm font-medium">Proposed</p>
                  <p className="text-sm text-[var(--ink-soft)]">{row.findings.map((finding) => `${finding.field}: ${finding.value}`).join(" · ") || "No proposed contact updates"}</p>
                </div>
              </div>
              {row.findings.map((finding) => (
                <p key={`${finding.field}-${finding.value}`} className="text-xs text-[var(--ink-soft)]">Evidence: {finding.evidence} {finding.source_url ? <a className="underline" href={finding.source_url} target="_blank" rel="noreferrer">Source</a> : null}</p>
              ))}
              {row.candidate_urls.map((url) => <a key={url} className="text-xs underline" href={url} target="_blank" rel="noreferrer">{url}</a>)}
              <div className="flex flex-wrap gap-2">
                {canReview ? <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void review(row.row_id, "approved")}>Approve</button> : null}
                {canReview ? <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void review(row.row_id, "rejected")}>Reject</button> : null}
                <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void review(row.row_id, "revision_requested")}>{canReview ? "Request revision" : "Submit for review"}</button>
              </div>
            </article>
          ))}
        </div>
      ) : null}
      <div>
        <h3 className="text-sm font-medium">Execution history</h3>
        {runs.map((run) => (
          <button key={run.id} type="button" className="mt-2 block w-full rounded-2xl border border-[var(--line)] px-3 py-2 text-left text-sm" onClick={() => setActive(run)}>
            {run.createdAt} · {run.mode} · {run.status} · {run.reportStatus || "pending"}
          </button>
        ))}
      </div>
    </section>
  )
}
