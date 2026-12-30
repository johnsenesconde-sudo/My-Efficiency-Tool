import { randomUUID } from "node:crypto"
import fs from "node:fs"
import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"
import { resolveAccess } from "../src/accounts/authorize.ts"
import { recoverySessionDeniedMessage } from "../src/accounts/recovery.ts"
import { canReviewLeadGeneration, canRunLeadGeneration, canTestLeadGeneration, canUseLeadGeneration } from "../src/reva-os/lead-generation-v4-access.ts"
import {
  canHandoff,
  defaultSearch,
  emptyProgress,
  leadsToCsv,
  rateLimited,
  runMockDiscovery,
  runMockSearch,
  safeDownloadName,
  usesOnlySyntheticSource,
  validateMode,
  validateRequestId,
  validateSearch,
} from "../src/reva-os/lead-generation-v4-core.ts"
import { dependentLocations, resolveZip } from "../src/reva-os/lead-generation-v4-geo.ts"
import { defaultSourceRegistry } from "../src/reva-os/lead-generation-v4-registry.ts"
import type { GenerationJob, SearchConfig, V4Mode } from "../src/reva-os/lead-generation-v4-types.ts"
import { requireAuthUser } from "./auth.ts"
import { loadAccountDirectory } from "./account-store.ts"
import { GenerationStoreLoadError, isSafeStoreId, loadGenerationStore, publicJob, readJobCsv, saveGenerationStore, writeJobCsv } from "./lead-generation-store.ts"
import { defaultOsStorePath } from "./reva-os-store.ts"

type EnvMap = Record<string, string>
const MAX_BODY_BYTES = 200_000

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

function credentials(env: EnvMap) {
  return {
    firecrawl: Boolean(env.FIRECRAWL_API_KEY),
    rentcast: Boolean(env.RENTCAST_API_KEY),
    n8n: Boolean(env.N8N_LEAD_GENERATION_KEY && env.N8N_LEAD_GENERATION_URL),
  }
}

function parseSearch(body: Record<string, unknown>): SearchConfig {
  const fallback = defaultSearch()
  const filters = (body.filters && typeof body.filters === "object" ? body.filters : {}) as Record<string, unknown>
  const numberOrNull = (value: unknown) => (value == null || value === "" ? null : Number(value))
  return {
    states: Array.isArray(body.states) ? body.states.map((row) => String(row).toUpperCase()) : fallback.states,
    market: String(body.market ?? fallback.market),
    city: String(body.city ?? ""),
    county: String(body.county ?? ""),
    zips: Array.isArray(body.zips) ? body.zips.map(String) : String(body.zips ?? "").split(/[,\s]+/).filter(Boolean),
    propertyTypes: Array.isArray(body.propertyTypes) ? body.propertyTypes.map(String) as SearchConfig["propertyTypes"] : fallback.propertyTypes,
    filters: {
      bedroomsMin: numberOrNull(filters.bedroomsMin),
      bathroomsMin: numberOrNull(filters.bathroomsMin),
      sqftMin: numberOrNull(filters.sqftMin),
      sqftMax: numberOrNull(filters.sqftMax),
      yearBuiltMin: numberOrNull(filters.yearBuiltMin),
      yearBuiltMax: numberOrNull(filters.yearBuiltMax),
      lastSaleAfter: filters.lastSaleAfter ? String(filters.lastSaleAfter) : null,
      listingStatus: filters.listingStatus ? String(filters.listingStatus) : null,
      daysOnMarketMax: numberOrNull(filters.daysOnMarketMax),
      entityOwnership: filters.entityOwnership == null ? true : Boolean(filters.entityOwnership),
      minValue: numberOrNull(filters.minValue),
      maxValue: numberOrNull(filters.maxValue),
    },
    limit: Number(body.limit ?? fallback.limit),
    sourceIds: Array.isArray(body.sourceIds) ? body.sourceIds.map(String) : fallback.sourceIds,
  }
}

