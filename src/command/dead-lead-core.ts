export const REQUIRED_FIELDS = [
  "lead_id",
  "status",
  "contact_permission",
  "do_not_contact",
  "opted_out",
  "last_contact_date",
  "next_followup_date",
  "seller_interest",
  "callback_requested",
  "previous_note",
] as const

export type RequiredField = (typeof REQUIRED_FIELDS)[number]
export type ColumnMapping = Record<RequiredField, string>
export type RawRow = Record<string, unknown>

export const MAX_LEADS = 500
export const SAMPLE_AS_OF_DATE = "2026-12-18"
export const EXPECTED_COUNTS = {
  reviewed: 24,
  eligible: 8,
  excluded: 16,
  high_priority: 4,
  medium_priority: 3,
  low_priority: 1,
  evidence_matched: 8,
  ai_missing_or_invalid: 0,
} as const

export type NormalizedLead = {
  lead_id: string | null
  status: unknown
  contact_permission: unknown
  do_not_contact: unknown
  opted_out: unknown
  last_contact_date: unknown
  next_followup_date?: unknown
  seller_interest: unknown
  callback_requested: unknown
  previous_note: unknown
}

export type ReviewLead = {
  rank: number
  lead_id: string
  priority: string
  score: number
  score_breakdown: Record<string, number>
  days_inactive: number
  next_followup_date: string | null
  status: string
  ai_status: string
  summary: string | null
  evidence: string | null
  follow_up_draft: string | null
  flags: string[]
}

export type DeadLeadReport = {
  schema_version: string
  request_id: string
  report_type: string
  source: string
  as_of_date: string
  generated_at: string
  status: string
  counts: Record<string, number>
  demo_filter_test: string | null
  excluded_reason_counts: Record<string, number>
  review_queue: ReviewLead[]
  excluded_records: { record_index: number; lead_id: string | null; reason: string }[]
  quality: {
    flags: string[]
    human_review_required: boolean
    automatic_outreach_allowed: boolean
    automatic_crm_update_allowed: boolean
  }
}

const BLOCKED_COLUMN = /(phone|mobile|email|e-mail|address|ssn|first.?name|last.?name|full.?name)/i

export function defaultMapping(headers: string[]): ColumnMapping {
  const mapping = {} as ColumnMapping
  for (const field of REQUIRED_FIELDS) {
    mapping[field] = headers.find((header) => header.trim().toLowerCase() === field) ?? ""
  }
  return mapping
}

export function blockedColumns(headers: string[]) {
  return headers.filter((header) => BLOCKED_COLUMN.test(header))
}

export function parseCsv(text: string): { headers: string[]; rows: RawRow[] } {
  const records: string[][] = []
  let current = ""
  let row: string[] = []
  let quoted = false
  const source = text.replace(/^\uFEFF/, "")
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    const next = source[index + 1]
    if (quoted) {
      if (char === '"' && next === '"') {
        current += '"'
        index += 1
      } else if (char === '"') {
        quoted = false
      } else {
        current += char
      }
      continue
    }
    if (char === '"') {
      quoted = true
      continue
    }
    if (char === ",") {
      row.push(current)
      current = ""
      continue
    }
    if (char === "\n") {
      row.push(current)
      records.push(row)
      row = []
      current = ""
      continue
    }
    if (char !== "\r") current += char
  }
  if (current.length > 0 || row.length > 0) {
    row.push(current)
    records.push(row)
  }
  const headers = (records.shift() ?? []).map((header) => header.trim())
  if (headers.length === 0 || headers.every((header) => !header)) {
    throw new Error("The file has no column headers.")
  }
  const rows = records
    .filter((record) => record.some((cell) => cell.trim() !== ""))
    .map((record) => {
      const item: RawRow = {}
      headers.forEach((header, index) => {
        item[header] = record[index] ?? ""
      })
      return item
    })
  return { headers, rows }
}

export function parseJsonLeads(text: string): { headers: string[]; rows: RawRow[] } {
  const parsed = JSON.parse(text) as unknown
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { leads?: unknown }).leads)
      ? (parsed as { leads: unknown[] }).leads
      : null
  if (!list) throw new Error("JSON must be an array of leads or an object with a leads array.")
  if (!list.every((row) => row && typeof row === "object" && !Array.isArray(row))) {
    throw new Error("Every JSON lead must be an object.")
  }
  const rows = list as RawRow[]
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  return { headers, rows }
}

