import fs from "node:fs"
import path from "node:path"
import { defaultSourceRegistry } from "../src/reva-os/lead-generation-v4-registry.ts"
import type { GenerationJob, GenerationStore } from "../src/reva-os/lead-generation-v4-types.ts"

function rootDir() {
  return path.resolve(process.cwd(), process.env.LEAD_GENERATION_DATA_DIR || ".data/lead-generation")
}

function indexFile() {
  return path.join(rootDir(), "index.json")
}

function ensureDir() {
  fs.mkdirSync(rootDir(), { recursive: true })
}

export function loadGenerationStore(credentials = { firecrawl: false, rentcast: false, n8n: false }): GenerationStore {
  try {
    const parsed = JSON.parse(fs.readFileSync(indexFile(), "utf8")) as GenerationStore
    return {
      jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
      registry: Array.isArray(parsed.registry) && parsed.registry.length ? parsed.registry : defaultSourceRegistry(credentials),
      requestIndex: parsed.requestIndex ?? {},
    }
  } catch {
    return { jobs: [], registry: defaultSourceRegistry(credentials), requestIndex: {} }
  }
}

export function saveGenerationStore(store: GenerationStore) {
  ensureDir()
  const temp = `${indexFile()}.tmp`
  fs.writeFileSync(temp, JSON.stringify(store, null, 2))
  fs.renameSync(temp, indexFile())
}

export function writeJobCsv(clientId: string, jobId: string, csv: string) {
  const dir = path.join(rootDir(), clientId)
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${jobId}.csv`)
  fs.writeFileSync(file, csv)
  return file
}

export function readJobCsv(clientId: string, jobId: string) {
  return fs.readFileSync(path.join(rootDir(), clientId, `${jobId}.csv`), "utf8")
}

export function publicJob(job: GenerationJob) {
  return { ...job, csvFile: job.csvFile ? `${job.clientId}/${job.id}.csv` : null }
}
