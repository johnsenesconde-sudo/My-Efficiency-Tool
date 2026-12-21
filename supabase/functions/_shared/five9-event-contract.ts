export type Five9EventSource = "synthetic_test" | "five9_event"

export type Five9EventEnvelope = {
  schema_version: "1.0"
  provider: "five9"
  source: Five9EventSource
  kind: string
  subscription_id: string | null
  query_event: string | null
  received_at: string | null
  payload: Record<string, unknown>
}

const SYNTHETIC_TYPES = new Set(["demo_call_started", "demo_call_ended", "demo_stream_status"])
const KINDS = new Set(["synthetic_event", "cti_event", "stream_status"])

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function validId(value: unknown) {
  return typeof value === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(value)
}

export function validateFive9Envelope(value: unknown): { ok: true; envelope: Five9EventEnvelope } | { ok: false; error: string } {
  if (!isObject(value)) return { ok: false, error: "The event envelope is not accepted." }
  if (value.schema_version !== "1.0" || value.provider !== "five9") return { ok: false, error: "The event envelope is not accepted." }
  if (value.source !== "synthetic_test" && value.source !== "five9_event") return { ok: false, error: "The event source is not accepted." }
  if (typeof value.kind !== "string" || !KINDS.has(value.kind)) return { ok: false, error: "The event kind is not accepted." }
  if (!isObject(value.payload)) return { ok: false, error: "The event payload is not accepted." }
  if (JSON.stringify(value).length > 1_000_000) return { ok: false, error: "The event is too large." }

  if (value.source === "synthetic_test") {
    if (value.kind !== "synthetic_event") return { ok: false, error: "A synthetic event must use kind synthetic_event." }
    if (!validId(value.payload.test_event_id) || !validId(value.payload.call_id) || value.payload.domain_id !== "demo-domain") {
      return { ok: false, error: "The synthetic event IDs are not accepted." }
    }
    if (typeof value.payload.event_type !== "string" || !SYNTHETIC_TYPES.has(value.payload.event_type)) {
      return { ok: false, error: "That synthetic event type is not permitted." }
    }
  }

  if (value.source === "five9_event" && value.kind === "synthetic_event") {
    return { ok: false, error: "A genuine Five9 event cannot use the synthetic kind." }
  }

  return {
    ok: true,
    envelope: {
      schema_version: "1.0",
      provider: "five9",
      source: value.source,
      kind: value.kind,
      subscription_id: typeof value.subscription_id === "string" ? value.subscription_id : null,
      query_event: typeof value.query_event === "string" ? value.query_event : null,
      received_at: typeof value.received_at === "string" ? value.received_at : null,
      payload: value.payload,
    },
  }
}

export function eventFingerprint(source: Five9EventSource, payload: unknown) {
  return JSON.stringify({ source, payload })
}

export function callIdFromPayload(payload: Record<string, unknown>) {
  return typeof payload.call_id === "string" ? payload.call_id : null
}

export function domainIdFromPayload(payload: Record<string, unknown>) {
  return typeof payload.domain_id === "string" ? payload.domain_id : null
}
