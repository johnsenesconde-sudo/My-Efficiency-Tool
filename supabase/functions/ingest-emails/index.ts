import { assertBodySize, bearerMatches, validateEmailBatch } from "../_shared/contract.ts"
import { json, preflight } from "../_shared/http.ts"
import { loadRun, rememberBatch, serviceClient, touchRun, upsertMessages } from "../_shared/runs.ts"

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
  const batch = validateEmailBatch(parsed)
  if (!batch.ok) return json({ error: batch.error }, 400)
  const run = await loadRun(db, batch.batch.sync_run_id)
  if (!run) return json({ error: "Unknown sync run." }, 404)
  if (!OPEN.has(run.status)) return json({ error: "This sync run is no longer accepting mail.", duplicate: false }, 409)
  const duplicate = await rememberBatch(db, run.id, batch.batch.batch_id)
  if (duplicate) return json({ ok: true, duplicate: true }, 200)
  await upsertMessages(db, run.mailbox_id, batch.batch.messages)
  await touchRun(db, run.id, { status: "synchronizing", stage: "synchronizing_records" })
  return json({ ok: true, stored: batch.batch.messages.length }, 200)
})