function workspaceHasCampaign(clientId: string, campaignId: string) {
  try {
    const parsed = JSON.parse(fs.readFileSync(defaultOsStorePath(), "utf8")) as { campaigns?: Array<{ id?: string; clientId?: string }> }
    return Array.isArray(parsed.campaigns) && parsed.campaigns.some((row) => row.id === campaignId && row.clientId === clientId)
  } catch {
    return false
  }
}

function finishJob(job: GenerationJob, env: EnvMap) {
  const started = Date.now()
  const store = loadGenerationStore(credentials(env))
  job.status = "running"
  job.updatedAt = new Date().toISOString()
  if (job.mode === "health") {
    job.progress = { ...emptyProgress(), sourcesChecked: ["local_simulation"], durationMs: Date.now() - started }
    job.status = "completed"
  } else if (job.mode === "discover_sources") {
    const discovered = runMockDiscovery(job.search, store.registry)
    job.candidates = discovered.candidates
    job.progress = { ...emptyProgress(), sourcesChecked: ["mock_discovery"], failedSources: discovered.failedSources, durationMs: Date.now() - started }
    job.status = "completed"
  } else {
    const result = runMockSearch(job.search, store.registry, job.createdAt)
    job.leads = result.leads
    job.unsupportedFilters = result.unsupportedFilters
    job.resolvedZips = result.resolvedZips
    job.progress = { ...result.progress, durationMs: Date.now() - started }
    job.isDemo = true
    job.csvFile = writeJobCsv(job.clientId, job.id, leadsToCsv(job.leads))
    job.apiUsage = [{ provider: "local_mock", units: 0, paid: false }]
    job.status = "completed"
  }
  job.updatedAt = new Date().toISOString()
  job.externalCalls = 0
  return job
}

