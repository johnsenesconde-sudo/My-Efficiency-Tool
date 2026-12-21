import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2"
import {
  STALE_RUN_MS,
  draftIsVerified,
  isStaleRun,
  type ActionInput,
  type MessageInput,
} from "./contract.ts"

const OPEN = ["accepted", "connecting", "synchronizing", "running"]

export function serviceClient(): SupabaseClient | null {
  const url = Deno.env.get("SUPABASE_URL")
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export function integrationSecrets(): { webhookUrl: string; triggerSecret: string; ingestionSecret: string } | null {
  const webhookUrl = Deno.env.get("N8N_WEBHOOK_URL")?.trim() ?? ""
  const triggerSecret = Deno.env.get("N8N_TRIGGER_SECRET")?.trim() ?? ""
  const ingestionSecret = Deno.env.get("EFFICIENCY_INGESTION_SECRET")?.trim() ?? ""
  if (!webhookUrl || !triggerSecret || !ingestionSecret) return null
  return { webhookUrl, triggerSecret, ingestionSecret }
}

type RunRow = {
  id: string
  mailbox_id: string
  status: string
  heartbeat_at: string | null
  snapshot_complete: boolean
}

export async function expireStaleRuns(db: SupabaseClient, mailboxId: string, nowMs = Date.now()) {
  const { data, error } = await db
    .from("sync_runs")
    .select("id, mailbox_id, status, heartbeat_at, snapshot_complete")
    .eq("mailbox_id", mailboxId)
    .in("status", OPEN)
  if (error) throw new Error(error.message)
  for (const run of (data ?? []) as RunRow[]) {
    if (!isStaleRun(run.heartbeat_at, nowMs, STALE_RUN_MS)) continue
    const { error: updateError } = await db
      .from("sync_runs")
      .update({
        status: "failed",
        stage: "failed",
        error: "This run went quiet for 15 minutes and was closed so a new sync can start.",
        completed_at: new Date(nowMs).toISOString(),
      })
      .eq("id", run.id)
      .in("status", OPEN)
    if (updateError) throw new Error(updateError.message)
  }
}

export async function activeRun(db: SupabaseClient, mailboxId: string): Promise<RunRow | null> {
  const { data, error } = await db
    .from("sync_runs")
    .select("id, mailbox_id, status, heartbeat_at, snapshot_complete")
    .eq("mailbox_id", mailboxId)
    .in("status", OPEN)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as RunRow | null) ?? null
}

export async function tooManyRecentStarts(db: SupabaseClient, mailboxId: string): Promise<boolean> {
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString()
  const { count, error } = await db
    .from("sync_runs")
    .select("id", { count: "exact", head: true })
    .eq("mailbox_id", mailboxId)
    .gte("started_at", since)
  if (error) throw new Error(error.message)
  return (count ?? 0) >= 5
}

