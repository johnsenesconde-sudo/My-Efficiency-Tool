import fs from "node:fs"
import path from "node:path"
import { applyAction } from "../src/reva-os/engine.ts"
import { migrateOsState } from "../src/reva-os/migrate.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import type { OsAction, OsState } from "../src/reva-os/types.ts"

const FILE = path.resolve(process.cwd(), ".data/reva-os.json")

function ensureDir() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true })
}

export function loadOsState(): OsState {
  try {
    const parsed = JSON.parse(fs.readFileSync(FILE, "utf8")) as OsState
    if (parsed.environment !== "sandbox" || !Array.isArray(parsed.deals)) return seedOsState()
    const migrated = migrateOsState(parsed)
    if (parsed.version !== 2 || !Array.isArray(parsed.workspaceConfigs) || !Array.isArray(parsed.contacts) || !Array.isArray(parsed.opportunities) || parsed.clients.some((client) => !client.code || client.code === client.id.slice(0, 2).toUpperCase())) saveOsState(migrated)
    return migrated
  } catch {
    const seeded = seedOsState()
    saveOsState(seeded)
    return seeded
  }
}

export function saveOsState(state: OsState) {
  ensureDir()
  const temp = `${FILE}.tmp`
  const persisted = { ...state }
  delete persisted.accessPlatformRole
  delete persisted.accessAccountId
  delete persisted.actingPersonId
  delete persisted.identityMappingStatus
  delete persisted.identityMappingReason
  delete persisted.identityMappingCandidates
  fs.writeFileSync(temp, JSON.stringify(persisted, null, 2))
  fs.renameSync(temp, FILE)
}

export function mutateOsState(action: OsAction) {
  const current = loadOsState()
  const result = applyAction(current, action)
  if (!result.error) saveOsState(result.state)
  return result
}
