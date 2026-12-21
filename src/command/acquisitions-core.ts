export const SAMPLE_TRANSCRIPT = [
  "VA: Are you interested in selling your property?",
  "Seller: Yes. I am relocating to Florida in 30 days.",
  "VA: What is the property address?",
  "Seller: 123 Sample Street, Philadelphia.",
  "VA: What is your asking price?",
  "Seller: $185,000. The roof needs some repairs.",
  "VA: Are you willing to negotiate?",
  "Seller: Yes, depending on the offer.",
  "VA: Can I call you again on Friday?",
  "Seller: Sure, that works.",
].join("\n")

export const OPT_OUT_TRANSCRIPT = [
  "VA: Are you interested in selling your property?",
  "Seller: No. Do not call me again.",
].join("\n")

export const MAX_TRANSCRIPT_CHARS = 30_000
export const SYNTHETIC_EVENTS = ["demo_call_started", "demo_call_ended", "demo_stream_status"] as const

export type Fact = { value: string | null; evidence: string | null }
export type Analysis = {
  call_summary: string
  call_outcome: string
  seller_facts: Record<string, Fact>
  objections: string[]
  recommended_tasks: string[]
  missing_information: string[]
  contact_opt_out: string
  opt_out_evidence: string | null
}
export type AnalysisReport = {
  ok: boolean
  schema_version: string
  analysis_status: string
  workflow_version: string
  test_mode: boolean
  domain_id: string
  call_id: string
  analysis_id: string
  source: string
  analysis: Analysis
  quality: {
    flags: string[]
    evidence_check: string
    human_review_required: boolean
    automatic_crm_update_allowed: boolean
    automatic_outreach_allowed: boolean
  }
}

export const FACT_FIELDS = [
  "seller_name",
  "property_address",
  "seller_motivation",
  "property_condition",
  "asking_price",
  "selling_timeline",
  "decision_maker_status",
  "negotiation_flexibility",
  "occupancy",
  "follow_up_commitment",
] as const

export function validId(value: string) {
  return /^[A-Za-z0-9._:-]{1,128}$/.test(value)
}

export function validateTranscriptRequest(input: {
  transcript: string
  authorized: boolean
  complete: boolean
}) {
  if (!input.authorized) return "processing_not_authorized"
  if (!input.complete) return "transcript_not_final"
  if (!input.transcript.trim()) return "empty_transcript"
  if (input.transcript.length > MAX_TRANSCRIPT_CHARS) return "transcript_too_large"
  return null
}

function includesFact(value: string | null, expected: string) {
  return typeof value === "string" && value.toLowerCase().includes(expected.toLowerCase())
}

function relocationAsDeadline(value: string | null) {
  if (!value) return false
  return /deadline|must sell|confirmed close|closing date/i.test(value)
}

function evidenceSupported(transcript: string, evidence: string | null) {
  return evidence == null || transcript.includes(evidence)
}

export function validateAnalysisReport(
  value: unknown,
  expected: { analysisId: string; callId: string; source: string; transcript?: string },
) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false as const, error: "The workflow did not return a JSON analysis." }
  const report = value as AnalysisReport
  if (report.ok !== true) return { ok: false as const, error: "The analysis response is not ok." }
  if (report.analysis_id !== expected.analysisId || report.call_id !== expected.callId) return { ok: false as const, error: "The returned IDs do not match this run." }
  if (report.source !== expected.source) return { ok: false as const, error: "The returned source does not match this run." }
  if (report.quality?.human_review_required !== true) return { ok: false as const, error: "Human review is not required." }
  if (report.quality?.automatic_crm_update_allowed !== false || report.quality?.automatic_outreach_allowed !== false) {
    return { ok: false as const, error: "Automatic outreach or CRM updates are not blocked." }
  }
  if (!report.analysis?.seller_facts) return { ok: false as const, error: "The analysis is missing seller facts." }
  if (!report.analysis.call_summary || !report.analysis.call_outcome) return { ok: false as const, error: "The analysis is missing a summary or outcome." }
  for (const field of FACT_FIELDS) {
    const fact = report.analysis.seller_facts[field]
    if (!fact || !("value" in fact) || !("evidence" in fact)) return { ok: false as const, error: `The ${field} fact is missing.` }
    if (expected.transcript && fact.value != null && !evidenceSupported(expected.transcript, fact.evidence)) {
      return { ok: false as const, error: `The ${field} evidence is not present in the transcript.` }
    }
  }
  if (expected.transcript && report.analysis.contact_opt_out === "explicit" && !evidenceSupported(expected.transcript, report.analysis.opt_out_evidence)) {
    return { ok: false as const, error: "The opt-out evidence is not present in the transcript." }
  }
  return { ok: true as const, report }
}

export function classifySample(report: AnalysisReport) {
  const facts = report.analysis.seller_facts
  const flags = [...(report.quality.flags ?? [])]
  if (report.analysis_status !== "review_required") return { status: "failed" as const, reason: "The analysis status is not review_required.", flags }
  if (report.test_mode !== true || report.source !== "manual_test") return { status: "failed" as const, reason: "The sample run is not marked as a manual test.", flags }
  if (!includesFact(facts.property_address?.value, "123 Sample Street, Philadelphia")) return { status: "failed" as const, reason: "The property address was not supported.", flags }
  if (!includesFact(facts.asking_price?.value, "185,000") && !includesFact(facts.asking_price?.value, "$185,000")) return { status: "failed" as const, reason: "The asking price was not supported.", flags }
  if (!includesFact(facts.seller_motivation?.value, "Florida") && !includesFact(facts.seller_motivation?.value, "relocat")) return { status: "failed" as const, reason: "The seller motivation was not supported.", flags }
  if (!includesFact(facts.follow_up_commitment?.value, "Friday")) return { status: "failed" as const, reason: "The Friday follow-up was not supported.", flags }
  if (relocationAsDeadline(facts.selling_timeline?.value)) {
    flags.push("relocation_not_a_confirmed_deadline")
    return { status: "partial" as const, reason: "The relocation timing was treated as a confirmed selling deadline.", flags }
  }
  if (facts.selling_timeline?.value && /30 days/i.test(facts.selling_timeline.value)) flags.push("relocation_timing_requires_review")
  if (flags.some((flag) => flag.startsWith("unverified_"))) {
    return { status: "partial" as const, reason: "Some returned facts lacked matching transcript evidence.", flags }
  }
  return { status: "passed" as const, reason: "Supported sample facts matched. Evidence is a text match, not proof of factual accuracy.", flags }
}

export function classifyOptOut(report: AnalysisReport, transcript: string) {
  const explicit = /do not call|don't call|stop calling|do not contact/i.test(transcript)
  if (!explicit) return { status: "partial" as const, reason: "The transcript does not contain an explicit opt-out phrase for this check." }
  if (report.analysis.contact_opt_out !== "explicit") {
    return { status: "failed" as const, reason: "An explicit opt-out was not recorded." }
  }
  if (!report.analysis.opt_out_evidence || !transcript.includes(report.analysis.opt_out_evidence)) {
    return { status: "failed" as const, reason: "The opt-out evidence is missing or unsupported." }
  }
  return { status: "passed" as const, reason: "The explicit opt-out was recorded with transcript evidence. Human review is still required." }
}

export function displayFact(fact: Fact | undefined) {
  if (!fact || fact.value == null) return "Not stated"
  return fact.value
}
