import { assertBodySize, bearerMatches } from "../_shared/contract.ts"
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
  const status = body.status === "completed" || body.status === "completed_with_errors" || body.status === "failed"
    ? body.status
    : ""
  if (!syncRunId || !status || typeof body.snapshot_complete !== "boolean") {
    return json({ error: "sync_run_id, status, and snapshot_complete are required." }, 400)
  }
  const run = await loadRun(db, syncRunId)
  if (!run) return json({ error: "Unknown sync run." }, 404)
  if (run.status === "completed" || run.status === "failed" || run.status === "completed_with_errors") {
    return json({ ok: true, duplicate: true }, 200)
  }
  const success = status !== "failed" && body.snapshot_complete === true
  const { error } = await db.from("sync_runs").update({
    status: success ? status : "failed",
    stage: success ? "completed" : "failed",
    snapshot_complete: body.snapshot_complete === true,
    counts: body.counts ?? {},
    error: success ? null : "Sync did not finish with a complete snapshot.",
    completed_at: typeof body.completed_at === "string" ? body.completed_at : new Date().toISOString(),
    heartbeat_at: new Date().toISOString(),
  }).eq("id", syncRunId)
  if (error) return json({ error: error.message }, 500)
  if (success) {
    await db.from("mailboxes").update({
      connected: true,
      last_successful_sync_at: new Date().toISOString(),
    }).eq("id", run.mailbox_id)
  }
  return json({ ok: true, status: success ? status : "failed" }, 200)
})
