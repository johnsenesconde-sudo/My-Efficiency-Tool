import { randomUUID } from "node:crypto"
import fs from "node:fs"
import path from "node:path"

export type EventSource = "synthetic_test" | "five9_event"

export type StoredEvent = {
  event_id: string
  source: EventSource
  kind: string
  call_id: string | null
  domain_id: string | null
  received_at: string
  fingerprint: string
  payload: unknown
}

type Store = { events: StoredEvent[] }

function storeDir(dir?: string) {
  return dir || process.env.FIVE9_EVENT_STORE_DIR || path.resolve(process.cwd(), ".data")
}

function storePath(source: EventSource, dir?: string) {
  const name = source === "synthetic_test" ? "five9-events-synthetic.json" : "five9-events-genuine.json"
  return path.join(storeDir(dir), name)
}

function readStore(source: EventSource, dir?: string): Store {
  const file = storePath(source, dir)
  if (!fs.existsSync(file)) return { events: [] }
  const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Store
  return { events: Array.isArray(parsed.events) ? parsed.events : [] }
}

function writeStore(source: EventSource, store: Store, dir?: string) {
  const file = storePath(source, dir)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(temp, JSON.stringify(store))
  fs.renameSync(temp, file)
}

export function persistFive9Event(input: {
  source: EventSource
  kind: string
  call_id: string | null
  domain_id: string | null
  payload: unknown
}, dir?: string) {
  const store = readStore(input.source, dir)
  const fingerprint = JSON.stringify({ source: input.source, payload: input.payload })
  const existing = store.events.find((event) => event.source === input.source && event.fingerprint === fingerprint)
  if (existing) {
    return { ok: true as const, durable: true as const, event_id: existing.event_id, source: input.source, duplicate: true }
  }
  const event: StoredEvent = {
    event_id: `evt-${randomUUID()}`,
    source: input.source,
    kind: input.kind,
    call_id: input.call_id,
    domain_id: input.domain_id,
    received_at: new Date().toISOString(),
    fingerprint,
    payload: input.payload,
  }
  store.events.push(event)
  writeStore(input.source, store, dir)
  const written = readStore(input.source, dir).events.find((item) => item.event_id === event.event_id)
  if (!written) throw new Error("event_not_persisted")
  return { ok: true as const, durable: true as const, event_id: event.event_id, source: input.source, duplicate: false }
}

export function listFive9Events() {
  return [...readStore("synthetic_test").events, ...readStore("five9_event").events].map(({ fingerprint: _fingerprint, ...event }) => event)
}
