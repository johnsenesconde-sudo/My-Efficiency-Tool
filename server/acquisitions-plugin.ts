import { randomUUID } from "node:crypto"
import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"
import { SAMPLE_TRANSCRIPT, SYNTHETIC_EVENTS, classifyOptOut, classifySample, validId, validateAnalysisReport, validateTranscriptRequest } from "../src/command/acquisitions-core.ts"
import { callIdFromPayload, domainIdFromPayload, validateFive9Envelope } from "../supabase/functions/_shared/five9-event-contract.ts"
import { listFive9Events, persistFive9Event } from "./five9-events.ts"
import { accessTokenRecoverySession } from "./auth.ts"
import { requireProduct } from "./product-access.ts"

const TRANSCRIPT_URL = "https://n8n-sen.revaglobal.ai/webhook/five9/acquisitions/v2/transcript-ready"
const EVENT_URL = "https://n8n-sen.revaglobal.ai/webhook/five9/acquisitions/v2/test-event"
const RUN_TIMEOUT_MS = 120_000
const MAX_BODY_BYTES = 2_000_000
const activeRuns = new Set<string>()

type EnvMap = Record<string, string>

function json(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.end(JSON.stringify(body))
}

function readBody(req: IncomingMessage) {
  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on("data", (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error("body_too_large"))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")))
    req.on("error", reject)
  })
}

async function requireUser(req: IncomingMessage, env: EnvMap) {
  const header = req.headers.authorization
  if (!header?.startsWith("Bearer ")) return null
  const url = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return null
  const response = await fetch(`${url.replace(/\/$/, "")}/auth/v1/user`, {
    headers: { Authorization: header, apikey: key },
  })
  if (!response.ok) return null
  const user = (await response.json()) as { id?: string }
  if (!user.id) return null
  return { id: user.id, recoverySession: accessTokenRecoverySession(header.slice("Bearer ".length).trim()) }
}

function relayAuthorized(req: IncomingMessage, env: EnvMap) {
  const expected = env.N8N_FIVE9_RELAY_KEY
  const received = req.headers["x-reva-five9-relay-key"]
  return Boolean(expected && typeof received === "string" && received === expected)
}

async function webhookStatus(url: string) {
  try {
    const response = await fetch(url, { method: "GET" })
    const text = await response.text()
    if (response.status === 404 && /not registered/i.test(text)) return "not_registered"
    return `http_${response.status}`
  } catch {
    return "unreachable"
  }
}

function n8nError(status: number, body: unknown, text: string) {
  const message = typeof body === "string" ? body : text
  if (status === 404) return "The Acquisitions webhook is not registered. Import and activate the V2 workflow before running a live test."
  if (status === 403 && /authorization data is wrong/i.test(message)) return "n8n rejected the analysis credential. Header Auth must use the name X-REVA-ANALYSIS-KEY and the same value as N8N_ANALYSIS_KEY."
  if (status === 403) return "n8n returned HTTP 403."
  if (status === 503 && typeof body === "object" && body && "error" in body && body.error === "event_relay_not_configured") {
    return "The workflow relay is still set to an unreachable placeholder. n8n cannot call localhost."
  }
  return `n8n returned HTTP ${status}.`
}

