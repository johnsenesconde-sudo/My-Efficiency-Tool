export const SCHEMA_VERSION = "1.0"
export const STALE_RUN_MS = 15 * 60 * 1000
export const MAX_BODY_BYTES = 1_000_000
export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000
export const RATE_LIMIT_MAX_STARTS = 5

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export type DraftInput = {
  status?: string | null
  exists?: boolean | null
  draft_id?: string | null
  preview?: string | null
  verified_at?: string | null
}

export type MessageInput = {
  provider?: string
  message_id?: string
  thread_id?: string
  subject?: string | null
  sender?: { name?: string | null; email?: string | null } | null
  received_at?: string | null
  labels?: string[] | null
  priority?: string | null
  action_type?: string | null
  requires_attention?: boolean | null
  request?: { summary?: string | null; original_quote?: string | null } | null
  deadline?: { original_text?: string | null; normalized_at?: string | null; is_confirmed?: boolean | null } | null
  draft?: DraftInput | null
  review?: { required?: boolean | null; reason?: string | null } | null
  body_text?: string | null
  observed_at?: string | null
}

export type EmailBatch = {
  schema_version: string
  sync_run_id: string
  batch_id: string
  messages: MessageInput[]
}

export function bearerMatches(header: string | null, secret: string): boolean {
  if (!header || !secret) return false
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header)
  if (!match) return false
  const provided = match[1]
  if (provided.length !== secret.length) return false
  let diff = 0
  for (let i = 0; i < provided.length; i++) diff |= provided.charCodeAt(i) ^ secret.charCodeAt(i)
  return diff === 0
}

export function requireUserAuthorization(
  header: string | null,
): { ok: true; token: string } | { ok: false; status: 401; error: string } {
  if (!header || !/^Bearer\s+\S+/i.test(header.trim())) {
    return { ok: false, status: 401, error: "Sign in is required." }
  }
  const token = header.trim().replace(/^Bearer\s+/i, "")
  if (!token || token.split(".").length < 3) {
    return { ok: false, status: 401, error: "Sign in is required." }
  }
  return { ok: true, token }
}

export function assertBodySize(bytes: number): { ok: true } | { ok: false; error: string } {
  if (!Number.isFinite(bytes) || bytes < 0) return { ok: false, error: "Request body is missing." }
  if (bytes > MAX_BODY_BYTES) return { ok: false, error: "Request body is too large." }
  return { ok: true }
}

export function isStaleRun(heartbeatAt: string | null, nowMs: number, timeoutMs = STALE_RUN_MS): boolean {
  if (!heartbeatAt) return true
  const heartbeat = Date.parse(heartbeatAt)
  if (!Number.isFinite(heartbeat)) return true
  return nowMs - heartbeat > timeoutMs
}

export function draftIsVerified(draft: DraftInput | null | undefined): boolean {
  return Boolean(
    draft &&
      draft.status === "ready" &&
      draft.exists === true &&
      typeof draft.draft_id === "string" &&
      draft.draft_id.trim().length > 0,
  )
}

function isString(value: unknown): value is string {
  return typeof value === "string"
}

export function validateEmailBatch(input: unknown): { ok: true; batch: EmailBatch } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Payload must be an object." }
  const body = input as Record<string, unknown>
  if (body.schema_version !== SCHEMA_VERSION) return { ok: false, error: "Unsupported schema_version." }
  if (!isString(body.sync_run_id) || !UUID_RE.test(body.sync_run_id)) {
    return { ok: false, error: "sync_run_id must be a UUID." }
  }
  if (!isString(body.batch_id) || body.batch_id.trim().length === 0 || body.batch_id.length > 200) {
    return { ok: false, error: "batch_id is required." }
  }
  if (!Array.isArray(body.messages)) return { ok: false, error: "messages must be an array." }
  if (body.messages.length > 100) return { ok: false, error: "A batch can contain at most 100 messages." }
  const messages: MessageInput[] = []
  for (const item of body.messages) {
    if (!item || typeof item !== "object") return { ok: false, error: "Each message must be an object." }
    const message = item as MessageInput
    if (message.provider !== "gmail") return { ok: false, error: "Only gmail messages are accepted." }
    if (!isString(message.message_id) || message.message_id.trim().length === 0) {
      return { ok: false, error: "message_id is required." }
    }
    if (!isString(message.thread_id) || message.thread_id.trim().length === 0) {
      return { ok: false, error: "thread_id is required." }
    }
    if (message.draft?.status === "ready" && !draftIsVerified(message.draft)) {
      return { ok: false, error: "A ready draft requires a verified Gmail draft id." }
    }
    messages.push(message)
  }
  return {
    ok: true,
    batch: {
      schema_version: SCHEMA_VERSION,
      sync_run_id: body.sync_run_id,
      batch_id: body.batch_id,
      messages,
    },
  }
}

export type ActionInput = {
  thread_id?: string
  sender?: { name?: string | null; email?: string | null } | null
  request?: { summary?: string | null; original_quote?: string | null } | null
  deadline?: { original_text?: string | null; normalized_at?: string | null; is_confirmed?: boolean | null } | null
  priority?: string | null
  labels?: string[] | null
  draft?: DraftInput | null
  review?: { required?: boolean | null; reason?: string | null } | null
}

export function validateReconcile(input: unknown):
  | { ok: true; syncRunId: string; snapshotComplete: boolean; actions: ActionInput[] }
  | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Payload must be an object." }
  const body = input as Record<string, unknown>
  if (body.schema_version !== SCHEMA_VERSION) return { ok: false, error: "Unsupported schema_version." }
  if (!isString(body.sync_run_id) || !UUID_RE.test(body.sync_run_id)) {
    return { ok: false, error: "sync_run_id must be a UUID." }
  }
  if (typeof body.snapshot_complete !== "boolean") {
    return { ok: false, error: "snapshot_complete is required." }
  }
  if (!Array.isArray(body.actions)) return { ok: false, error: "actions must be an array." }
  const actions: ActionInput[] = []
  for (const item of body.actions) {
    if (!item || typeof item !== "object") return { ok: false, error: "Each action must be an object." }
    const action = item as ActionInput
    if (!isString(action.thread_id) || action.thread_id.trim().length === 0) {
      return { ok: false, error: "thread_id is required." }
    }
    if (action.draft?.status === "ready" && !draftIsVerified(action.draft)) {
      return { ok: false, error: "A ready draft requires a verified Gmail draft id." }
    }
    actions.push(action)
  }
  return { ok: true, syncRunId: body.sync_run_id, snapshotComplete: body.snapshot_complete, actions }
}

export function threadsToDeactivate(input: {
  existingActive: string[]
  incoming: string[]
  snapshotComplete: boolean
  runOpen: boolean
}): string[] {
  if (!input.runOpen || !input.snapshotComplete) return []
  const incoming = new Set(input.incoming)
  return input.existingActive.filter((id) => !incoming.has(id))
}

export function progressCanApply(input: {
  runStatus: string
  eventStatus: string
}): boolean {
  const terminal = input.runStatus === "completed" || input.runStatus === "completed_with_errors" || input.runStatus === "failed"
  if (!terminal) return true
  return input.eventStatus === "completed" || input.eventStatus === "completed_with_errors" || input.eventStatus === "failed"
}
