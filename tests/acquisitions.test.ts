import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import {
  OPT_OUT_TRANSCRIPT,
  SAMPLE_TRANSCRIPT,
  classifyOptOut,
  classifySample,
  validateAnalysisReport,
  validateTranscriptRequest,
  type AnalysisReport,
} from "../src/command/acquisitions-core.ts"
import { persistFive9Event } from "../server/five9-events.ts"
import { validateFive9Envelope } from "../supabase/functions/_shared/five9-event-contract.ts"

function fact(value: string | null, evidence: string | null) {
  return { value, evidence }
}

function sampleReport(overrides: Partial<AnalysisReport> = {}): AnalysisReport {
  return {
    ok: true,
    schema_version: "1.0",
    analysis_status: "review_required",
    workflow_version: "2.0",
    test_mode: true,
    domain_id: "demo-domain",
    call_id: "demo-call-1",
    analysis_id: "analysis-1",
    source: "manual_test",
    analysis: {
      call_summary: "Seller is relocating and open to an offer.",
      call_outcome: "seller_conversation",
      seller_facts: {
        seller_name: fact(null, null),
        property_address: fact("123 Sample Street, Philadelphia", "123 Sample Street, Philadelphia."),
        seller_motivation: fact("relocating to Florida", "I am relocating to Florida in 30 days."),
        property_condition: fact("roof needs some repairs", "The roof needs some repairs."),
        asking_price: fact("$185,000", "$185,000."),
        selling_timeline: fact(null, null),
        decision_maker_status: fact(null, null),
        negotiation_flexibility: fact("depending on the offer", "Yes, depending on the offer."),
        occupancy: fact(null, null),
        follow_up_commitment: fact("Friday", "Can I call you again on Friday?"),
      },
      objections: [],
      recommended_tasks: ["Review the roof repair note."],
      missing_information: ["seller_name"],
      contact_opt_out: "not_stated",
      opt_out_evidence: null,
    },
    quality: {
      flags: [],
      evidence_check: "literal_substring_only",
      human_review_required: true,
      automatic_crm_update_allowed: false,
      automatic_outreach_allowed: false,
    },
    ...overrides,
  }
}

test("empty, incomplete, and unauthorized transcripts are rejected", () => {
  assert.equal(validateTranscriptRequest({ transcript: "  ", authorized: true, complete: true }), "empty_transcript")
  assert.equal(validateTranscriptRequest({ transcript: SAMPLE_TRANSCRIPT, authorized: true, complete: false }), "transcript_not_final")
  assert.equal(validateTranscriptRequest({ transcript: SAMPLE_TRANSCRIPT, authorized: false, complete: true }), "processing_not_authorized")
  assert.equal(validateTranscriptRequest({ transcript: SAMPLE_TRANSCRIPT, authorized: true, complete: true }), null)
})

test("a sample report is accepted only when IDs, facts, and review gates match", () => {
  const report = sampleReport()
  const accepted = validateAnalysisReport(report, { analysisId: "analysis-1", callId: "demo-call-1", source: "manual_test", transcript: SAMPLE_TRANSCRIPT })
  assert.equal(accepted.ok, true)
  if (accepted.ok) assert.equal(classifySample(accepted.report).status, "passed")
  assert.equal(validateAnalysisReport({ ...report, analysis_id: "other" }, { analysisId: "analysis-1", callId: "demo-call-1", source: "manual_test" }).ok, false)
  assert.equal(validateAnalysisReport({ ok: true }, { analysisId: "analysis-1", callId: "demo-call-1", source: "manual_test" }).ok, false)
})

test("relocation timing is not treated as a confirmed selling deadline", () => {
  const report = sampleReport()
  report.analysis.seller_facts.selling_timeline = fact("confirmed close in 30 days", "I am relocating to Florida in 30 days.")
  assert.equal(classifySample(report).status, "partial")
})

test("unsupported evidence is rejected", () => {
  const report = sampleReport()
  report.analysis.seller_facts.asking_price = fact("$185,000", "the price is two hundred thousand")
  const result = validateAnalysisReport(report, { analysisId: "analysis-1", callId: "demo-call-1", source: "manual_test", transcript: SAMPLE_TRANSCRIPT })
  assert.equal(result.ok, false)
})