export async function ensureMailbox(db: SupabaseClient, ownerId: string, address: string) {
  const { data, error } = await db
    .from("mailboxes")
    .select("id, address")
    .eq("owner_id", ownerId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (data) return data as { id: string; address: string }
  const { data: created, error: insertError } = await db
    .from("mailboxes")
    .insert({ owner_id: ownerId, address, connected: false })
    .select("id, address")
    .single()
  if (insertError) throw new Error(insertError.message)
  return created as { id: string; address: string }
}

export async function soleMailbox(db: SupabaseClient) {
  const { data, error } = await db.from("mailboxes").select("id, address").limit(2)
  if (error) throw new Error(error.message)
  const rows = data ?? []
  if (rows.length !== 1) return null
  return rows[0] as { id: string; address: string }
}

export async function loadRun(db: SupabaseClient, syncRunId: string): Promise<RunRow | null> {
  const { data, error } = await db
    .from("sync_runs")
    .select("id, mailbox_id, status, heartbeat_at, snapshot_complete")
    .eq("id", syncRunId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as RunRow | null) ?? null
}

export async function touchRun(db: SupabaseClient, syncRunId: string, patch: Record<string, unknown>) {
  const { error } = await db
    .from("sync_runs")
    .update({ ...patch, heartbeat_at: new Date().toISOString() })
    .eq("id", syncRunId)
  if (error) throw new Error(error.message)
}

function messageRow(mailboxId: string, message: MessageInput) {
  const ready = draftIsVerified(message.draft)
  return {
    mailbox_id: mailboxId,
    gmail_message_id: message.message_id,
    gmail_thread_id: message.thread_id,
    subject: message.subject ?? null,
    sender_name: message.sender?.name ?? null,
    sender_email: message.sender?.email ?? null,
    received_at: message.received_at ?? null,
    labels: message.labels ?? [],
    priority: message.priority ?? null,
    action_type: message.action_type ?? null,
    requires_attention: message.requires_attention === true,
    request_summary: message.request?.summary ?? null,
    request_quote: message.request?.original_quote ?? null,
    deadline_text: message.deadline?.original_text ?? null,
    deadline_normalized_at: message.deadline?.normalized_at ?? null,
    deadline_confirmed: message.deadline?.is_confirmed ?? null,
    draft_status: ready ? "ready" : (message.draft?.status ?? null),
    draft_exists: ready,
    draft_id: ready ? message.draft?.draft_id ?? null : null,
    draft_preview: ready ? message.draft?.preview ?? null : null,
    draft_verified_at: ready ? message.draft?.verified_at ?? null : null,
    review_required: message.review?.required === true,
    review_reason: message.review?.reason ?? null,
    body_text: message.body_text ?? null,
    observed_at: message.observed_at ?? null,
  }
}

export async function upsertMessages(db: SupabaseClient, mailboxId: string, messages: MessageInput[]) {
  if (messages.length === 0) return
  const rows = messages.map((message) => messageRow(mailboxId, message))
  const { error } = await db.from("messages").upsert(rows, { onConflict: "mailbox_id,gmail_message_id" })
  if (error) throw new Error(error.message)
}

export async function rememberBatch(db: SupabaseClient, syncRunId: string, batchId: string): Promise<boolean> {
  const { error } = await db.from("ingest_batches").insert({ sync_run_id: syncRunId, batch_id: batchId })
  if (!error) return false
  if (error.code === "23505" || /duplicate|unique/i.test(error.message)) return true
  throw new Error(error.message)
}

export async function reconcileActions(
  db: SupabaseClient,
  mailboxId: string,
  actions: ActionInput[],
  snapshotComplete: boolean,
  runOpen: boolean,
) {
  const rows = actions.map((action) => {
    const ready = draftIsVerified(action.draft)
    return {
      mailbox_id: mailboxId,
      gmail_thread_id: action.thread_id,
      sender_name: action.sender?.name ?? null,
      sender_email: action.sender?.email ?? null,
      request_summary: action.request?.summary ?? null,
      request_quote: action.request?.original_quote ?? null,
      deadline_text: action.deadline?.original_text ?? null,
      priority: action.priority ?? null,
      labels: action.labels ?? [],
      draft_status: ready ? "ready" : (action.draft?.status ?? null),
      draft_exists: ready,
      draft_id: ready ? action.draft?.draft_id ?? null : null,
      review_required: action.review?.required === true,
      review_reason: action.review?.reason ?? null,
      active: true,
      updated_at: new Date().toISOString(),
    }
  })
  if (rows.length > 0) {
    const { error } = await db.from("action_items").upsert(rows, { onConflict: "mailbox_id,gmail_thread_id" })
    if (error) throw new Error(error.message)
  }
  if (!runOpen || !snapshotComplete) return []
  const { data, error } = await db
    .from("action_items")
    .select("gmail_thread_id")
    .eq("mailbox_id", mailboxId)
    .eq("active", true)
  if (error) throw new Error(error.message)
  const incoming = new Set(actions.map((action) => action.thread_id).filter((id): id is string => Boolean(id)))
  const stale = (data ?? [])
    .map((row) => String(row.gmail_thread_id))
    .filter((id) => !incoming.has(id))
  if (stale.length === 0) return []
  const { error: hideError } = await db
    .from("action_items")
    .update({ active: false, updated_at: new Date().toISOString() })
    .eq("mailbox_id", mailboxId)
    .in("gmail_thread_id", stale)
  if (hideError) throw new Error(hideError.message)
  return stale
}