async function handle(req: IncomingMessage, res: ServerResponse, env: EnvMap) {
  const url = req.url?.split("?")[0] ?? ""
  if (url === "/api/integrations/five9/events" && req.method === "POST") {
    if (!relayAuthorized(req, env)) {
      json(res, 401, { ok: false, durable: false, error: "Relay authentication failed." })
      return true
    }
    try {
      const validated = validateFive9Envelope(JSON.parse(await readBody(req)))
      if (!validated.ok) {
        json(res, 422, { ok: false, durable: false, error: validated.error })
        return true
      }
      const saved = persistFive9Event({
        source: validated.envelope.source,
        kind: validated.envelope.kind,
        call_id: callIdFromPayload(validated.envelope.payload),
        domain_id: domainIdFromPayload(validated.envelope.payload),
        payload: validated.envelope.payload,
      })
      json(res, 200, saved)
    } catch {
      json(res, 503, { ok: false, durable: false, error: "The event was not stored." })
    }
    return true
  }

  if (!url.startsWith("/api/acquisitions/")) return false
  const user = await requireUser(req, env)
  if (!user) {
    json(res, 401, { ok: false, error: "Sign in is required." })
    return true
  }
  const userId = user.id
  const product = requireProduct(userId, "command_center", user.recoverySession)
  if (!product.ok) {
    json(res, product.status, { ok: false, error: product.error })
    return true
  }

  if (url === "/api/acquisitions/status" && req.method === "GET") {
    json(res, 200, {
      ok: true,
      analysisConfigured: Boolean(env.N8N_ANALYSIS_KEY),
      relayConfigured: Boolean(env.N8N_FIVE9_RELAY_KEY),
      transcriptWebhook: await webhookStatus(TRANSCRIPT_URL),
      eventWebhook: await webhookStatus(EVENT_URL),
      five9Connected: false,
      relayReachableFromN8n: false,
      relayReason: "The local app is on localhost. n8n cannot reach it. No public endpoint was created.",
      modelInExport: "openai/gpt-4.1-mini",
      credentialInExport: false,
    })
    return true
  }

  if (url === "/api/acquisitions/events" && req.method === "GET") {
    json(res, 200, { ok: true, events: listFive9Events(), five9Connected: false })
    return true
  }

  let body: Record<string, unknown> = {}
  if (req.method === "POST") {
    try {
      body = JSON.parse(await readBody(req)) as Record<string, unknown>
    } catch (error) {
      json(res, error instanceof Error && error.message === "body_too_large" ? 413 : 400, { ok: false, error: "The request body is not valid JSON." })
      return true
    }
  }

  if (url === "/api/acquisitions/analyze" && req.method === "POST") {
    if (!env.N8N_ANALYSIS_KEY) {
      json(res, 503, { ok: false, status: "not_configured", error: "The analysis secret is not configured." })
      return true
    }
    if (activeRuns.has(userId)) {
      json(res, 409, { ok: false, status: "running", error: "An analysis is already running." })
      return true
    }
    const transcript = body.useSample === true ? SAMPLE_TRANSCRIPT : typeof body.transcript === "string" ? body.transcript : ""
    const problem = validateTranscriptRequest({
      transcript,
      authorized: body.processing_authorized === true,
      complete: body.transcript_complete === true,
    })
    if (problem) {
      json(res, problem === "processing_not_authorized" ? 403 : 422, { ok: false, status: "failed", error: problem })
      return true
    }
    if (typeof body.webhookUrl === "string" || typeof body.url === "string") {
      json(res, 422, { ok: false, status: "failed", error: "The browser cannot choose the webhook URL." })
      return true
    }
    const callId = `demo-call-${randomUUID()}`
    const analysisId = `analysis-${randomUUID()}`
    const payload = {
      domain_id: "demo-domain",
      call_id: callId,
      analysis_id: analysisId,
      source: "manual_test",
      processing_authorized: true,
      transcript_complete: true,
      transcript,
    }
    activeRuns.add(userId)
    const started = Date.now()
    try {
      const response = await fetch(TRANSCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-REVA-ANALYSIS-KEY": env.N8N_ANALYSIS_KEY },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(RUN_TIMEOUT_MS),
      })
      const text = await response.text()
      let parsed: unknown = null
      try { parsed = text ? JSON.parse(text) : null } catch { parsed = null }
      const durationMs = Date.now() - started
      if (!response.ok) {
        json(res, 200, { ok: false, status: response.status === 404 ? "not_configured" : "failed", httpStatus: response.status, durationMs, callId, analysisId, error: n8nError(response.status, parsed, text), actual: parsed ?? text })
        return true
      }
      const validated = validateAnalysisReport(parsed, { analysisId, callId, source: "manual_test", transcript })
      if (!validated.ok) {
        json(res, 200, { ok: false, status: "failed", httpStatus: response.status, durationMs, callId, analysisId, error: validated.error, actual: parsed })
        return true
      }
      const sample = body.useSample === true ? classifySample(validated.report) : null
      const optOut = /do not call|don't call|stop calling|do not contact/i.test(transcript) ? classifyOptOut(validated.report, transcript) : null
      const unverified = (validated.report.quality.flags ?? []).some((flag) => flag.startsWith("unverified_"))
      const status = sample?.status ?? optOut?.status ?? (unverified ? "partial" : validated.report.analysis_status === "review_required" ? "passed" : "failed")
      json(res, 200, { ok: status === "passed", status, httpStatus: response.status, durationMs, callId, analysisId, report: validated.report, validation: sample?.reason ?? optOut?.reason ?? "The returned report matched the request IDs and review requirements. Evidence matching is not factual proof.", actual: parsed })
    } catch (error) {
      const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
      json(res, 200, { ok: false, status: timedOut ? "timed_out" : "failed", durationMs: Date.now() - started, callId, analysisId, error: timedOut ? "The analysis timed out." : "The workflow could not be reached." })
    } finally {
      activeRuns.delete(userId)
    }
    return true
  }

  if (url === "/api/acquisitions/synthetic-event" && req.method === "POST") {
    if (!env.N8N_ANALYSIS_KEY) {
      json(res, 503, { ok: false, status: "not_configured", error: "The analysis secret is not configured." })
      return true
    }
    const eventType = typeof body.event_type === "string" ? body.event_type : "demo_call_started"
    if (!SYNTHETIC_EVENTS.includes(eventType as (typeof SYNTHETIC_EVENTS)[number])) {
      json(res, 422, { ok: false, error: "That synthetic event type is not permitted." })
      return true
    }
    const payload = {
      test_event_id: `event-${randomUUID()}`,
      domain_id: "demo-domain",
      call_id: validId(String(body.call_id ?? "")) ? String(body.call_id) : `demo-call-${randomUUID()}`,
      event_type: eventType,
    }
    const started = Date.now()
    try {
      const response = await fetch(EVENT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-REVA-ANALYSIS-KEY": env.N8N_ANALYSIS_KEY },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20_000),
      })
      const text = await response.text()
      let parsed: unknown = null
      try { parsed = text ? JSON.parse(text) : null } catch { parsed = text }
      const relayBlocked = Boolean(parsed && typeof parsed === "object" && "error" in parsed && parsed.error === "event_relay_not_configured")
      json(res, 200, {
        ok: false,
        status: response.status === 404 || relayBlocked ? "blocked" : "failed",
        httpStatus: response.status,
        durationMs: Date.now() - started,
        payload,
        error: !response.ok
          ? n8nError(response.status, parsed, text)
          : relayBlocked
            ? "The workflow relay is still a placeholder. n8n cannot reach localhost. Five9 is not connected."
            : "The event was not durably acknowledged by a reachable backend. Five9 is not connected.",
        actual: parsed,
        five9Connected: false,
      })
    } catch {
      json(res, 200, { ok: false, status: "blocked", durationMs: Date.now() - started, payload, error: "The synthetic event workflow could not be reached. Five9 is not connected.", five9Connected: false })
    }
    return true
  }

  if (url === "/api/acquisitions/local-event-store" && req.method === "POST") {
    const payload = {
      test_event_id: `event-${randomUUID()}`,
      domain_id: "demo-domain",
      call_id: `demo-call-${randomUUID()}`,
      event_type: "demo_call_started",
    }
    try {
      const first = persistFive9Event({ source: "synthetic_test", kind: "synthetic_event", call_id: payload.call_id, domain_id: payload.domain_id, payload })
      const second = persistFive9Event({ source: "synthetic_test", kind: "synthetic_event", call_id: payload.call_id, domain_id: payload.domain_id, payload })
      json(res, 200, {
        ok: first.duplicate === false && second.duplicate === true && first.event_id === second.event_id,
        status: first.duplicate === false && second.duplicate === true ? "passed" : "failed",
        first,
        second,
        five9Connected: false,
        note: "This checks the local event store only. It does not mean Five9 is connected, and n8n cannot reach localhost.",
      })
    } catch {
      json(res, 200, { ok: false, status: "failed", error: "The local event store could not persist the event.", five9Connected: false })
    }
    return true
  }

  json(res, 404, { ok: false, error: "Unknown acquisitions endpoint." })
  return true
}

export function acquisitionsPlugin(env: EnvMap): Plugin {
  const attach = (middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void }) => {
    middlewares.use((req, res, next) => {
      void handle(req, res, env).then((handled) => {
        if (!handled) next()
      }).catch(() => json(res, 500, { ok: false, error: "The acquisitions backend failed." }))
    })
  }
  return {
    name: "acquisitions-backend",
    configureServer(server) { attach(server.middlewares) },
    configurePreviewServer(server) { attach(server.middlewares) },
  }
}