test("an explicit opt-out needs matching evidence", () => {
  const report = sampleReport()
  report.analysis.contact_opt_out = "explicit"
  report.analysis.opt_out_evidence = "Do not call me again."
  report.analysis.call_outcome = "do_not_contact"
  assert.equal(classifyOptOut(report, OPT_OUT_TRANSCRIPT).status, "passed")
  report.analysis.contact_opt_out = "not_stated"
  assert.equal(classifyOptOut(report, OPT_OUT_TRANSCRIPT).status, "failed")
})

test("synthetic events persist separately and exact duplicates keep the same id", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "five9-events-"))
  const payload = { test_event_id: "event-1", domain_id: "demo-domain", call_id: "demo-call-1", event_type: "demo_call_started" }
  const first = persistFive9Event({ source: "synthetic_test", kind: "synthetic_event", call_id: "demo-call-1", domain_id: "demo-domain", payload }, dir)
  const second = persistFive9Event({ source: "synthetic_test", kind: "synthetic_event", call_id: "demo-call-1", domain_id: "demo-domain", payload }, dir)
  const genuine = persistFive9Event({ source: "five9_event", kind: "cti_event", call_id: "demo-call-1", domain_id: "demo-domain", payload }, dir)
  assert.equal(first.duplicate, false)
  assert.equal(second.duplicate, true)
  assert.equal(second.event_id, first.event_id)
  assert.notEqual(genuine.event_id, first.event_id)
  assert.equal(fs.existsSync(path.join(dir, "five9-events-synthetic.json")), true)
  assert.equal(fs.existsSync(path.join(dir, "five9-events-genuine.json")), true)
})

test("a persistence failure is not acknowledged as durable", () => {
  const file = path.join(os.tmpdir(), `five9-blocked-${Date.now()}`)
  fs.writeFileSync(file, "not-a-directory")
  assert.throws(() => persistFive9Event({
    source: "synthetic_test",
    kind: "synthetic_event",
    call_id: "demo-call-2",
    domain_id: "demo-domain",
    payload: { test_event_id: "event-2" },
  }, file))
})

test("the relay envelope accepts a synthetic event and rejects a mixed source", () => {
  const accepted = validateFive9Envelope({
    schema_version: "1.0",
    provider: "five9",
    source: "synthetic_test",
    kind: "synthetic_event",
    payload: {
      test_event_id: "event-1",
      domain_id: "demo-domain",
      call_id: "demo-call-1",
      event_type: "demo_call_started",
    },
  })
  assert.equal(accepted.ok, true)
  assert.equal(validateFive9Envelope({
    schema_version: "1.0",
    provider: "five9",
    source: "five9_event",
    kind: "synthetic_event",
    payload: { call_id: "demo-call-1" },
  }).ok, false)
  assert.equal(validateFive9Envelope({ schema_version: "1.0", source: "synthetic_test" }).ok, false)
})

test("frontend sources do not contain the analysis or relay secrets", () => {
  const lab = fs.readFileSync("src/command/acquisitions-lab.tsx", "utf8")
  const backend = fs.readFileSync("server/acquisitions-plugin.ts", "utf8")
  const workflow = fs.readFileSync("docs/n8n/REVA_Five9_Acquisitions_Call_Analyst_V2_0_Dashboard_Testing.json", "utf8")
  assert.equal(lab.includes("N8N_ANALYSIS_KEY"), false)
  assert.equal(lab.includes("N8N_FIVE9_RELAY_KEY"), false)
  assert.equal(lab.includes("n8n-sen.revaglobal.ai"), false)
  assert.equal(backend.includes('"X-REVA-ANALYSIS-KEY": env.N8N_ANALYSIS_KEY'), true)
  assert.equal(backend.includes("https://n8n-sen.revaglobal.ai/webhook/five9/acquisitions/v2/transcript-ready"), true)
  assert.equal(backend.includes("console.log"), false)
  assert.equal(workflow.includes("five9/acquisitions/v2/transcript-ready"), true)
  assert.equal(workflow.includes("five9/acquisitions/v2/test-event"), true)
  assert.equal(workflow.includes("https://your-backend.invalid/api/integrations/five9/events"), true)
  assert.equal(fs.existsSync("docs/n8n/REVA_Five9_AI_Acquisitions_Call_Analyst_V1.json"), true)
  assert.equal(fs.existsSync("supabase/functions/five9-events/index.ts"), true)
  assert.equal(fs.readFileSync("supabase/functions/five9-events/index.ts", "utf8").includes("N8N_FIVE9_RELAY_KEY"), true)
  assert.equal(lab.includes("functions/v1/five9-events"), false)
})
