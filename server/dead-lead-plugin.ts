import { randomUUID } from "node:crypto"
import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"
import {
  MAX_LEADS,
  REQUIRED_FIELDS,
  blockedColumns,
  classifyRun,
  defaultMapping,
  duplicateLeadIds,
  normalizeLeads,
  parseCsv,
  parseJsonLeads,
  validateReport,
  type ColumnMapping,
  type RawRow,
} from "../src/command/dead-lead-core.ts"
import { accessTokenRecoverySession } from "./auth.ts"
import { requireProduct } from "./product-access.ts"
import { readXlsx } from "./xlsx-read.ts"

const APPROVED_WEBHOOKS = {
  production: "https://n8n-sen.revaglobal.ai/webhook/dead-lead-reactivation/test",
  test: "https://n8n-sen.revaglobal.ai/webhook-test/dead-lead-reactivation/test",
} as const

const MAX_BODY_BYTES = 2_000_000
const RUN_TIMEOUT_MS = 120_000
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

function webhookUrl(env: EnvMap) {
  const mode = env.N8N_DEAD_LEAD_WEBHOOK_MODE === "test" ? "test" : "production"
  return { mode, url: APPROVED_WEBHOOKS[mode] }
}

function configured(env: EnvMap) {
  return Boolean(env.N8N_REACTIVATION_KEY && env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY)
}

function parseWorkbook(buffer: Buffer) {
  return readXlsx(buffer)
}

function parseUpload(filename: string, contentBase64: string) {
  const lower = filename.toLowerCase()
  const buffer = Buffer.from(contentBase64, "base64")
  if (lower.endsWith(".csv")) return parseCsv(buffer.toString("utf8"))
  if (lower.endsWith(".json")) return parseJsonLeads(buffer.toString("utf8"))
  if (lower.endsWith(".xlsx")) return parseWorkbook(buffer)
  throw new Error("Upload a CSV, XLSX, or JSON file.")
}

function mappingFrom(value: unknown, headers: string[]): ColumnMapping {
  const fallback = defaultMapping(headers)
  if (!value || typeof value !== "object") return fallback
  const mapping = { ...fallback }
  for (const field of REQUIRED_FIELDS) {
    const column = (value as Record<string, unknown>)[field]
    if (typeof column === "string") mapping[field] = column
  }
  return mapping
}