export function normalizeDate(value: unknown): unknown {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10)
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const excelEpoch = Date.UTC(1899, 11, 30)
    const converted = new Date(excelEpoch + Math.round(value) * 86400000)
    return converted.toISOString().slice(0, 10)
  }
  if (typeof value !== "string") return value ?? null
  const trimmed = value.trim()
  if (!trimmed) return ""
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed
  const us = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (us) {
    const month = us[1].padStart(2, "0")
    const day = us[2].padStart(2, "0")
    return `${us[3]}-${month}-${day}`
  }
  return trimmed
}

export function normalizeBoolean(value: unknown): unknown {
  if (typeof value === "boolean") return value
  if (typeof value !== "string") return value ?? null
  const trimmed = value.trim().toLowerCase()
  if (trimmed === "") return null
  if (trimmed === "true") return true
  if (trimmed === "false") return false
  return value.trim()
}

function textOrNull(value: unknown) {
  if (value == null) return null
  if (typeof value !== "string") return value
  const trimmed = value.trim()
  return trimmed === "" ? null : trimmed
}

export function normalizeLead(row: RawRow, mapping: ColumnMapping): NormalizedLead {
  const read = (field: RequiredField) => {
    const column = mapping[field]
    if (!column || !Object.hasOwn(row, column)) return { present: false, value: undefined }
    return { present: true, value: row[column] }
  }
  const leadId = read("lead_id")
  const followup = read("next_followup_date")
  const lead: NormalizedLead = {
    lead_id: leadId.value == null || leadId.value === "" ? null : String(leadId.value).trim() || null,
    status: textOrNull(read("status").value),
    contact_permission: textOrNull(read("contact_permission").value),
    do_not_contact: normalizeBoolean(read("do_not_contact").present ? read("do_not_contact").value : null),
    opted_out: normalizeBoolean(read("opted_out").present ? read("opted_out").value : null),
    last_contact_date: normalizeDate(read("last_contact_date").value),
    seller_interest: textOrNull(read("seller_interest").value),
    callback_requested: normalizeBoolean(read("callback_requested").present ? read("callback_requested").value : null),
    previous_note: typeof read("previous_note").value === "string" ? read("previous_note").value : read("previous_note").value == null ? "" : String(read("previous_note").value),
  }
  if (!followup.present) return lead
  const raw = followup.value
  if (raw == null || (typeof raw === "string" && raw.trim() === "")) {
    lead.next_followup_date = null
    return lead
  }
  lead.next_followup_date = normalizeDate(raw)
  return lead
}

export function normalizeLeads(rows: RawRow[], mapping: ColumnMapping) {
  return rows.map((row) => normalizeLead(row, mapping))
}

export function duplicateLeadIds(leads: NormalizedLead[]) {
  const counts = new Map<string, number>()
  for (const lead of leads) {
    if (!lead.lead_id) continue
    counts.set(lead.lead_id, (counts.get(lead.lead_id) ?? 0) + 1)
  }
  return [...counts.entries()].filter(([, count]) => count > 1).map(([id]) => id)
}

export function todayInTimeZone(timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
}

function day(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const time = Date.parse(`${value}T00:00:00Z`)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : null
}

