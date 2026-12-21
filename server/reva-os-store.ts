import fs from "node:fs"
import path from "node:path"
import { applyAction } from "../src/reva-os/engine.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import type { OsAction, OsState } from "../src/reva-os/types.ts"

const FILE = path.resolve(process.cwd(), ".data/reva-os.json")

function ensureDir() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true })
}

export function loadOsState(): OsState {
  try {
    const parsed = JSON.parse(fs.readFileSync(FILE, "utf8")) as OsState
    if (parsed.version !== 1 || parsed.environment !== "sandbox" || !Array.isArray(parsed.deals)) return seedOsState()
    return parsed
  } catch {
    const seeded = seedOsState()
    saveOsState(seeded)
    return seeded
  }
}

export function saveOsState(state: OsState) {
  ensureDir()
  const temp = `${FILE}.tmp`
  fs.writeFileSync(temp, JSON.stringify(state, null, 2))
  fs.renameSync(temp, FILE)
}

export function mutateOsState(action: OsAction) {
  const current = loadOsState()
  const result = applyAction(current, action)
  if (!result.error) saveOsState(result.state)
  return result
}
