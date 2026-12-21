import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"
import {
  classifyRun,
  defaultMapping,
  duplicateLeadIds,
  normalizeLeads,
  parseCsv,
  rankLeads,
  validateReport,
  type DeadLeadReport,
} from "../src/command/dead-lead-core.ts"
import { readXlsx } from "../server/xlsx-read.ts"

const sample = fs.readFileSync("docs/n8n/REVA_Dead_Lead_Sample_24_Leads.csv", "utf8")

test("the sample CSV normalizes without inventing permission or opt-out values", () => {
  const parsed = parseCsv(sample)
  const leads = normalizeLeads(parsed.rows, defaultMapping(parsed.headers))
  assert.equal(leads.length, 24)
  assert.equal(leads.find((lead) => lead.lead_id === "DEMO-019")?.contact_permission, null)
  assert.equal(leads.find((lead) => lead.lead_id === "DEMO-020")?.opted_out, null)
  assert.equal(leads.find((lead) => lead.lead_id === "DEMO-003")?.next_followup_date, null)
  assert.equal(leads.find((lead) => lead.lead_id === "DEMO-010")?.do_not_contact, true)
  assert.equal(leads.find((lead) => lead.lead_id === "DEMO-001")?.callback_requested, true)
})

test("the sample CSV ranking matches the expected eligibility counts", () => {
  const parsed = parseCsv(sample)
  const ranked = rankLeads(normalizeLeads(parsed.rows, defaultMapping(parsed.headers)), "2026-12-18")
  assert.equal(ranked.reviewed, 24)
  assert.equal(ranked.eligible, 8)
  assert.equal(ranked.excluded, 16)
  assert.equal(ranked.high_priority, 4)
  assert.equal(ranked.medium_priority, 3)
  assert.equal(ranked.low_priority, 1)
  assert.equal(ranked.ai_candidates, 8)
  assert.deepEqual(duplicateLeadIds(normalizeLeads(parsed.rows, defaultMapping(parsed.headers))), ["DEMO-DUP"])
})

test("empty, opted-out, and no-eligible lists are excluded by the same rules", () => {
  const empty = rankLeads([], "2026-12-18")
  assert.equal(empty.reviewed, 0)
  assert.equal(empty.eligible, 0)
  const opted = rankLeads([{
    lead_id: "OPT-1",
    status: "inactive",
    contact_permission: "approved",
    do_not_contact: false,
    opted_out: true,
    last_contact_date: "2026-08-15",
    next_followup_date: null,
    seller_interest: "interested",
    callback_requested: true,
    previous_note: "Seller opted out.",
  }], "2026-12-18")
  assert.equal(opted.eligible, 0)
  assert.equal(opted.excluded_records[0]?.reason, "contact_restricted_or_unknown")
  const none = rankLeads([{
    lead_id: "NEW-1",
    status: "inactive",
    contact_permission: "approved",
    do_not_contact: false,
    opted_out: false,
    last_contact_date: "2026-12-13",
    next_followup_date: null,
    seller_interest: "interested",
    callback_requested: false,
    previous_note: "Recent conversation.",
  }], "2026-12-18")
  assert.equal(none.eligible, 0)
  assert.equal(none.excluded_records[0]?.reason, "recent_activity")
})

test("missing follow-up columns stay missing and unknown booleans stay unknown", () => {
  const leads = normalizeLeads(
    [{ lead_id: "A1", status: "inactive", contact_permission: "", do_not_contact: "maybe", opted_out: "", last_contact_date: "2026-08-15", seller_interest: "interested", callback_requested: "true", previous_note: "Note" }],
    { ...defaultMapping(["lead_id", "status", "contact_permission", "do_not_contact", "opted_out", "last_contact_date", "seller_interest", "callback_requested", "previous_note"]), next_followup_date: "" },
  )
  assert.equal(leads[0]?.contact_permission, null)
  assert.equal(leads[0]?.do_not_contact, "maybe")
  assert.equal(leads[0]?.opted_out, null)
  assert.equal(Object.hasOwn(leads[0] ?? {}, "next_followup_date"), false)
})

test("a report is not accepted from HTTP success alone", () => {
  const rejected = validateReport({ ok: true }, "run-1")
  assert.equal(rejected.ok, false)
  const report = {
    schema_version: "1.0",
    request_id: "run-1",
    report_type: "dead_lead_reactivation",
    source: "synthetic_demo",
    as_of_date: "2026-12-18",
    generated_at: "2026-12-21T00:00:00.000Z",
    status: "partial_review_required",
    counts: { reviewed: 24, eligible: 8, excluded: 16, high_priority: 4, medium_priority: 3, low_priority: 1, ai_candidates: 8, evidence_matched: 7, ai_missing_or_invalid: 1 },
    demo_filter_test: "passed",
    excluded_reason_counts: {},
    review_queue: [],
    excluded_records: [],
    quality: { flags: ["ai_node_error"], human_review_required: true, automatic_outreach_allowed: false, automatic_crm_update_allowed: false },
  } satisfies DeadLeadReport
  const accepted = validateReport(report, "run-1")
  assert.equal(accepted.ok, true)
  if (accepted.ok) assert.equal(classifyRun(accepted.report, "demo"), "partial")
  assert.equal(validateReport({ ...report, request_id: "other" }, "run-1").ok, false)
})

test("the frontend bundle sources do not contain the reactivation secret name as a Vite variable", () => {
  const lab = fs.readFileSync("src/command/dead-lead-lab.tsx", "utf8")
  const workspace = fs.readFileSync("src/shell/workspace.tsx", "utf8")
  const backend = fs.readFileSync("server/dead-lead-plugin.ts", "utf8")
  assert.equal(lab.includes("N8N_REACTIVATION_KEY"), false)
  assert.equal(lab.includes("X-REVA-REACTIVATION-KEY"), false)
  assert.equal(workspace.includes("n8n-sen.revaglobal.ai"), false)
  assert.equal(backend.includes('"Content-Type": "application/json"'), true)
  assert.equal(backend.includes('"X-REVA-REACTIVATION-KEY": env.N8N_REACTIVATION_KEY'), true)
  assert.equal(backend.includes("console.log"), false)
})

test("a macro workbook path is rejected", () => {
  assert.throws(() => readXlsx(Buffer.from("not-a-workbook")), /valid workbook|damaged|missing/)
})