async function handle(req: IncomingMessage, res: ServerResponse, env: EnvMap) {
  const url = req.url ?? ""
  if (!url.startsWith("/api/dead-lead/")) return false
  if (req.method === "OPTIONS") {
    res.statusCode = 204
    res.end()
    return true
  }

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

  if (url === "/api/dead-lead/status" && req.method === "GET") {
    const target = webhookUrl(env)
    let webhook = "not_checked"
    try {
      const probe = await fetch(target.url, { method: "GET" })
      webhook = probe.status === 404 ? "not_registered" : `http_${probe.status}`
    } catch {
      webhook = "unreachable"
    }
    json(res, 200, {
      ok: true,
      configured: configured(env),
      webhookMode: target.mode,
      webhookPath: "/webhook/dead-lead-reactivation/test",
      webhookStatus: webhook,
      secretConfigured: Boolean(env.N8N_REACTIVATION_KEY),
    })
    return true
  }

  let body: Record<string, unknown> = {}
  if (req.method === "POST") {
    try {
      body = JSON.parse(await readBody(req)) as Record<string, unknown>
    } catch (error) {
      json(res, error instanceof Error && error.message === "body_too_large" ? 413 : 400, {
        ok: false,
        error: error instanceof Error && error.message === "body_too_large" ? "The upload is too large." : "The request body is not valid JSON.",
      })
      return true
    }
  }

  if (url === "/api/dead-lead/preview" && req.method === "POST") {
    try {
      const filename = typeof body.filename === "string" ? body.filename : ""
      const contentBase64 = typeof body.contentBase64 === "string" ? body.contentBase64 : ""
      if (!filename || !contentBase64) {
        json(res, 400, { ok: false, error: "Choose a file before previewing it." })
        return true
      }
      const parsed = parseUpload(filename, contentBase64)
      json(res, 200, {
        ok: true,
        filename,
        headers: parsed.headers,
        rowCount: parsed.rows.length,
        overLimit: parsed.rows.length > MAX_LEADS,
        blockedColumns: blockedColumns(parsed.headers),
        mapping: defaultMapping(parsed.headers),
        preview: parsed.rows.slice(0, 25),
        rows: parsed.rows,
      })
    } catch (error) {
      json(res, 422, { ok: false, error: error instanceof Error ? error.message : "The file could not be read." })
    }
    return true
  }

  if (url === "/api/dead-lead/run" && req.method === "POST") {
    if (!configured(env)) {
      json(res, 503, { ok: false, status: "not_configured", error: "The server webhook secret is not configured." })
      return true
    }
    if (activeRuns.has(userId)) {
      json(res, 409, { ok: false, status: "running", error: "A lead analysis is already running." })
      return true
    }

    const mode = body.mode === "custom" ? "custom" : body.mode === "demo" ? "demo" : null
    if (!mode) {
      json(res, 422, { ok: false, error: "Choose sample data or an uploaded lead list." })
      return true
    }

    const requestId = `dlr-${randomUUID()}`
    let payload: Record<string, unknown>
    let scenario: "demo" | "sample" | "custom" = mode === "demo" ? "demo" : "custom"
    if (mode === "demo") {
      payload = { mode: "demo", request_id: requestId }
    } else {
      if (body.processing_authorized !== true) {
        json(res, 403, { ok: false, error: "Confirm authorized processing before submitting a custom list." })
        return true
      }
      const rows = Array.isArray(body.rows) ? (body.rows as RawRow[]) : []
      if (rows.length === 0) {
        json(res, 422, { ok: false, error: "The lead list is empty." })
        return true
      }
      if (rows.length > MAX_LEADS) {
        json(res, 413, { ok: false, error: "A submission can include at most 500 records." })
        return true
      }
      const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))]
      const mapping = mappingFrom(body.mapping, headers)
      const leads = normalizeLeads(rows, mapping)
      const asOfDate = typeof body.as_of_date === "string" ? body.as_of_date : ""
      payload = {
        mode: "custom",
        request_id: requestId,
        as_of_date: asOfDate,
        processing_authorized: true,
        leads,
      }
      if (body.scenario === "sample") scenario = "sample"
      body.duplicates = duplicateLeadIds(leads)
    }

    activeRuns.add(userId)
    const started = Date.now()
    const target = webhookUrl(env)
    try {
      const response = await fetch(target.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-REVA-REACTIVATION-KEY": env.N8N_REACTIVATION_KEY,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(RUN_TIMEOUT_MS),
      })
      const text = await response.text()
      let parsed: unknown = null
      try {
        parsed = text ? JSON.parse(text) : null
      } catch {
        parsed = null
      }
      const durationMs = Date.now() - started
      if (!response.ok) {
        const n8nMessage = typeof parsed === "string"
          ? parsed
          : parsed && typeof parsed === "object" && "error" in parsed && typeof parsed.error === "string"
            ? parsed.error
            : parsed && typeof parsed === "object" && "message" in parsed && typeof parsed.message === "string"
              ? parsed.message
              : text
        const authRejected = response.status === 403 && /authorization data is wrong/i.test(n8nMessage)
        const processingRejected = response.status === 403 && n8nMessage === "processing_not_authorized"
        json(res, 200, {
          ok: false,
          requestId,
          httpStatus: response.status,
          durationMs,
          status: response.status === 404 ? "not_configured" : "failed",
          error: response.status === 404
            ? "The n8n webhook is not registered. Activate the production workflow, or listen on the editor test URL."
            : authRejected
              ? "n8n rejected the webhook credential. Authorization data is wrong. The Header Auth value in n8n must match the server-side secret."
              : processingRejected
                ? "n8n rejected the custom list because processing_authorized was missing or false."
                : `n8n returned HTTP ${response.status}.`,
          actual: parsed ?? text,
        })
        return true
      }
      const validated = validateReport(parsed, requestId)
      if (!validated.ok) {
        json(res, 200, {
          ok: false,
          requestId,
          httpStatus: response.status,
          durationMs,
          status: "failed",
          error: validated.error,
          actual: parsed,
        })
        return true
      }
      const status = classifyRun(validated.report, scenario)
      json(res, 200, {
        ok: status === "passed",
        requestId,
        httpStatus: response.status,
        durationMs,
        status,
        report: validated.report,
        duplicates: Array.isArray(body.duplicates) ? body.duplicates : [],
      })
    } catch (error) {
      const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
      json(res, 200, {
        ok: false,
        requestId,
        durationMs: Date.now() - started,
        status: timedOut ? "timed_out" : "failed",
        error: timedOut ? "The workflow timed out." : "The workflow could not be reached.",
      })
    } finally {
      activeRuns.delete(userId)
    }
    return true
  }

  json(res, 404, { ok: false, error: "Unknown dead-lead endpoint." })
  return true
}

export function deadLeadPlugin(env: EnvMap): Plugin {
  return {
    name: "dead-lead-backend",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void handle(req, res, env).then((handled) => {
          if (!handled) next()
        }).catch(() => {
          json(res, 500, { ok: false, error: "The lead analysis backend failed." })
        })
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        void handle(req, res, env).then((handled) => {
          if (!handled) next()
        }).catch(() => {
          json(res, 500, { ok: false, error: "The lead analysis backend failed." })
        })
      })
    },
  }
}
