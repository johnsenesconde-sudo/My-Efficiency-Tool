import { randomUUID } from "node:crypto"
import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"
import { resolveAccess } from "../src/accounts/authorize.ts"
import { recoverySessionDeniedMessage } from "../src/accounts/recovery.ts"
import {
  ENRICH_ROW_LIMIT,
  MAX_FILE_BYTES,
  NORMALIZE_ROW_LIMIT,
  WEBHOOK_PATH,
  WEBHOOK_TEST_PATH,
  appendApprovedLeads,
  buildMockReport,
  decodeCsv,
  defaultLeadMapping,
  fingerprint,
  normalizeSheets,
  parseCsv,
  validateEnrichmentReport,
  type EnrichmentMode,
  type ReviewDecision,
  type SheetInput,
} from "../src/reva-os/lead-enrichment-core.ts"
import { canConfigureLeadEnrichment, canReviewLeadEnrichment, canUseLeadEnrichment, canViewAutomationSecrets } from "../src/reva-os/lead-enrichment-access.ts"
import { requireAuthUser } from "./auth.ts"
import { loadAccountDirectory } from "./account-store.ts"
import {
  applyReview,
  findActiveFingerprint,
  getRun,
  listRuns,
  publicRun,
  readCsv,
  saveRun,
  writeCsv,
  type LeadEnrichmentRun,
} from "./lead-enrichment-store.ts"
import { migrateOsState } from "../src/reva-os/migrate.ts"
import { loadOsState, OsStoreLoadError, saveOsState } from "./reva-os-store.ts"
import { readXlsxSheets } from "./xlsx-read.ts"

type EnvMap = Record<string, string>
const MAX_BODY_BYTES = 3_000_000
const RUN_TIMEOUT_MS = 120_000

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

function webhookTarget(env: EnvMap) {
  const base = (env.N8N_BASE_URL || "https://n8n-sen.revaglobal.ai").replace(/\/$/, "")
  const mode = env.N8N_LEAD_ENRICHMENT_WEBHOOK_MODE === "test" ? "test" : "production"
  return { mode, url: `${base}${mode === "test" ? WEBHOOK_TEST_PATH : WEBHOOK_PATH}` }
}

function notifyWorkspace(clientId: string, title: string, body: string, relatedId: string) {
  const state = loadOsState()
  const now = new Date().toISOString()
  const recipients = state.people.filter((person) => person.clientId === clientId && (person.role === "csm" || person.role === "client" || person.role === "va"))
  for (const person of recipients) {
    state.notifications.unshift({
      id: `N-${randomUUID().slice(0, 8)}`,
      clientId,
      userId: person.id,
      role: person.role,
      title,
      body,
      priority: "Medium",
      actionRequired: true,
      read: false,
      resolved: false,
      href: "leads",
      dedupeKey: `lead-enrichment:${relatedId}:${person.id}`,
      createdAt: now,
      relatedType: "workspace",
      relatedId,
      nextAction: "Review the proposed lead-list results. No outreach was sent.",
    })
  }
  saveOsState(state)
}

function parseUpload(filename: string, contentBase64: string, selectedSheets: string[]) {
  const buffer = Buffer.from(contentBase64, "base64")
  if (buffer.length > MAX_FILE_BYTES) throw new Error("The file exceeds 2 MB.")
  const lower = filename.toLowerCase()
  if (lower.endsWith(".csv")) {
    const parsed = parseCsv(buffer.toString("utf8"))
    return {
      headers: parsed.headers,
      sheets: [{ name: "CSV", rows: parsed.records.map((row) => row.fields), rowNumbers: parsed.records.map((row) => row.row_number) }],
    }
  }
  if (lower.endsWith(".xlsx")) {
    const sheets = readXlsxSheets(buffer)
    const chosen = selectedSheets.length ? sheets.filter((sheet) => selectedSheets.includes(sheet.name)) : sheets
    if (!chosen.length) throw new Error("Select at least one worksheet.")
    return { headers: [...new Set(chosen.flatMap((sheet) => sheet.headers))], sheets: chosen.map((sheet) => ({ name: sheet.name, rows: sheet.rows, rowNumbers: sheet.rowNumbers })) }
  }
  throw new Error("Upload a CSV or XLSX file.")
}

