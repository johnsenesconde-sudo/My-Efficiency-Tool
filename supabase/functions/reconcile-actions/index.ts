import { assertBodySize, bearerMatches, validateReconcile } from "../_shared/contract.ts"
import { json, preflight } from "../_shared/http.ts"
import { loadRun, reconcileActions, serviceClient, touchRun } from "../_shared/runs.ts"

const OPEN = new Set(["accepted", "connecting", "synchronizing", "running"])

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
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return json({ error: "Payload is not valid JSON." }, 400)
  }
  const body = validateReconcile(parsed)
  if (!body.ok) return json({ error: body.error }, 400)
  const run = await loadRun(db, body.syncRunId)
  if (!run) return json({ error: "Unknown sync run." }, 404)
  if (!OPEN.has(run.status)) return json({ error: "This sync run cannot change the action queue." }, 409)
  const deactivated = await reconcileActions(db, run.mailbox_id, body.actions, body.snapshotComplete, true)
  await touchRun(db, run.id, {
    status: "synchronizing",
    stage: "reconciling_action_items",
    snapshot_complete: body.snapshotComplete,
  })
  return json({ ok: true, upserted: body.actions.length, deactivated: deactivated.length }, 200)
})
