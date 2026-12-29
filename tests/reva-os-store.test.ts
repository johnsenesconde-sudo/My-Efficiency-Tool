import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { seedOsState } from "../src/reva-os/seed.ts"
import { loadOsState, OS_STORE_LOAD_ERROR, OsStoreLoadError, saveOsState } from "../server/reva-os-store.ts"

function isolatedStore() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "reva-os-store-"))
  return { root, file: path.join(root, "reva-os.json") }
}

test("a missing isolated store can be seeded on first bootstrap", () => {
  const { root, file } = isolatedStore()
  try {
    assert.equal(fs.existsSync(file), false)
    const loaded = loadOsState(file)
    assert.equal(loaded.environment, "sandbox")
    assert.equal(loaded.documents.some((row) => row.id === "D-1"), true)
    assert.equal(fs.existsSync(file), true)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("a corrupt existing store is not overwritten with seed data", () => {
  const { root, file } = isolatedStore()
  const corrupt = "{ this is not valid sandbox json"
  try {
    fs.writeFileSync(file, corrupt)
    assert.throws(() => loadOsState(file), (error: unknown) => error instanceof OsStoreLoadError && error.message === OS_STORE_LOAD_ERROR)
    assert.equal(fs.readFileSync(file, "utf8"), corrupt)
    assert.equal(fs.existsSync(`${file}.tmp`), false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("an unreadable existing store path is not overwritten with seed data", () => {
  const { root, file } = isolatedStore()
  try {
    fs.mkdirSync(file)
    assert.throws(() => loadOsState(file), (error: unknown) => error instanceof OsStoreLoadError && error.message === OS_STORE_LOAD_ERROR)
    assert.equal(fs.statSync(file).isDirectory(), true)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("an existing store with an invalid sandbox shape is not replaced by seed data", () => {
  const { root, file } = isolatedStore()
  const invalid = JSON.stringify({ environment: "production", deals: [], clients: [] })
  try {
    fs.writeFileSync(file, invalid)
    assert.throws(() => loadOsState(file), (error: unknown) => error instanceof OsStoreLoadError)
    assert.equal(fs.readFileSync(file, "utf8"), invalid)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("a valid isolated store round trip does not use the live .data file", () => {
  const { root, file } = isolatedStore()
  try {
    const seeded = seedOsState()
    saveOsState(seeded, file)
    const loaded = loadOsState(file)
    assert.equal(loaded.deals.some((row) => row.id === "PR-2026-001"), true)
    assert.equal(path.resolve(file).includes(`${path.sep}.data${path.sep}`), false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
