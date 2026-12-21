// Paste this whole file into the Supabase dashboard editor for a function named five9-events.
// It is the same receiver as supabase/functions/five9-events/index.ts, combined into one file.

import { createClient } from "npm:@supabase/supabase-js@2"

type Five9EventSource = "synthetic_test" | "five9_event"

type Five9EventEnvelope = {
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

function validateFive9Envelope(value: unknown): { ok: true; envelope: Five9EventEnvelope } | { ok: false; error: string } {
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

function eventFingerprint(source: Five9EventSource, payload: unknown) {
  return JSON.stringify({ source, payload })
}

function callIdFromPayload(payload: Record<string, unknown>) {
  return typeof payload.call_id === "string" ? payload.call_id : null
}

function domainIdFromPayload(payload: Record<string, unknown>) {
  return typeof payload.domain_id === "string" ? payload.domain_id : null
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-reva-five9-relay-key",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  })
}

function relayAuthorized(request: Request) {
  const expected = Deno.env.get("N8N_FIVE9_RELAY_KEY")?.trim() ?? ""
  const received = request.headers.get("x-reva-five9-relay-key") ?? ""
  return Boolean(expected && received && received === expected)
}

function serviceClient() {
  const url = Deno.env.get("SUPABASE_URL")?.trim() ?? ""
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim() ?? ""
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

async function requireUser(request: Request) {
  const header = request.headers.get("Authorization")
  if (!header?.startsWith("Bearer ")) return null
  const db = serviceClient()
  if (!db) return null
  const token = header.slice("Bearer ".length).trim()
  const { data, error } = await db.auth.getUser(token)
  if (error || !data.user) return null
  return data.user.id
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders })

  const db = serviceClient()
  if (!db) return json({ ok: false, durable: false, error: "The event store is not configured." }, 503)

  if (request.method === "GET") {
    const userId = await requireUser(request)
    if (!userId) return json({ ok: false, error: "Sign in is required." }, 401)
    const { data, error } = await db
      .from("five9_call_events")
      .select("event_id, source, kind, call_id, domain_id, received_at, payload")
      .order("received_at", { ascending: false })
      .limit(100)
    if (error) return json({ ok: false, error: "Stored events could not be read." }, 503)
    return json({ ok: true, events: data ?? [], five9Connected: false })
  }

  if (request.method !== "POST") return json({ ok: false, durable: false, error: "Use POST." }, 405)
  if (!relayAuthorized(request)) return json({ ok: false, durable: false, error: "Relay authentication failed." }, 401)

  let parsed: unknown
  try {
    parsed = await request.json()
  } catch {
    return json({ ok: false, durable: false, error: "The event body is not valid JSON." }, 400)
  }

  const validated = validateFive9Envelope(parsed)
  if (!validated.ok) return json({ ok: false, durable: false, error: validated.error }, 422)

  const envelope = validated.envelope
  const fingerprint = eventFingerprint(envelope.source, envelope.payload)
  const existing = await db
    .from("five9_call_events")
    .select("event_id, source")
    .eq("source", envelope.source)
    .eq("fingerprint", fingerprint)
    .maybeSingle()
  if (existing.error) return json({ ok: false, durable: false, error: "The event was not stored." }, 503)
  if (existing.data?.event_id) {
    return json({
      ok: true,
      durable: true,
      event_id: existing.data.event_id,
      source: envelope.source,
      duplicate: true,
    })
  }

  const eventId = `evt-${crypto.randomUUID()}`
  const inserted = await db.from("five9_call_events").insert({
    event_id: eventId,
    source: envelope.source,
    kind: envelope.kind,
    call_id: callIdFromPayload(envelope.payload),
    domain_id: domainIdFromPayload(envelope.payload),
    subscription_id: envelope.subscription_id,
    query_event: envelope.query_event,
    fingerprint,
    payload: envelope.payload,
    received_at: envelope.received_at ?? new Date().toISOString(),
  }).select("event_id").maybeSingle()

  if (inserted.error) {
    const duplicate = await db
      .from("five9_call_events")
      .select("event_id")
      .eq("source", envelope.source)
      .eq("fingerprint", fingerprint)
      .maybeSingle()
    if (duplicate.data?.event_id) {
      return json({
        ok: true,
        durable: true,
        event_id: duplicate.data.event_id,
        source: envelope.source,
        duplicate: true,
      })
    }
    return json({ ok: false, durable: false, error: "The event was not stored." }, 503)
  }

  const written = await db.from("five9_call_events").select("event_id").eq("event_id", eventId).maybeSingle()
  if (written.error || !written.data?.event_id) {
    return json({ ok: false, durable: false, error: "The event was not stored." }, 503)
  }

  return json({
    ok: true,
    durable: true,
    event_id: eventId,
    source: envelope.source,
    duplicate: false,
  })
})