export function rankLeads(leads: NormalizedLead[], asOfDate: string) {
  const ref = day(asOfDate)
  if (ref == null) throw new Error("Invalid as_of_date")
  const ids = new Map<string, number>()
  for (const lead of leads) {
    if (lead.lead_id) ids.set(lead.lead_id, (ids.get(lead.lead_id) ?? 0) + 1)
  }
  const eligible: { lead_id: string; score: number; priority: string }[] = []
  const excluded: { lead_id: string | null; reason: string }[] = []
  for (const lead of leads) {
    const id = lead.lead_id
    const reject = (reason: string) => excluded.push({ lead_id: id, reason })
    if (!id) {
      reject("missing_lead_id")
      continue
    }
    if ((ids.get(id) ?? 0) > 1) {
      reject("duplicate_lead_id")
      continue
    }
    if (lead.do_not_contact !== false || lead.opted_out !== false) {
      reject("contact_restricted_or_unknown")
      continue
    }
    if (lead.contact_permission !== "approved") {
      reject("contact_permission_not_approved")
      continue
    }
    if (lead.status !== "inactive") {
      reject("not_inactive")
      continue
    }
    if (lead.seller_interest === "not_interested") {
      reject("seller_not_interested")
      continue
    }
    if (!["interested", "considering", "unknown"].includes(String(lead.seller_interest)) || typeof lead.callback_requested !== "boolean") {
      reject("invalid_lead_metadata")
      continue
    }
    const last = day(lead.last_contact_date)
    if (last == null || last > ref) {
      reject("invalid_last_contact")
      continue
    }
    const age = (ref - last) / 86400000
    if (age < 30) {
      reject("recent_activity")
      continue
    }
    if (!Object.hasOwn(lead, "next_followup_date")) {
      reject("invalid_followup_date")
      continue
    }
    const next = lead.next_followup_date === null ? null : day(lead.next_followup_date)
    if (lead.next_followup_date !== null && next == null) {
      reject("invalid_followup_date")
      continue
    }
    if (next != null && next > ref) {
      reject("followup_not_due")
      continue
    }
    if (typeof lead.previous_note !== "string" || !lead.previous_note.trim() || lead.previous_note.length > 4000) {
      reject("missing_or_invalid_note")
      continue
    }
    const score =
      (lead.seller_interest === "interested" ? 35 : lead.seller_interest === "considering" ? 20 : 0) +
      (next != null ? 30 : 0) +
      (age >= 90 ? 20 : 10) +
      (lead.callback_requested ? 15 : 0)
    eligible.push({ lead_id: id, score, priority: score >= 75 ? "high" : score >= 45 ? "medium" : "low" })
  }
  eligible.sort((left, right) => right.score - left.score || left.lead_id.localeCompare(right.lead_id))
  return {
    reviewed: leads.length,
    eligible: eligible.length,
    excluded: excluded.length,
    high_priority: eligible.filter((lead) => lead.priority === "high").length,
    medium_priority: eligible.filter((lead) => lead.priority === "medium").length,
    low_priority: eligible.filter((lead) => lead.priority === "low").length,
    ai_candidates: Math.min(eligible.length, 8),
    excluded_records: excluded,
  }
}

export function validateReport(value: unknown, requestId: string): { ok: true; report: DeadLeadReport } | { ok: false; error: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, error: "The workflow did not return a JSON report." }
  const report = value as DeadLeadReport
  if (report.schema_version !== "1.0") return { ok: false, error: "The report schema version is not 1.0." }
  if (report.request_id !== requestId) return { ok: false, error: "The report request ID does not match this run." }
  if (report.report_type !== "dead_lead_reactivation") return { ok: false, error: "The report type is not dead_lead_reactivation." }
  if (!report.counts || typeof report.counts !== "object") return { ok: false, error: "The report is missing counts." }
  if (!Array.isArray(report.review_queue) || !Array.isArray(report.excluded_records)) return { ok: false, error: "The report is missing review or exclusion tables." }
  if (report.quality?.human_review_required !== true) return { ok: false, error: "The report does not keep human review required." }
  if (report.quality?.automatic_outreach_allowed !== false || report.quality?.automatic_crm_update_allowed !== false) {
    return { ok: false, error: "The report does not keep outreach and CRM updates blocked." }
  }
  return { ok: true, report }
}

export function countsMatchExpected(counts: Record<string, number>) {
  return (Object.keys(EXPECTED_COUNTS) as (keyof typeof EXPECTED_COUNTS)[]).every((key) => counts[key] === EXPECTED_COUNTS[key])
}

export function classifyRun(report: DeadLeadReport, scenario: "demo" | "sample" | "custom") {
  if (report.status === "partial_review_required") return "partial" as const
  if (report.status === "no_eligible_leads") return scenario === "custom" ? "passed" as const : "failed" as const
  if (report.status !== "review_required") return "failed" as const
  if (scenario === "demo" && report.demo_filter_test !== "passed") return "failed" as const
  if ((scenario === "demo" || scenario === "sample") && !countsMatchExpected(report.counts)) return "failed" as const
  if (report.counts.ai_missing_or_invalid !== 0) return "partial" as const
  return "passed" as const
}
