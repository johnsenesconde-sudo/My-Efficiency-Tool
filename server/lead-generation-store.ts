import fs from "node:fs"
import path from "node:path"
import { defaultSourceRegistry } from "../src/reva-os/lead-generation-v4-registry.ts"
import type { GenerationJob, GenerationStore } from "../src/reva-os/lead-generation-v4-types.ts"

export const GENERATION_STORE_LOAD_ERROR = "The lead generation store could not be loaded. The existing file was left unchanged."

export class GenerationStoreLoadError extends Error {
  constructor(message = GENERATION_STORE_LOAD_ERROR) {
    super(message)
    this.name = "GenerationStoreLoadError"
  }
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,100}$/

function rootDir() {
  return path.resolve(process.cwd(), process.env.LEAD_GENERATION_DATA_DIR || ".data/lead-generation")
}

function indexFile() {
  return path.join(rootDir(), "index.json")
}

function ensureDir() {
  fs.mkdirSync(rootDir(), { recursive: true })
}

function isMissingFile(error: unknown) {
  return Boolean(error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "ENOENT")
}

export function isSafeStoreId(value: string) {
  return SAFE_ID.test(value)
}

function csvPath(clientId: string, jobId: string) {
  if (!isSafeStoreId(clientId) || !isSafeStoreId(jobId)) {
    throw new Error("unsafe_store_id")
  }
  const dir = path.join(rootDir(), clientId)
  const file = path.join(dir, `${jobId}.csv`)
  const resolvedRoot = rootDir()
  if (!file.startsWith(resolvedRoot + path.sep)) {
    throw new Error("unsafe_store_id")
  }
  return { dir, file }
}

export function loadGenerationStore(credentials = { firecrawl: false, rentcast: false, n8n: false }): GenerationStore {
  let raw: string
  try {
    raw = fs.readFileSync(indexFile(), "utf8")
  } catch (error) {
    if (!isMissingFile(error)) throw new GenerationStoreLoadError()
    return { jobs: [], registry: defaultSourceRegistry(credentials), requestIndex: {} }
  }

  try {
    const parsed = JSON.parse(raw) as GenerationStore
    if (!parsed || !Array.isArray(parsed.jobs)) throw new GenerationStoreLoadError()
    return {
      jobs: parsed.jobs,
      registry: Array.isArray(parsed.registry) && parsed.registry.length ? parsed.registry : defaultSourceRegistry(credentials),
      requestIndex: parsed.requestIndex ?? {},
    }
  } catch (error) {
    if (error instanceof GenerationStoreLoadError) throw error
    throw new GenerationStoreLoadError()
  }
}

export function saveGenerationStore(store: GenerationStore) {
  ensureDir()
  const temp = `${indexFile()}.tmp`
  fs.writeFileSync(temp, JSON.stringify(store, null, 2))
  fs.renameSync(temp, indexFile())
}

export function writeJobCsv(clientId: string, jobId: string, csv: string) {
  const { dir, file } = csvPath(clientId, jobId)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(file, csv)
  return file
}

export function readJobCsv(clientId: string, jobId: string) {
  return fs.readFileSync(csvPath(clientId, jobId).file, "utf8")
}

export function publicJob(job: GenerationJob) {
  return { ...job, csvFile: job.csvFile ? `${job.clientId}/${job.id}.csv` : null }
}
