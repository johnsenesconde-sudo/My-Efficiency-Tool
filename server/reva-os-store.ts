import fs from "node:fs"
import path from "node:path"
import { applyAction } from "../src/reva-os/engine.ts"
import { migrateOsState } from "../src/reva-os/migrate.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import type { OsAction, OsState } from "../src/reva-os/types.ts"

export const OS_STORE_LOAD_ERROR = "The Real Estate OS store could not be loaded. The existing file was left unchanged."

export class OsStoreLoadError extends Error {
  constructor(message = OS_STORE_LOAD_ERROR) {
    super(message)
    this.name = "OsStoreLoadError"
  }
}

export function defaultOsStorePath() {
  return path.resolve(process.cwd(), ".data/reva-os.json")
}

function ensureDir(file: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
}

function isMissingFile(error: unknown) {
  return Boolean(error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "ENOENT")
}

function failClosed(): never {
  throw new OsStoreLoadError()
}

export function loadOsState(file = defaultOsStorePath()): OsState {
  let raw: string
  try {
    raw = fs.readFileSync(file, "utf8")
  } catch (error) {
    if (!isMissingFile(error)) failClosed()
    const seeded = seedOsState()
    saveOsState(seeded, file)
    return seeded
  }

  let parsed: OsState
  try {
    parsed = JSON.parse(raw) as OsState
  } catch {
    failClosed()
  }

  if (!parsed || parsed.environment !== "sandbox" || !Array.isArray(parsed.deals) || !Array.isArray(parsed.clients)) {
    failClosed()
  }

  try {
    const migrated = migrateOsState(parsed)
    if (parsed.version !== 2 || !Array.isArray(parsed.workspaceConfigs) || !Array.isArray(parsed.contacts) || !Array.isArray(parsed.opportunities) || parsed.clients.some((client) => !client.code || client.code === client.id.slice(0, 2).toUpperCase())) {
      saveOsState(migrated, file)
    }
    return migrated
  } catch (error) {
    if (error instanceof OsStoreLoadError) throw error
    failClosed()
  }
}

export function saveOsState(state: OsState, file = defaultOsStorePath()) {
  ensureDir(file)
  const temp = `${file}.tmp`
  const persisted = { ...state }
  delete persisted.accessPlatformRole
  delete persisted.accessAccountId
  delete persisted.actingPersonId
  delete persisted.identityMappingStatus
  delete persisted.identityMappingReason
  delete persisted.identityMappingCandidates
  fs.writeFileSync(temp, JSON.stringify(persisted, null, 2))
  fs.renameSync(temp, file)
}

export function mutateOsState(action: OsAction, file = defaultOsStorePath()) {
  const current = loadOsState(file)
  const result = applyAction(current, action)
  if (!result.error) saveOsState(result.state, file)
  return result
}
