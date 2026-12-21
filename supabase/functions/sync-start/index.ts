import { createClient } from "npm:@supabase/supabase-js@2"

const STALE_RUN_MS = 15 * 60 * 1000
const OPEN = ["accepted", "connecting", "synchronizing", "running"]

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  })
}

function requireUserAuthorization(header: string | null) {
  if (!header || !/^Bearer\s+\S+/i.test(header.trim())) {
    return { ok: false as const, status: 401, error: "Sign in is required." }
  }
  const token = header.trim().replace(/^Bearer\s+/i, "")
  if (!token || token.split(".").length < 3) {
    return { ok: false as const, status: 401, error: "Sign in is required." }
  }
  return { ok: true as const, token }
}

function isStaleRun(heartbeatAt: string | null, nowMs: number) {
  if (!heartbeatAt) return true
  const heartbeat = Date.parse(heartbeatAt)
  if (!Number.isFinite(heartbeat)) return true
  return nowMs - heartbeat > STALE_RUN_MS
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders })
  if (request.method !== "POST") return json({ error: "Use POST." }, 405)

  const auth = requireUserAuthorization(request.headers.get("Authorization"))
  if (!auth.ok) return json({ error: auth.error, state: "failed" }, auth.status)

  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.trim() ?? ""
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim() ?? ""
  const webhookUrl = Deno.env.get("N8N_WEBHOOK_URL")?.trim() ?? ""
  const triggerSecret = Deno.env.get("N8N_TRIGGER_SECRET")?.trim() ?? ""
  const ingestionSecret = Deno.env.get("EFFICIENCY_INGESTION_SECRET")?.trim() ?? ""
  if (!supabaseUrl || !serviceKey || !webhookUrl || !triggerSecret || !ingestionSecret) {
    return json({
      error: "Integration not configured. Add the Edge Function secrets, then deploy this function.",
      state: "not_configured",
    }, 503)
  }

  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData, error: userError } = await db.auth.getUser(auth.token)
  if (userError || !userData.user) return json({ error: "Sign in is required.", state: "failed" }, 401)
  const email = userData.user.email
  if (!email) return json({ error: "This account has no email address.", state: "failed" }, 400)

  try {
    const { data: existingMailbox, error: mailboxError } = await db
      .from("mailboxes")
      .select("id, address")
      .eq("owner_id", userData.user.id)
      .maybeSingle()
    if (mailboxError) throw new Error(mailboxError.message)
    let mailbox = existingMailbox as { id: string; address: string } | null
    if (!mailbox) {
      const { data: created, error: insertMailboxError } = await db
        .from("mailboxes")
        .insert({ owner_id: userData.user.id, address: email, connected: false })
        .select("id, address")
        .single()
      if (insertMailboxError) throw new Error(insertMailboxError.message)
      mailbox = created as { id: string; address: string }
    }

    const since = new Date(Date.now() - STALE_RUN_MS).toISOString()
    const { count, error: countError } = await db
      .from("sync_runs")
      .select("id", { count: "exact", head: true })
      .eq("mailbox_id", mailbox.id)
      .gte("started_at", since)
    if (countError) throw new Error(countError.message)
    if ((count ?? 0) >= 5) {
      return json({ error: "Too many sync attempts. Wait a few minutes and try again.", state: "failed" }, 429)
    }

    const { data: openRuns, error: openError } = await db
      .from("sync_runs")
      .select("id, status, heartbeat_at")
      .eq("mailbox_id", mailbox.id)
      .in("status", OPEN)
    if (openError) throw new Error(openError.message)
    const now = Date.now()
    for (const run of openRuns ?? []) {
      if (!isStaleRun(run.heartbeat_at, now)) continue
      const { error: expireError } = await db
        .from("sync_runs")
        .update({
          status: "failed",
          stage: "failed",
          error: "This run went quiet for 15 minutes and was closed so a new sync can start.",
          completed_at: new Date(now).toISOString(),
        })
        .eq("id", run.id)
        .in("status", OPEN)
      if (expireError) throw new Error(expireError.message)
    }

    const { data: running, error: runningError } = await db
      .from("sync_runs")
      .select("id")
      .eq("mailbox_id", mailbox.id)
      .in("status", OPEN)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle()
    if (runningError) throw new Error(runningError.message)
    if (running) {
      return json({
        error: "A sync is already running.",
        state: "already_running",
        sync_run_id: running.id,
      }, 409)
    }

    const syncRunId = crypto.randomUUID()
    const { error: insertError } = await db.from("sync_runs").insert({
      id: syncRunId,
      mailbox_id: mailbox.id,
      status: "connecting",
      stage: "connecting",
      mode: "app_sync",
      counts: {},
    })
    if (insertError) return json({ error: insertError.message, state: "failed" }, 500)

    let webhookResponse: Response
    try {
      webhookResponse = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Efficiency-Trigger-Key": triggerSecret,
        },
        body: JSON.stringify({
          schema_version: "1.0",
          sync_run_id: syncRunId,
          mode: "app_sync",
          requested_at: new Date().toISOString(),
          source: "reva_efficiency",
        }),
      })
    } catch {
      await db.from("sync_runs").update({
        status: "failed",
        stage: "failed",
        error: "The n8n webhook could not be reached. No second run was started.",
        completed_at: new Date().toISOString(),
      }).eq("id", syncRunId)
      return json({ error: "The n8n webhook could not be reached.", state: "failed", sync_run_id: syncRunId }, 502)
    }

    if (webhookResponse.status !== 202 && !webhookResponse.ok) {
      await db.from("sync_runs").update({
        status: "failed",
        stage: "failed",
        error: `n8n returned HTTP ${webhookResponse.status}.`,
        completed_at: new Date().toISOString(),
      }).eq("id", syncRunId)
      return json({
        error: `n8n returned HTTP ${webhookResponse.status}.`,
        state: "failed",
        sync_run_id: syncRunId,
      }, 502)
    }

    await db.from("sync_runs").update({ status: "synchronizing", stage: "accepted" }).eq("id", syncRunId)
    return json({ accepted: true, state: "synchronizing", sync_run_id: syncRunId }, 202)
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync could not start."
    return json({ error: message, state: "failed" }, 500)
  }
})
