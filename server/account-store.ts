import { randomBytes } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { applyAccountAction } from "../src/accounts/engine.ts"
import { applyPersonMapping, migratePersonMappings } from "../src/accounts/person-mapping.ts"
import { seedAccountDirectory } from "../src/accounts/seed.ts"
import type { AccessContext, AccountAction, AccountDirectory } from "../src/accounts/types.ts"
import { loadOsState } from "./reva-os-store.ts"

const FILE = path.resolve(process.cwd(), ".data/reva-accounts.json")
const TOKEN_FILE = path.resolve(process.cwd(), ".data/account-bootstrap.token")

function ensureDir() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true })
}

export function loadAccountDirectory(): AccountDirectory {
  let parsed: AccountDirectory
  try {
    parsed = JSON.parse(fs.readFileSync(FILE, "utf8")) as AccountDirectory
    if (parsed.environment !== "sandbox" || !Array.isArray(parsed.accounts)) return seedAndSave()
  } catch {
    return seedAndSave()
  }
  parsed.teamRequests ??= []
  parsed.invitations ??= []
  parsed.audit ??= []
  const os = loadOsState()
  const migrated = migratePersonMappings(parsed, os.people, os.clients)
  if (migrated.changed) saveAccountDirectory(migrated.directory)
  return migrated.directory
}

function seedAndSave() {
  const seeded = seedAccountDirectory()
  saveAccountDirectory(seeded)
  return seeded
}

export function saveAccountDirectory(directory: AccountDirectory) {
  ensureDir()
  const temp = `${FILE}.tmp`
  fs.writeFileSync(temp, JSON.stringify(directory, null, 2))
  fs.renameSync(temp, FILE)
}

export function mutateAccountDirectory(action: AccountAction, access: AccessContext) {
  const current = loadAccountDirectory()
  if (action.type === "mapAccountPerson") {
    const os = loadOsState()
    const result = applyPersonMapping(current, action, access, os.people, os.clients)
    if (!result.error) saveAccountDirectory(result.directory)
    return result
  }
  const result = applyAccountAction(current, action, access)
  saveAccountDirectory(result.directory)
  return result
}

export function loadBootstrapSecret(envToken?: string) {
  const fromEnv = envToken?.trim() ?? ""
  if (fromEnv) return fromEnv
  try {
    const existing = fs.readFileSync(TOKEN_FILE, "utf8").trim()
    if (existing) return existing
  } catch {
    /* create a local owner token below */
  }
  ensureDir()
  const created = randomBytes(24).toString("hex")
  fs.writeFileSync(TOKEN_FILE, `${created}\n`, { encoding: "utf8" })
  return created
}

export function bootstrapSecretMatches(candidate: string, envToken?: string) {
  const expected = loadBootstrapSecret(envToken)
  return Boolean(candidate.trim()) && candidate.trim() === expected
}

export function listSandboxWorkspaces() {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), ".data/reva-os.json"), "utf8")) as {
      clients?: { id?: string; name?: string }[]
    }
    return (parsed.clients ?? [])
      .filter((row) => row.id)
      .map((row) => ({ id: String(row.id), name: String(row.name || row.id) }))
  } catch {
    return [
      { id: "purchrock", name: "PurchRock Demo" },
      { id: "northline", name: "Northline Demo" },
      { id: "cd", name: "Cedar Demo" },
    ]
  }
}