export async function handleLeadGenerationRequest(req: IncomingMessage, res: ServerResponse, env: EnvMap) {
  const url = req.url ?? ""
  if (!url.startsWith("/api/lead-generation/")) return false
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
  const denied = canUseLeadGeneration(access, clientId)
  if (denied) {
    json(res, 403, { ok: false, error: denied })
    return true
  }
  let store
  try {
    store = loadGenerationStore(credentials(env))
  } catch (error) {
    if (error instanceof GenerationStoreLoadError) {
      json(res, 500, { ok: false, error: error.message })
      return true
    }
    throw error
  }
  store.registry = defaultSourceRegistry(credentials(env))

  if (path === "/api/lead-generation/status" && req.method === "GET") {
    json(res, 200, {
      ok: true,
      liveEnabled: false,
      paidCalls: false,
      n8nConfigured: credentials(env).n8n,
      firecrawlConfigured: credentials(env).firecrawl,
      rentcastConfigured: credentials(env).rentcast,
      canRun: canRunLeadGeneration(access),
      canReview: canReviewLeadGeneration(access),
      canTest: canTestLeadGeneration(access),
      webhookPath: "/webhook/reva-lead-generation/v4",
    })
    return true
  }
  if (path === "/api/lead-generation/registry" && req.method === "GET") {
    json(res, 200, { ok: true, sources: store.registry })
    return true
  }
  if (path === "/api/lead-generation/locations" && req.method === "GET") {
    json(res, 200, { ok: true, ...dependentLocations(query.get("state") || "") })
    return true
  }
  if (path === "/api/lead-generation/resolve-zips" && req.method === "POST") {
    const zips = Array.isArray(body.zips) ? body.zips.map(String) : []
    json(res, 200, { ok: true, resolved: zips.map(resolveZip) })
    return true
  }
  if (path === "/api/lead-generation/jobs" && req.method === "GET") {
    json(res, 200, { ok: true, jobs: store.jobs.filter((job) => job.clientId === clientId).map(publicJob) })
    return true
  }
  if (path.startsWith("/api/lead-generation/jobs/") && req.method === "GET" && !path.endsWith("/csv")) {
    const jobId = path.split("/")[4] ?? ""
    if (!isSafeStoreId(jobId) || !isSafeStoreId(clientId)) {
      json(res, 404, { ok: false, error: "That generation job is not in this workspace." })
      return true
    }
    const job = store.jobs.find((row) => row.id === jobId && row.clientId === clientId)
    if (!job) {
      json(res, 404, { ok: false, error: "That generation job is not in this workspace." })
      return true
    }
    json(res, 200, { ok: true, job: publicJob(job) })
    return true
  }
  if (path.endsWith("/csv") && req.method === "GET") {
    const jobId = path.split("/")[4] ?? ""
    if (!isSafeStoreId(jobId) || !isSafeStoreId(clientId)) {
      json(res, 404, { ok: false, error: "That CSV is not available in this workspace." })
      return true
    }
    const job = store.jobs.find((row) => row.id === jobId && row.clientId === clientId)
    if (!job?.csvFile) {
      json(res, 404, { ok: false, error: "That CSV is not available in this workspace." })
      return true
    }
    res.statusCode = 200
    res.setHeader("Content-Type", "text/csv; charset=utf-8")
    res.setHeader("Content-Disposition", `attachment; filename="${safeDownloadName(job.requestId)}"`)
    res.end(readJobCsv(job.clientId, job.id))
    return true
  }
  if (path === "/api/lead-generation/testing" && req.method === "GET") {
    if (!canTestLeadGeneration(access)) {
      json(res, 403, { ok: false, error: "Lead generation testing is limited to Super Admin." })
      return true
    }
    json(res, 200, {
      ok: true,
      simulation: true,
      liveEnabled: false,
      checks: ["local_simulation", "demo", "mock_firecrawl", "mock_rentcast", "multi_state", "multi_zip", "csv", "duplicates", "failed_api", "missing_credentials", "unauthorized_workspace", "progress", "pagination", "rate_limit"],
    })
    return true
  }

  if (req.method !== "POST") {
    json(res, 404, { ok: false, error: "That lead generation route is not available." })
    return true
  }
  if (!canRunLeadGeneration(access) && path !== "/api/lead-generation/staging/review") {
    json(res, 403, { ok: false, error: "A VA cannot start lead generation." })
    return true
  }

  if (path === "/api/lead-generation/run") {
    const mode = String(body.mode ?? "")
    if (!validateMode(mode)) {
      json(res, 400, { ok: false, error: "The generation mode is not supported." })
      return true
    }
    const campaignId = String(body.campaignId ?? "")
    if (mode !== "health" && !/^[A-Za-z0-9_-]{1,100}$/.test(campaignId)) {
      json(res, 400, { ok: false, error: "An authorized campaign is required." })
      return true
    }
    const search = parseSearch(body)
    if (mode !== "health") {
      const invalid = validateSearch(search)
      if (invalid) {
        json(res, 400, { ok: false, error: invalid })
        return true
      }
    }
    if ((mode === "generate" || mode === "demo") && !usesOnlySyntheticSource(search.sourceIds)) {
      json(res, 403, { ok: false, error: "Live and paid sources stay disabled. Use the synthetic demonstration source." })
      return true
    }
    if (mode !== "health" && !workspaceHasCampaign(clientId, campaignId)) {
      json(res, 400, { ok: false, error: "An authorized campaign is required." })
      return true
    }
    const requestId = String(body.requestId ?? `lg-${randomUUID()}`)
    if (!validateRequestId(requestId)) {
      json(res, 400, { ok: false, error: "The request ID is not valid." })
      return true
    }
    const existingId = store.requestIndex[`${clientId}:${requestId}`]
    if (existingId) {
      const existing = store.jobs.find((row) => row.id === existingId)
      json(res, 200, { ok: true, duplicate: true, job: existing ? publicJob(existing) : null })
      return true
    }
    if (store.jobs.some((job) => job.clientId === clientId && (job.status === "queued" || job.status === "running"))) {
      json(res, 409, { ok: false, error: "A generation job is already running in this workspace." })
      return true
    }
    if (rateLimited(store.jobs, clientId)) {
      json(res, 429, { ok: false, error: "This workspace reached the local generation rate limit." })
      return true
    }
    const now = new Date().toISOString()
    const job: GenerationJob = {
      id: `lgj-${randomUUID().slice(0, 8)}`,
      requestId,
      clientId,
      campaignId,
      actorUserId: user.id,
      actorRole: access.platformRole,
      mode: mode as V4Mode,
      status: "queued",
      search,
      createdAt: now,
      updatedAt: now,
      error: null,
      progress: emptyProgress(),
      unsupportedFilters: [],
      resolvedZips: [],
      leads: [],
      candidates: [],
      csvFile: null,
      apiUsage: [],
      isDemo: mode !== "generate" ? true : true,
      externalCalls: 0,
    }
    finishJob(job, env)
    store.jobs.unshift(job)
    store.requestIndex[`${clientId}:${requestId}`] = job.id
    saveGenerationStore(store)
    json(res, 200, { ok: true, duplicate: false, job: publicJob(job) })
    return true
  }

  if (path === "/api/lead-generation/cancel") {
    const job = store.jobs.find((row) => row.id === String(body.jobId ?? "") && row.clientId === clientId)
    if (!job) {
      json(res, 404, { ok: false, error: "That generation job is not in this workspace." })
      return true
    }
    if (job.status === "completed") {
      json(res, 409, { ok: false, error: "A completed job cannot be cancelled." })
      return true
    }
    job.status = "cancelled"
    job.updatedAt = new Date().toISOString()
    saveGenerationStore(store)
    json(res, 200, { ok: true, job: publicJob(job) })
    return true
  }

  if (path === "/api/lead-generation/retry") {
    const job = store.jobs.find((row) => row.id === String(body.jobId ?? "") && row.clientId === clientId)
    if (!job || job.status !== "failed") {
      json(res, 409, { ok: false, error: "Only a failed job can be retried." })
      return true
    }
    finishJob(job, env)
    saveGenerationStore(store)
    json(res, 200, { ok: true, job: publicJob(job) })
    return true
  }

  if (path === "/api/lead-generation/staging/review") {
    if (!canReviewLeadGeneration(access)) {
      json(res, 403, { ok: false, error: "This role cannot review generated properties." })
      return true
    }
    const job = store.jobs.find((row) => row.id === String(body.jobId ?? "") && row.clientId === clientId)
    const lead = job?.leads.find((row) => row.propertyId === String(body.propertyId ?? ""))
    if (!job || !lead) {
      json(res, 404, { ok: false, error: "That staging record is not in this workspace." })
      return true
    }
    const decision = String(body.decision ?? "")
    if (decision !== "approved" && decision !== "rejected") {
      json(res, 400, { ok: false, error: "Choose approve or reject." })
      return true
    }
    lead.reviewStatus = decision
    job.updatedAt = new Date().toISOString()
    saveGenerationStore(store)
    json(res, 200, { ok: true, job: publicJob(job) })
    return true
  }

  if (path === "/api/lead-generation/staging/handoff") {
    if (!canReviewLeadGeneration(access)) {
      json(res, 403, { ok: false, error: "This role cannot hand off generated properties." })
      return true
    }
    const job = store.jobs.find((row) => row.id === String(body.jobId ?? "") && row.clientId === clientId)
    const lead = job?.leads.find((row) => row.propertyId === String(body.propertyId ?? ""))
    if (!job || !lead) {
      json(res, 404, { ok: false, error: "That staging record is not in this workspace." })
      return true
    }
    json(res, 409, { ok: false, error: canHandoff(lead) })
    return true
  }

  json(res, 404, { ok: false, error: "That lead generation route is not available." })
  return true
}

export function leadGenerationPlugin(env: EnvMap): Plugin {
  return {
    name: "reva-lead-generation",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void handleLeadGenerationRequest(req, res, env).then((handled) => {
          if (!handled) next()
        }).catch(() => {
          json(res, 400, { ok: false, error: "The lead generation request could not be completed." })
        })
      })
    },
  }
}
