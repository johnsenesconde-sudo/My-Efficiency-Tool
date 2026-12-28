import fs from "node:fs"
import path from "node:path"
import type { EnrichmentMode, EnrichmentReport, EnrichmentRow, ReviewDecision } from "../src/reva-os/lead-enrichment-core.ts"

export type LeadEnrichmentRun = {
  id: string
  requestId: string
  clientId: string
  actorUserId: string
  actorRole: string | null
  mode: EnrichmentMode
  connection: "mock" | "connected_test"
  status: "queued" | "running" | "completed" | "failed"
  reportStatus: EnrichmentReport["status"] | null
  fingerprint: string
  createdAt: string
  updatedAt: string
  error: string | null
  report: EnrichmentReport | null
  csvFile: string | null
}

type Store = { runs: LeadEnrichmentRun[] }

function rootDir() {
  return path.resolve(process.cwd(), process.env.LEAD_ENRICHMENT_DATA_DIR || ".data/lead-enrichment")
}

function indexFile() {
  return path.join(rootDir(), "index.json")
}

function ensureDir() {
  fs.mkdirSync(rootDir(), { recursive: true })
}

export function loadLeadEnrichmentStore(): Store {
  try {
    const parsed = JSON.parse(fs.readFileSync(indexFile(), "utf8")) as Store
    return { runs: Array.isArray(parsed.runs) ? parsed.runs : [] }
  } catch {
    return { runs: [] }
  }
}

function saveStore(store: Store) {
  ensureDir()
  const temp = `${indexFile()}.tmp`
  fs.writeFileSync(temp, JSON.stringify(store, null, 2))
  fs.renameSync(temp, indexFile())
}

export function listRuns(clientId: string) {
  return loadLeadEnrichmentStore().runs.filter((run) => run.clientId === clientId).map(publicRun)
}

export function getRun(runId: string) {
  return loadLeadEnrichmentStore().runs.find((run) => run.id === runId) ?? null
}

export function findActiveFingerprint(fingerprint: string) {
  return loadLeadEnrichmentStore().runs.find((run) => run.fingerprint === fingerprint && (run.status === "queued" || run.status === "running" || run.status === "completed")) ?? null
}

export function saveRun(run: LeadEnrichmentRun) {
  const store = loadLeadEnrichmentStore()
  const index = store.runs.findIndex((row) => row.id === run.id)
  if (index >= 0) store.runs[index] = run
  else store.runs.unshift(run)
  saveStore(store)
  return run
}

export function writeCsv(clientId: string, runId: string, csv: string) {
  const dir = path.join(rootDir(), clientId)
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${runId}.csv`)
  fs.writeFileSync(file, csv, "utf8")
  return file
}

export function readCsv(run: LeadEnrichmentRun) {
  if (!run.csvFile || !fs.existsSync(run.csvFile)) return null
  const resolved = path.resolve(run.csvFile)
  if (!resolved.startsWith(path.resolve(rootDir()))) return null
  return fs.readFileSync(resolved, "utf8")
}

export function publicRun(run: LeadEnrichmentRun) {
  return {
    id: run.id,
    requestId: run.requestId,
    clientId: run.clientId,
    actorRole: run.actorRole,
    mode: run.mode,
    connection: run.connection,
    status: run.status,
    reportStatus: run.reportStatus,
    createdAt: run.createdAt,
    updatedAt: run.updatedAt,
    error: run.error,
    counts: run.report?.counts ?? null,
    results: run.report?.results ?? [],
    human_review_required: true,
    no_outreach_performed: true,
  }
}

export function applyReview(run: LeadEnrichmentRun, rowId: string, decision: ReviewDecision, comment: string, actorRole: string | null) {
  if (!run.report) return run
  run.report.results = run.report.results.map((row: EnrichmentRow) => row.row_id === rowId
    ? { ...row, review: { decision, comment, actorRole, at: new Date().toISOString() } }
    : row)
  run.updatedAt = new Date().toISOString()
  return saveRun(run)
}