async function executeRun(run: LeadEnrichmentRun, sheets: SheetInput[], mapping: Record<string, string>, env: EnvMap, researchAuthorized: boolean) {
  run.status = "running"
  run.updatedAt = new Date().toISOString()
  saveRun(run)
  try {
    const rows = normalizeSheets(sheets, run.mode, mapping)
    let report = buildMockReport(run.requestId, run.mode, rows)
    if (run.connection === "connected_test") {
      if (!env.N8N_LEAD_ENRICHMENT_KEY) throw new Error("The server webhook secret is not configured.")
      const target = webhookTarget(env)
      const response = await fetch(target.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-REVA-KEY": env.N8N_LEAD_ENRICHMENT_KEY },
        body: JSON.stringify({
          request_id: run.requestId,
          processing_authorized: true,
          public_business_research_authorized: run.mode === "enrich" ? researchAuthorized : false,
          mode: run.mode,
          sheets: sheets.map((sheet) => ({ name: sheet.name, rows: sheet.rows })),
        }),
        signal: AbortSignal.timeout(RUN_TIMEOUT_MS),
      })
      const payload = await response.json().catch(() => null)
      const validated = validateEnrichmentReport(payload, run.requestId)
      if (!response.ok || !validated.ok) {
        throw new Error(!validated.ok ? validated.error : `The workflow returned HTTP ${response.status}.`)
      }
      report = validated.report
    } else {
      const validated = validateEnrichmentReport(report, run.requestId)
      if (!validated.ok) throw new Error(validated.error)
      report = validated.report
    }
    const csv = decodeCsv(report)
    run.csvFile = writeCsv(run.clientId, run.id, csv)
    run.report = { ...report, results: report.results.map((row) => ({ ...row, review: row.review ?? { decision: "pending", comment: "", actorRole: null, at: null }, handoff: row.handoff ?? { leadManagement: false, deadLead: false, motivatedSeller: false, outreachAllowed: false } })) }
    run.reportStatus = report.status
    run.status = report.status === "partial_or_failed" ? "failed" : "completed"
    run.error = report.status === "partial_or_failed" ? "The run finished with partial or failed research results." : null
    run.updatedAt = new Date().toISOString()
    saveRun(run)
    notifyWorkspace(run.clientId, "Lead enrichment ready for review", "Proposed lead-list results are ready. Original values were preserved and no outreach was sent.", run.id)
  } catch (error) {
    run.status = "failed"
    run.error = error instanceof Error ? error.message : "The enrichment run failed."
    run.updatedAt = new Date().toISOString()
    saveRun(run)
  }
}

