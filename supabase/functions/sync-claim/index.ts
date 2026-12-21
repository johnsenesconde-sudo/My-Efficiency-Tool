import { bearerMatches } from "../_shared/contract.ts"
import { json, preflight } from "../_shared/http.ts"
import { activeRun, expireStaleRuns, serviceClient, soleMailbox } from "../_shared/runs.ts"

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
  const mailbox = await soleMailbox(db)
  if (!mailbox) {
    return json({
      error: "No single mailbox exists yet. Sign in and use Sync Inbox once before the daily schedule can claim a run.",
    }, 409)
  }
  await expireStaleRuns(db, mailbox.id)
  const running = await activeRun(db, mailbox.id)
  if (running) return json({ error: "A sync is already running.", sync_run_id: running.id }, 409)
  const syncRunId = crypto.randomUUID()
  const { error } = await db.from("sync_runs").insert({
    id: syncRunId,
    mailbox_id: mailbox.id,
    status: "synchronizing",
    stage: "accepted",
    mode: "daily",
    counts: {},
  })
  if (error) return json({ error: error.message }, 500)
  return json({ accepted: true, sync_run_id: syncRunId, status: "accepted" }, 202)
})
