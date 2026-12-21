import { useEffect, useState } from "react"
import { FACT_FIELDS, MAX_TRANSCRIPT_CHARS, OPT_OUT_TRANSCRIPT, SAMPLE_TRANSCRIPT, displayFact, type AnalysisReport } from "@/command/acquisitions-core"
import type { TestRun } from "@/command/types"

const fieldClass =
  "w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 py-2 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

type Status = {
  analysisConfigured: boolean
  transcriptWebhook: string
  eventWebhook: string
  five9Connected: boolean
  relayReachableFromN8n: boolean
  relayReason: string
  modelInExport: string
  credentialInExport: boolean
}

export function AcquisitionsLab({
  accessToken,
  projectId,
  onRun,
}: {
  accessToken: string
  projectId: string
  onRun: (run: TestRun) => void
}) {
  const [status, setStatus] = useState<Status | null>(null)
  const [transcript, setTranscript] = useState(SAMPLE_TRANSCRIPT)
  const [authorized, setAuthorized] = useState(false)
  const [complete, setComplete] = useState(true)
  const [running, setRunning] = useState(false)
  const [phase, setPhase] = useState("not tested")
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<AnalysisReport | null>(null)
  const [raw, setRaw] = useState<unknown>(null)
  const [durationMs, setDurationMs] = useState<number | null>(null)
  const [httpStatus, setHttpStatus] = useState<number | null>(null)
  const [storeNote, setStoreNote] = useState<string | null>(null)
  const [events, setEvents] = useState<Array<{ event_id: string; source: string; kind: string; call_id: string | null; received_at: string }>>([])

  async function loadEvents() {
    const response = await fetch("/api/acquisitions/events", { headers: { Authorization: `Bearer ${accessToken}` } })
    const body = await response.json() as { events?: Array<{ event_id: string; source: string; kind: string; call_id: string | null; received_at: string }> }
    setEvents(Array.isArray(body.events) ? body.events : [])
  }

  useEffect(() => {
    void fetch("/api/acquisitions/status", { headers: { Authorization: `Bearer ${accessToken}` } })
      .then((response) => response.json())
      .then((body: Status) => setStatus(body))
      .catch(() => setError("The acquisitions status could not be read."))
    void loadEvents().catch(() => setEvents([]))
  }, [accessToken])

  async function run(useSample: boolean) {
    if (running) return
    setRunning(true)
    setError(null)
    setReport(null)
    setPhase("running")
    const started = new Date().toISOString()
    const submitted = useSample ? SAMPLE_TRANSCRIPT : transcript
    try {
      const response = await fetch("/api/acquisitions/analyze", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          useSample,
          transcript: submitted,
          processing_authorized: authorized,
          transcript_complete: complete,
        }),
      })
      const body = await response.json() as {
        status?: TestRun["status"]
        error?: string
        report?: AnalysisReport
        durationMs?: number
        httpStatus?: number
        callId?: string
        analysisId?: string
        validation?: string
        actual?: unknown
      }
      const finished = new Date().toISOString()
      setPhase(body.status || "failed")
      setError(body.error ?? null)
      setReport(body.report ?? null)
      setRaw(body.report ?? body.actual ?? body)
      setDurationMs(body.durationMs ?? null)
      setHttpStatus(body.httpStatus ?? response.status)
      onRun({
        id: body.analysisId || crypto.randomUUID(),
        projectId,
        workflowVersion: "REVA | Five9 - AI Acquisitions Call Analyst V2.0 - Dashboard Testing",
        scenario: useSample ? "sample conversation" : "custom transcript",
        status: body.status || "failed",
        request: { source: "manual_test", call_id: body.callId, analysis_id: body.analysisId, transcript_characters: submitted.length },
        expected: useSample ? { analysis_status: "review_required", test_mode: true, human_review_required: true } : { human_review_required: true },
        actual: body.report ?? body.error ?? null,
        validation: body.validation || body.error || "No validated report.",
        error: body.error ?? null,
        startedAt: started,
        finishedAt: finished,
        durationMs: body.durationMs ?? null,
        notes: (body.report?.quality.flags ?? []).join(", "),
        source: "dashboard",
      })
    } catch (reason) {
      setPhase("failed")
      setError(reason instanceof Error ? reason.message : "The analysis could not be started.")
    } finally {
      setRunning(false)
    }
  }

  async function sendSynthetic(eventType: string) {
    setError(null)
    const started = new Date().toISOString()
    const response = await fetch("/api/acquisitions/synthetic-event", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ event_type: eventType }),
    })
    const body = await response.json() as { status?: TestRun["status"]; error?: string; durationMs?: number; actual?: unknown; five9Connected?: boolean }
    setPhase(body.status || "blocked")
    setError(body.error || "Synthetic event relay is blocked.")
    setRaw(body.actual ?? body)
    setDurationMs(body.durationMs ?? null)
    onRun({
      id: crypto.randomUUID(),
      projectId,
      workflowVersion: "REVA | Five9 - AI Acquisitions Call Analyst V2.0 - Dashboard Testing",
      scenario: `synthetic ${eventType}`,
      status: body.status || "blocked",
      request: { event_type: eventType, source: "synthetic_test" },
      expected: { durable: true, five9Connected: false },
      actual: body.actual ?? body.error ?? null,
      validation: body.error || "Synthetic relay did not complete.",
      error: body.error ?? null,
      startedAt: started,
      finishedAt: new Date().toISOString(),
      durationMs: body.durationMs ?? null,
      notes: "Five9 is not connected.",
      source: "dashboard",
    })
  }

  async function testLocalStore() {
    const response = await fetch("/api/acquisitions/local-event-store", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: "{}",
    })
    const body = await response.json() as { status?: string; note?: string; error?: string }
    setStoreNote(body.note || body.error || body.status || "Local store check finished.")
    setRaw(body)
    await loadEvents()
  }

  const facts = report?.analysis.seller_facts
  return (
    <section className="mt-4 grid gap-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Acquisitions Call Analyst</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--ink-soft)]">
          Manual transcript tests are separate from Five9. Use fictional conversations only. Five9 is not connected. This screen does not contact sellers or update a CRM.
        </p>
      </div>
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
        <p>Analysis secret: {status?.analysisConfigured ? "Stored on the server" : "Not configured"}</p>
        <p className="mt-1">Transcript webhook: {status?.transcriptWebhook ?? "checking"}</p>
        <p className="mt-1">Synthetic event webhook: {status?.eventWebhook ?? "checking"}</p>
        <p className="mt-1">Five9: Not connected</p>
        <p className="mt-1 text-[var(--ink-soft)]">{status?.relayReason}</p>
        <p className="mt-1 text-[var(--ink-soft)]">Export model: {status?.modelInExport ?? "unknown"}. Credential attached in the export: {status?.credentialInExport ? "yes" : "no"}.</p>
      </article>
      <label className="grid gap-2 text-sm">
        Transcript
        <textarea className={fieldClass + " min-h-40"} value={transcript} maxLength={MAX_TRANSCRIPT_CHARS} onChange={(event) => setTranscript(event.target.value)} />
      </label>
      <p className="text-sm text-[var(--ink-soft)]">{transcript.length} / {MAX_TRANSCRIPT_CHARS} characters</p>
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
        <h3 className="font-medium">Preview</h3>
        <pre className="mt-2 whitespace-pre-wrap text-sm">{transcript.trim() || "No transcript entered."}</pre>
      </article>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="h-10 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => setTranscript(SAMPLE_TRANSCRIPT)}>Sample conversation</button>
        <button type="button" className="h-10 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => setTranscript(OPT_OUT_TRANSCRIPT)}>Opt-out sample</button>
        <button type="button" className="h-10 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => setTranscript("")}>Clear input</button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={authorized} onChange={(event) => setAuthorized(event.target.checked)} />
        I confirm this is a fictional transcript authorized for internal review.
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={complete} onChange={(event) => setComplete(event.target.checked)} />
        This transcript is complete.
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={running || !authorized} className="h-10 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white disabled:opacity-50" onClick={() => void run(true)}>
          {running ? "Running" : "Sample Conversation Test"}
        </button>
        <button type="button" disabled={running || !authorized || !transcript.trim()} className="h-10 rounded-full border border-[var(--line)] px-4 text-sm disabled:opacity-50" onClick={() => void run(false)}>
          Run Analysis
        </button>
      </div>
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
        <p>Status: {phase}</p>
        <p className="mt-1">Duration: {durationMs == null ? "Not available" : `${durationMs} ms`}</p>
        <p className="mt-1">Response status: {httpStatus ?? "Not available"}</p>
        {error ? <p className="mt-2" role="alert">{error}</p> : null}
      </article>
      {report ? (
        <div className="grid gap-3">
          <p className="text-sm">Human review is required. Evidence matching only checks that the quoted text appears in the transcript.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["Call summary", report.analysis.call_summary],
              ["Call outcome", report.analysis.call_outcome],
              ["Seller name", displayFact(facts?.seller_name)],
              ["Property address", displayFact(facts?.property_address)],
              ["Seller motivation", displayFact(facts?.seller_motivation)],
              ["Asking price", displayFact(facts?.asking_price)],
              ["Property condition", displayFact(facts?.property_condition)],
              ["Selling timeline", displayFact(facts?.selling_timeline)],
              ["Negotiation flexibility", displayFact(facts?.negotiation_flexibility)],
              ["Decision-maker status", displayFact(facts?.decision_maker_status)],
              ["Occupancy", displayFact(facts?.occupancy)],
              ["Follow-up commitment", displayFact(facts?.follow_up_commitment)],
              ["Contact opt-out", report.analysis.contact_opt_out || "Requires review"],
            ].map(([label, value]) => (
              <article key={label} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
                <p className="text-sm text-[var(--ink-soft)]">{label}</p>
                <p className="mt-2 text-sm">{value || "Requires review"}</p>
              </article>
            ))}
          </div>
          <article className="overflow-x-auto rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
            <h3 className="font-medium">Supporting evidence</h3>
            <table className="mt-2 w-full text-left">
              <thead>
                <tr className="text-[var(--ink-soft)]">
                  <th className="py-1 pr-3 font-medium">Fact</th>
                  <th className="py-1 pr-3 font-medium">Value</th>
                  <th className="py-1 font-medium">Evidence</th>
                </tr>
              </thead>
              <tbody>
                {FACT_FIELDS.map((field) => (
                  <tr key={field} className="border-t border-[var(--line)]">
                    <td className="py-2 pr-3">{field.replaceAll("_", " ")}</td>
                    <td className="py-2 pr-3">{displayFact(facts?.[field])}</td>
                    <td className="py-2">{facts?.[field]?.evidence ?? "Not stated"}</td>
                  </tr>
                ))}
                <tr className="border-t border-[var(--line)]">
                  <td className="py-2 pr-3">opt out</td>
                  <td className="py-2 pr-3">{report.analysis.contact_opt_out}</td>
                  <td className="py-2">{report.analysis.opt_out_evidence ?? "Not stated"}</td>
                </tr>
              </tbody>
            </table>
          </article>
          <List title="Objections" items={report.analysis.objections} />
          <List title="Recommended internal tasks" items={report.analysis.recommended_tasks} />
          <List title="Missing information" items={report.analysis.missing_information} />
          <List title="Quality flags" items={report.quality.flags} />
          <div className="flex gap-2">
            <button type="button" className="h-10 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void navigator.clipboard.writeText(JSON.stringify(report, null, 2))}>Copy report</button>
            <button type="button" className="h-10 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => download(report)}>Download report</button>
          </div>
        </div>
      ) : null}
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <h3 className="font-medium">Five9 event simulation</h3>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">These are synthetic events. A successful local check does not mean Five9 is connected. The remote workflow cannot reach this computer.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {["demo_call_started", "demo_call_ended", "demo_stream_status"].map((eventType) => (
            <button key={eventType} type="button" className="h-10 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void sendSynthetic(eventType)}>{eventType}</button>
          ))}
          <button type="button" className="h-10 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void testLocalStore()}>Check local event store</button>
        </div>
        {storeNote ? <p className="mt-2 text-sm">{storeNote}</p> : null}
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-medium">Stored events</h4>
            <button type="button" className="h-10 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void loadEvents()}>Refresh events</button>
          </div>
          {events.length === 0 ? <p className="mt-2 text-sm text-[var(--ink-soft)]">No stored events are available on this computer.</p> : (
            <ul className="mt-2 grid gap-2 text-sm">
              {events.map((event) => (
                <li key={event.event_id}>{event.source} · {event.kind} · {event.call_id ?? "No call ID"} · {event.received_at}</li>
              ))}
            </ul>
          )}
        </div>
      </article>
      {raw ? <pre className="overflow-x-auto rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-xs">{JSON.stringify(raw, null, 2)}</pre> : null}
    </section>
  )
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
      <h3 className="font-medium">{title}</h3>
      {items.length === 0 ? <p className="mt-2 text-[var(--ink-soft)]">None returned</p> : <ul className="mt-2 grid gap-1">{items.map((item) => <li key={item}>{item}</li>)}</ul>}
    </article>
  )
}

function download(report: AnalysisReport) {
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `${report.analysis_id}.json`
  link.click()
  URL.revokeObjectURL(url)
}