async function handle(req: IncomingMessage, res: ServerResponse, env: EnvMap) {
  const url = req.url ?? ""
  if (!url.startsWith("/api/lead-enrichment/")) return false
  const user = await requireAuthUser(req, env)
  if (!user) {
    json(res, 401, { ok: false, error: "Sign in is required." })
    return true
  }
  if (user.recoverySession) {
    json(res, 403, { ok: false, error: recoverySessionDeniedMessage() })
    return true
  }
  const access = resolveAccess(user.id, loadAccountDirectory())
  const path = url.split("?")[0] ?? url
  const query = new URL(url, "http://127.0.0.1").searchParams

  if (path === "/api/lead-enrichment/status" && req.method === "GET") {
    const clientId = query.get("clientId") || ""
    const denied = canUseLeadEnrichment(access, clientId)
    if (denied) {
      json(res, 403, { ok: false, error: denied })
      return true
    }
    const target = webhookTarget(env)
    json(res, 200, {
      ok: true,
      configured: Boolean(env.N8N_LEAD_ENRICHMENT_KEY),
      webhookMode: target.mode,
      webhookPath: WEBHOOK_PATH,
      secretConfigured: canViewAutomationSecrets(access) ? Boolean(env.N8N_LEAD_ENRICHMENT_KEY) : undefined,
      canConfigure: canConfigureLeadEnrichment(access),
      limits: { normalize: NORMALIZE_ROW_LIMIT, enrich: ENRICH_ROW_LIMIT, fileBytes: MAX_FILE_BYTES },
    })
    return true
  }

  let body: Record<string, unknown> = {}
  if (req.method === "POST") {
    try {
      body = JSON.parse(await readBody(req) || "{}") as Record<string, unknown>
    } catch (error) {
      json(res, error instanceof Error && error.message === "body_too_large" ? 413 : 400, { ok: false, error: "The request body is not valid JSON." })
      return true
    }
  }

  const clientId = String(body.clientId ?? query.get("clientId") ?? "")
  const denied = canUseLeadEnrichment(access, clientId)
  if (denied) {
    json(res, 403, { ok: false, error: denied })
    return true
  }

  if (path === "/api/lead-enrichment/preview" && req.method === "POST") {
    try {
      const filename = String(body.filename ?? "")
      const contentBase64 = String(body.contentBase64 ?? "")
      const selectedSheets = Array.isArray(body.sheetNames) ? body.sheetNames.map(String) : []
      if (!filename || !contentBase64) {
        json(res, 400, { ok: false, error: "Choose a file before previewing it." })
        return true
      }
      const parsed = parseUpload(filename, contentBase64, selectedSheets)
      const mapping = defaultLeadMapping(parsed.headers)
      json(res, 200, {
        ok: true,
        filename,
        headers: parsed.headers,
        sheets: parsed.sheets.map((sheet) => ({ name: sheet.name, rowCount: sheet.rows.length })),
        mapping,
        preview: parsed.sheets.flatMap((sheet) => sheet.rows.slice(0, 10).map((fields, index) => ({ sheet: sheet.name, row_number: sheet.rowNumbers?.[index] ?? index + 2, fields }))).slice(0, 25),
        rowCount: parsed.sheets.reduce((total, sheet) => total + sheet.rows.length, 0),
      })
    } catch (error) {
      json(res, 422, { ok: false, error: error instanceof Error ? error.message : "The file could not be read." })
    }
    return true
  }

  if (path === "/api/lead-enrichment/run" && req.method === "POST") {
    const mode: EnrichmentMode | null = body.mode === "enrich" ? "enrich" : body.mode === "normalize_only" ? "normalize_only" : null
    if (!mode) {
      json(res, 422, { ok: false, error: "Choose Normalize Only or Business Contact Enrichment." })
      return true
    }
    if (body.processing_authorized !== true) {
      json(res, 403, { ok: false, error: "Confirm authorized processing before submitting a lead list." })
      return true
    }
    if (mode === "enrich" && body.public_business_research_authorized !== true) {
      json(res, 403, { ok: false, error: "Business research requires a separate authorization." })
      return true
    }
    const connection = body.connection === "connected_test" ? "connected_test" : "mock"
    if (connection === "connected_test" && !canConfigureLeadEnrichment(access) && access.platformRole !== "csm") {
      json(res, 403, { ok: false, error: "Connected Test is limited to Super Admin and assigned CSMs." })
      return true
    }
    try {
      const filename = String(body.filename ?? "")
      const contentBase64 = String(body.contentBase64 ?? "")
      const selectedSheets = Array.isArray(body.sheetNames) ? body.sheetNames.map(String) : []
      const parsed = parseUpload(filename, contentBase64, selectedSheets)
      const mapping = body.mapping && typeof body.mapping === "object" ? body.mapping as Record<string, string> : defaultLeadMapping(parsed.headers)
      const sheets = parsed.sheets
      const print = fingerprint(clientId, mode, sheets)
      if (body.reprocess_authorized !== true && findActiveFingerprint(print)) {
        json(res, 409, { ok: false, error: "This lead list was already submitted. Confirm reprocessing before sending another paid or duplicate request." })
        return true
      }
      const now = new Date().toISOString()
      const run: LeadEnrichmentRun = {
        id: `ler-${randomUUID()}`,
        requestId: `lle-${randomUUID()}`,
        clientId,
        actorUserId: user.id,
        actorRole: access.platformRole,
        mode,
        connection,
        status: "queued",
        reportStatus: null,
        fingerprint: print,
        createdAt: now,
        updatedAt: now,
        error: null,
        report: null,
        csvFile: null,
      }
      saveRun(run)
      void executeRun(run, sheets, mapping, env, body.public_business_research_authorized === true)
      json(res, 202, { ok: true, run: publicRun(run) })
    } catch (error) {
      json(res, 422, { ok: false, error: error instanceof Error ? error.message : "The lead list could not be processed." })
    }
    return true
  }

  if (path === "/api/lead-enrichment/runs" && req.method === "GET") {
    json(res, 200, { ok: true, runs: listRuns(clientId) })
    return true
  }

  const runMatch = path.match(/^\/api\/lead-enrichment\/runs\/([^/]+)(?:\/(download|review|handoff))?$/)
  if (runMatch) {
    const run = getRun(decodeURIComponent(runMatch[1] ?? ""))
    if (!run || run.clientId !== clientId) {
      json(res, 404, { ok: false, error: "That execution record is not in this workspace." })
      return true
    }
    if (!runMatch[2] && req.method === "GET") {
      json(res, 200, { ok: true, run: publicRun(run) })
      return true
    }
    if (runMatch[2] === "download" && req.method === "GET") {
      const csv = readCsv(run)
      if (!csv) {
        json(res, 404, { ok: false, error: "The result file is not available." })
        return true
      }
      res.statusCode = 200
      res.setHeader("Content-Type", "text/csv; charset=utf-8")
      res.setHeader("Content-Disposition", `attachment; filename="reva-real-estate-leads-${run.requestId}.csv"`)
      res.end(csv)
      return true
    }
    if (runMatch[2] === "review" && req.method === "POST") {
      if (!canReviewLeadEnrichment(access) && access.platformRole !== "va") {
        json(res, 403, { ok: false, error: "This account cannot review enrichment results." })
        return true
      }
      if (access.platformRole === "va" && body.decision !== "revision_requested") {
        json(res, 403, { ok: false, error: "A VA can submit proposed updates for review. Approval decisions require the designated reviewer." })
        return true
      }
      const decision = body.decision === "approved" || body.decision === "rejected" || body.decision === "revision_requested" ? body.decision as ReviewDecision : null
      if (!decision || typeof body.rowId !== "string") {
        json(res, 422, { ok: false, error: "Choose approve, reject, or request revision." })
        return true
      }
      if (access.platformRole === "va" && decision === "approved") {
        json(res, 403, { ok: false, error: "A VA can submit proposed updates. Approval requires the designated reviewer." })
        return true
      }
      if (decision !== "approved" && !String(body.comment ?? "").trim()) {
        json(res, 422, { ok: false, error: "A review comment is required." })
        return true
      }
      const updated = applyReview(run, body.rowId, decision, String(body.comment ?? "").trim(), access.platformRole)
      notifyWorkspace(clientId, "Lead enrichment review updated", "A reviewer recorded a decision on a proposed lead-list row. Original feedback remains in the execution record.", run.id)
      json(res, 200, { ok: true, run: publicRun(updated) })
      return true
    }
    if (runMatch[2] === "handoff" && req.method === "POST") {
      if (!canReviewLeadEnrichment(access)) {
        json(res, 403, { ok: false, error: "Only a designated reviewer can prepare a downstream handoff." })
        return true
      }
      if (!run.report) {
        json(res, 422, { ok: false, error: "The run has no results to hand off." })
        return true
      }
      const state = loadOsState()
      const imported = appendApprovedLeads(state.leads, clientId, run.id, run.report.results)
      if (imported.added.length) {
        state.leads = imported.leads
        saveOsState(migrateOsState(state))
      }
      const addedIds = new Set(imported.added.map((lead) => lead.id))
      run.report.results = run.report.results.map((row) => {
        const leadId = row.lead.lead_id.trim() || `L-ENR-${run.id.slice(-8)}-${row.row_id}`
        return addedIds.has(leadId)
          ? { ...row, handoff: { leadManagement: true, deadLead: false, motivatedSeller: false, outreachAllowed: false } }
          : row
      })
      run.updatedAt = new Date().toISOString()
      saveRun(run)
      notifyWorkspace(clientId, "Approved leads added to Lead Management", `${imported.added.length} approved lead record(s) were added. Existing records were not overwritten and no outreach was sent.`, run.id)
      json(res, 200, {
        ok: true,
        prepared: imported.added.length,
        skipped: imported.skipped.length,
        skippedReasons: imported.skipped,
        motivatedSeller: "Motivated Seller Qualification is not available.",
        outreach: "No outbound communication was triggered.",
        run: publicRun(run),
      })
      return true
    }
  }

  json(res, 404, { ok: false, error: "Unknown lead enrichment route." })
  return true
}

export function leadEnrichmentPlugin(env: EnvMap): Plugin {
  return {
    name: "lead-enrichment-plugin",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void handle(req, res, env).then((handled) => {
          if (!handled) next()
        }).catch((error) => {
          json(res, 500, { ok: false, error: error instanceof OsStoreLoadError ? error.message : "The lead enrichment request failed." })
        })
      })
    },
  }
}
