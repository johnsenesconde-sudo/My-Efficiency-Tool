import { assertBodySize, bearerMatches, progressCanApply } from "../_shared/contract.ts"
import { json, preflight } from "../_shared/http.ts"
import { loadRun, serviceClient } from "../_shared/runs.ts"

Deno.serve(async (request) => {
  const early = preflight(request)
  if (early) return early
  if (request.method !== "POST") return json({ error: "Use POST." }, 405)
  const db = serviceClient()
  const secret = Deno.env.get("EFFICIENCY_INGESTION_SECRET")?.trim() ?? ""
  if (!db || !secret) return json({ error: "Integration not configured." }, 503)
  if (!bearerMatches(request.headers.get("Authorization"), secret)) {
    return json({ error: "Ingestion credential was rejected." }, 401)
  }
  const raw = await request.text()
  const size = assertBodySize(new TextEncoder().encode(raw).length)
  if (!size.ok) return json({ error: size.error }, 413)
  let body: Record<string, unknown>
  try {
    body = JSON.parse(raw) as Record<string, unknown>
  } catch {
    return json({ error: "Payload is not valid JSON." }, 400)
  }
  const syncRunId = typeof body.sync_run_id === "string" ? body.sync_run_id : ""
  const eventId = typeof body.event_id === "string" ? body.event_id : ""
  const sequence = typeof body.sequence === "number" ? body.sequence : NaN
  const status = typeof body.status === "string" ? body.status : ""
  const stage = typeof body.stage === "string" ? body.stage : null
  if (!syncRunId || !eventId || !Number.isFinite(sequence) || !status) {
    return json({ error: "sync_run_id, event_id, sequence, and status are required." }, 400)
  }
  const run = await loadRun(db, syncRunId)
  if (!run) return json({ error: "Unknown sync run." }, 404)
  if (!progressCanApply({ runStatus: run.status, eventStatus: status })) {
    return json({ ok: true, ignored: true }, 200)
  }
  const { error } = await db.from("sync_events").insert({
    sync_run_id: syncRunId,
    event_id: eventId,
    sequence,
    status,
    stage,
    counts: body.counts ?? {},
    reported_at: typeof body.reported_at === "string" ? body.reported_at : new Date().toISOString(),
  })
  if (error && /duplicate|unique/i.test(error.message)) return json({ ok: true, duplicate: true }, 200)
  if (error) return json({ error: error.message }, 500)
  if (run.status !== "completed" && run.status !== "failed" && run.status !== "completed_with_errors") {
    await db.from("sync_runs").update({
      status: status === "failed" ? "failed" : "synchronizing",
      stage,
      counts: body.counts ?? {},
      heartbeat_at: new Date().toISOString(),
      ...(status === "failed" ? { completed_at: new Date().toISOString(), error: "n8n reported a failure." } : {}),
    }).eq("id", syncRunId)
  }
  return json({ ok: true }, 200)
})
