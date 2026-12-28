import { completeLead } from "./lead-model.ts"
import type { Lead } from "./types.ts"

export const LEAD_ENRICHMENT_SCHEMA = "2.1"
export const MAX_FILE_BYTES = 2 * 1024 * 1024
export const NORMALIZE_ROW_LIMIT = 200
export const ENRICH_ROW_LIMIT = 10
export const WEBHOOK_PATH = "/webhook/reva-real-estate-leads/v2"
export const WEBHOOK_TEST_PATH = "/webhook-test/reva-real-estate-leads/v2"

export type EnrichmentMode = "normalize_only" | "enrich"
export type ReviewDecision = "pending" | "approved" | "rejected" | "revision_requested"
export type RawFields = Record<string, unknown>

export type SheetInput = {
  name: string
  rows: RawFields[]
  rowNumbers?: number[]
}

export type EnrichmentFinding = {
  field: string
  value: string
  evidence: string
  source_url: string
  scope: string
  verification: string
}

export type EnrichmentRow = {
  row_id: string
  sheet: string
  row_number: number
  lead: {
    lead_id: string
    lead_type: string
    lead_source: string
    crm_status: string
    property_address: string
    property_city: string
    property_state: string
    property_zip: string
    mailing_address: string
    office_address: string
    last_contact_date: string
    next_follow_up_date: string
    assigned_agent: string
    notes: string
    contact_permission: string
    permission_state: "restricted" | "source_indicates_permission" | "unknown"
  }
  source_fields: RawFields
  original: { name: string; company: string; emails: string[]; phones: string[]; address: string; website: string }
  business_domain: string | null
  domain_basis: string | null
  business_research_eligible: boolean
  status: string
  findings: EnrichmentFinding[]
  candidate_urls: string[]
  flags: string[]
  duplicates: { match_type: string; other_row_ids: string[] }[]
  search_performed: boolean
  proposed_updates: {
    company_contact_candidates: Array<EnrichmentFinding & { action: string }>
    overwrite_existing: false
    requires_human_approval: true
  }
  quality_flags: string[]
  review: { decision: ReviewDecision; comment: string; actorRole: string | null; at: string | null }
  handoff: { leadManagement: boolean; deadLead: boolean; motivatedSeller: boolean; outreachAllowed: false }
}

export type EnrichmentReport = {
  ok: boolean
  schema_version: string
  request_id: string
  execution_id: string
  mode: EnrichmentMode
  status: "normalized" | "review_required" | "partial_or_failed"
  counts: Record<string, number>
  results: EnrichmentRow[]
  output_file: { file_name: string; mime_type: string; encoding: "base64"; content_base64: string }
  human_review_required: true
  no_outreach_performed: true
}

const BLOCKED_DOMAINS = [
  "gmail.com", "googlemail.com", "yahoo.com", "outlook.com", "hotmail.com", "live.com", "aol.com", "icloud.com",
  "proton.me", "protonmail.com", "mail.com", "gmx.com", "facebook.com", "linkedin.com", "instagram.com", "x.com",
  "twitter.com", "tiktok.com", "whitepages.com", "spokeo.com", "beenverified.com", "truepeoplesearch.com",
  "fastpeoplesearch.com", "peoplefinders.com", "intelius.com", "radaris.com", "zoominfo.com", "rocketreach.co",
]

const EMAIL_PATTERN = /[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+/gi

function text(value: unknown) {
  return value !== null && typeof value !== "object" ? String(value ?? "").trim().replace(/[\x00-\x1F\x7F]/g, " ") : ""
}

function keyName(value: unknown) {
  return text(value).toLowerCase().replace(/[^a-z0-9]/g, "")
}

function unique(values: string[]) {
  return [...new Set(values.filter(Boolean))]
}

function domainOf(value: unknown) {
  const host = text(value).toLowerCase().replace(/^https?:\/\//, "").split(/[/?#]/)[0]?.replace(/^www\./, "") ?? ""
  if (!/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) return null
  if (BLOCKED_DOMAINS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) return null
  return host
}

function companyTokens(company: string) {
  return company.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length >= 3 && !["inc", "llc", "the", "and", "real", "estate", "company", "group", "corp"].includes(token))
}

export function domainMatchesCompany(domain: string, company: string) {
  const host = domain.split(".")[0] ?? ""
  const tokens = companyTokens(company)
  if (!tokens.length) return false
  return tokens.some((token) => host.includes(token) || token.includes(host))
}

export function classifyDnc(fields: Record<string, string>) {
  const values = Object.entries(fields)
  const dncKeys = values.filter(([name]) => /^(dnc|donotcontact|donotcall|donotemail|optout|optedout|unsubscribed|restricted)$/.test(name) || name.includes("donotcontact") || name.includes("donotcall"))
  const consent = fields.contactpermission || fields.consent || fields.outreachconsent || fields.permission || ""
  const notes = `${fields.notes || ""} ${fields.leadnotes || ""} ${fields.remarks || ""} ${consent}`
  const explicitTokens = ["true", "yes", "1", "y", "dnc", "optedout", "on", "restricted", "blocked", "donotcontact", "donotcall", "donotemail", "unsubscribed"]
  const explicitConsent = ["denied", "blocked", "restricted", "notapproved", "optedout", "revoked", "unsubscribed", "donotcontact", "donotcall"]
  const explicit = dncKeys.some(([, value]) => explicitTokens.includes(keyName(value)) || /\b(do not contact|do not call|do not email|dnc|opt(?:ed)? out|unsubscribe)\b/i.test(value))
    || explicitConsent.includes(keyName(consent))
    || /\b(do not contact|do not call|do not email|dnc|opt(?:ed)? out)\b/i.test(notes)
  const ambiguous = !explicit && (
    dncKeys.some(([, value]) => value && !["false", "no", "0", "n", ""].includes(keyName(value)))
    || /\b(do not contact\?|maybe dnc|dnc\?|please stop\?)\b/i.test(notes)
  )
  return { explicit, ambiguous }
}

export function parseCsv(content: string) {
  const textValue = content.replace(/^\uFEFF/, "")
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let index = 0; index < textValue.length; index += 1) {
    const char = textValue[index]
    if (quoted) {
      if (char === "\"") {
        if (textValue[index + 1] === "\"") {
          cell += "\""
          index += 1
        } else quoted = false
      } else cell += char
      continue
    }
    if (char === "\"") {
      quoted = true
      continue
    }
    if (char === ",") {
      row.push(cell)
      cell = ""
      continue
    }
    if (char === "\r" || char === "\n") {
      if (char === "\r" && textValue[index + 1] === "\n") index += 1
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
      continue
    }
    cell += char
  }
  if (quoted) throw new Error("The CSV file has an unclosed quote.")
  if (cell.length || row.length) {
    row.push(cell)
    rows.push(row)
  }
  if (rows.length < 2) throw new Error("The CSV file has no data rows.")
  const headers = rows[0]!.map((header) => header.trim())
  if (!headers.length || headers.some((header) => !header) || new Set(headers.map((header) => keyName(header))).size !== headers.length) {
    throw new Error("The CSV headers are missing or duplicated.")
  }
  const records = rows.slice(1).flatMap((values, index) => {
    if (values.every((value) => !value.trim())) return []
    if (values.length !== headers.length) throw new Error(`CSV column count mismatch on row ${index + 2}.`)
    return [{ sheet: "CSV", row_number: index + 2, fields: Object.fromEntries(headers.map((header, column) => [header, values[column] ?? ""])) }]
  })
  return { headers, records }
}

export function defaultLeadMapping(headers: string[]) {
  const lookup = (candidates: string[]) => headers.find((header) => candidates.includes(keyName(header))) ?? ""
  return {
    lead_id: lookup(["leadid", "crmid", "recordid", "id", "contactid"]),
    lead_type: lookup(["leadtype", "contacttype", "leadcategory", "role", "type"]),
    name: lookup(["name", "fullname", "contactname", "ownername", "sellername"]),
    first_name: lookup(["firstname", "first"]),
    last_name: lookup(["lastname", "last"]),
    company: lookup(["company", "companyname", "business", "businessname", "organization"]),
    email: lookup(["email", "emailaddress", "contactemail", "businessemail"]),
    phone: lookup(["phone", "phonenumber", "telephone", "businessphone", "mobile"]),
    property_address: lookup(["propertyaddress", "address", "streetaddress"]),
    website: lookup(["website", "companywebsite", "businesswebsite", "domain"]),
    contact_permission: lookup(["contactpermission", "consent", "permission"]),
    dnc: lookup(["dnc", "donotcontact", "donotcall"]),
  }
}

export function applyMapping(fields: RawFields, mapping: Record<string, string>) {
  const next = { ...fields }
  for (const [canonical, column] of Object.entries(mapping)) {
    if (column && fields[column] !== undefined && next[canonical] === undefined) next[canonical] = fields[column]
  }
  return next
}

function fieldMap(fields: RawFields) {
  const mapped: Record<string, string> = Object.create(null)
  for (const [name, value] of Object.entries(fields)) {
    const key = keyName(name)
    if (key && mapped[key] === undefined) mapped[key] = text(value).slice(0, 3000)
  }
  return mapped
}

function get(fields: Record<string, string>, ...names: string[]) {
  return names.map((name) => fields[keyName(name)] || "").find(Boolean) || ""
}

function combine(fields: Record<string, string>, ...names: string[]) {
  return names.map((name) => fields[keyName(name)] || "").filter(Boolean).join("; ")
}

export function normalizeSheets(sheets: SheetInput[], mode: EnrichmentMode, mapping?: Record<string, string>) {
  const limit = mode === "normalize_only" ? NORMALIZE_ROW_LIMIT : ENRICH_ROW_LIMIT
  const sourceRows = sheets.flatMap((sheet) => sheet.rows.map((fields, index) => ({
    sheet: sheet.name,
    row_number: sheet.rowNumbers?.[index] ?? index + 2,
    fields: mapping ? applyMapping(fields, mapping) : fields,
  })))
  if (!sourceRows.length) throw new Error("The lead list is empty.")
  if (sourceRows.length > limit) throw new Error(mode === "normalize_only" ? "Normalize Only accepts at most 200 records." : "Business Contact Enrichment accepts at most 10 records.")

  const rows: EnrichmentRow[] = sourceRows.map((record, index) => {
    const fields = fieldMap(record.fields)
    const rawEmail = combine(fields, "email", "email address", "contact email", "seller email", "owner email", "business email", "work email", "email 1", "email 2", "email 3", "emails")
    const emails = unique((rawEmail.match(EMAIL_PATTERN) || []).map((value) => value.toLowerCase()))
    const rawPhones = combine(fields, "phone", "phone number", "telephone", "seller phone", "owner phone", "business phone", "office phone", "mobile", "cell phone", "phone 1", "phone 2", "phone 3", "phones")
    const phoneKey = (value: string) => {
      const digits = value.replace(/\D/g, "")
      return digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits
    }
    const phones = unique(rawPhones.split(/[;|,]/).map((value) => value.trim()).filter((value) => phoneKey(value).length >= 7 && phoneKey(value).length <= 15))
    const name = get(fields, "name", "full name", "contact name", "owner name", "seller name") || [get(fields, "first name", "first"), get(fields, "last name", "last")].filter(Boolean).join(" ")
    const company = get(fields, "company", "company name", "business", "business name", "organization", "brokerage", "employer")
    const street = get(fields, "property address", "property street", "property street address", "subject property", "property location")
    const property = street || get(fields, "address", "street address", "street")
    const website = get(fields, "website", "company website", "business website", "domain", "business domain")
    const explicitDomain = domainOf(website)
    const emailDomains = unique(emails.map((email) => domainOf(email.split("@").pop()) || ""))
    const inferred = emailDomains.length === 1 && company ? emailDomains[0] : null
    const type = get(fields, "lead type", "contact type", "lead category", "role", "type")
    const privateRole = /\b(seller|buyer|homeowner|home owner|property owner|tenant|renter|resident|individual|household)\b/i.test(type)
    const professional = !privateRole && /\b(broker|brokerage|realtor|real estate agent|property manager|property management|title company|lender|contractor|business|company|vendor|wholesaler|investment firm|corporate investor)\b/i.test(type)
    const consent = get(fields, "contact permission", "consent", "outreach consent", "permission")
    const dnc = classifyDnc(fields)
    const permission_state = dnc.explicit ? "restricted" : ["approved", "yes", "true", "granted", "consented", "optedin", "1"].includes(keyName(consent)) ? "source_indicates_permission" : "unknown"
    let business_domain: string | null = null
    let domain_basis: string | null = null
    const flags: string[] = []
    if (professional && explicitDomain && company && domainMatchesCompany(explicitDomain, company)) {
      business_domain = explicitDomain
      domain_basis = "source_website"
    } else if (professional && explicitDomain && company && !domainMatchesCompany(explicitDomain, company)) {
      flags.push("website_company_mismatch")
    } else if (professional && inferred && company && domainMatchesCompany(inferred, company)) {
      business_domain = inferred
      domain_basis = "source_work_email_and_company"
    } else if (professional && inferred) {
      flags.push("inferred_domain_not_identity_verified")
    }
    if (!name && !company) flags.push("missing_contact_name_or_company")
    if (!emails.length) flags.push(rawEmail ? "invalid_email" : "missing_email")
    if (!phones.length) flags.push(rawPhones ? "invalid_phone" : "missing_phone")
    if (!property) flags.push("missing_property_address")
    if (!get(fields, "lead id", "crm id", "record id", "id", "contact id")) flags.push("missing_crm_lead_id")
    if (permission_state === "unknown") flags.push("contact_permission_unknown_no_outreach")
    if (dnc.explicit) flags.push("contact_restricted_no_search")
    if (dnc.ambiguous) flags.push("dnc_ambiguous_review")
    if (!professional) flags.push("individual_or_unspecified_lead_source_only")
    if (professional && !business_domain) flags.push("no_confirmed_business_domain")
    const status = dnc.explicit ? "restricted" : dnc.ambiguous ? "needs_review" : "normalized"
    return {
      row_id: `row-${index + 1}`,
      sheet: record.sheet,
      row_number: record.row_number,
      lead: {
        lead_id: get(fields, "lead id", "crm id", "record id", "id", "contact id"),
        lead_type: type,
        lead_source: get(fields, "lead source", "source", "marketing source", "campaign"),
        crm_status: get(fields, "lead status", "crm status", "pipeline stage", "status", "stage"),
        property_address: property,
        property_city: get(fields, "property city", "city"),
        property_state: get(fields, "property state", "state"),
        property_zip: get(fields, "property zip", "property zip code", "property postal code", "zip", "postal code"),
        mailing_address: get(fields, "mailing address", "owner mailing address", "mail address"),
        office_address: get(fields, "office address", "business address", "company address"),
        last_contact_date: get(fields, "last contact date", "last contacted", "last contact", "last activity"),
        next_follow_up_date: get(fields, "next follow up date", "follow up date", "next follow up", "next action date", "deadline"),
        assigned_agent: get(fields, "assigned agent", "assigned to", "agent", "owner assigned", "lead owner"),
        notes: get(fields, "notes", "lead notes", "remarks"),
        contact_permission: consent,
        permission_state,
      },
      source_fields: record.fields,
      original: { name, company, emails, phones, address: get(fields, "address", "street address") || property, website },
      business_domain,
      domain_basis,
      business_research_eligible: professional && Boolean(company) && !dnc.explicit && !dnc.ambiguous,
      status,
      findings: [],
      candidate_urls: [],
      flags,
      duplicates: [],
      search_performed: false,
      proposed_updates: { company_contact_candidates: [], overwrite_existing: false, requires_human_approval: true },
      quality_flags: [],
      review: { decision: "pending", comment: "", actorRole: null, at: null },
      handoff: { leadManagement: false, deadLead: false, motivatedSeller: false, outreachAllowed: false },
    } satisfies EnrichmentRow
  })

  const groups = new Map<string, { kind: string; rows: string[] }>()
  const index = (row: EnrichmentRow, kind: string, value: string) => {
    if (!value) return
    const key = `${kind}:${value}`
    const group = groups.get(key) ?? { kind, rows: [] }
    if (!group.rows.includes(row.row_id)) group.rows.push(row.row_id)
    groups.set(key, group)
  }
  const normalizedAddress = (value: string) => text(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
  for (const row of rows) {
    index(row, "lead_id", row.lead.lead_id.toLowerCase())
    for (const email of row.original.emails) index(row, "email", email)
    for (const phone of row.original.phones) {
      let digits = phone.replace(/\D/g, "")
      if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1)
      index(row, "phone", digits)
    }
    if (row.lead.property_address && (row.lead.property_zip || (row.lead.property_city && row.lead.property_state))) {
      index(row, "property", [row.lead.property_address, row.lead.property_city, row.lead.property_state, row.lead.property_zip].map(normalizedAddress).join("|"))
    }
  }
  const byId = new Map(rows.map((row) => [row.row_id, row]))
  for (const group of groups.values()) {
    if (group.rows.length < 2) continue
    for (const id of group.rows) {
      const row = byId.get(id)
      if (!row) continue
      row.duplicates.push({ match_type: group.kind, other_row_ids: group.rows.filter((other) => other !== id) })
      row.flags.push(group.kind === "property" ? "shared_property_review_not_same_person" : `possible_duplicate_${group.kind}`)
    }
  }
  for (const row of rows) {
    if (row.status === "restricted") continue
    if (row.duplicates.some((item) => item.match_type !== "property")) row.status = "possible_duplicate_review"
    else if (mode === "enrich" && !row.business_research_eligible) row.status = "source_only_review"
    else if (mode === "enrich" && !row.business_domain) {
      row.status = "needs_review"
      row.flags.push("confirm_official_business_website_before_enrichment")
    }
    row.proposed_updates = {
      company_contact_candidates: row.findings.map((finding) => ({ ...finding, action: "review_before_merge" })),
      overwrite_existing: false,
      requires_human_approval: true,
    }
    row.quality_flags = row.flags.filter((flag) => /^(missing_|invalid_)/.test(flag))
  }
  return rows
}

function csvEscape(value: unknown) {
  let next = String(value ?? "")
  if (/^[\s]*[=+\-@]/.test(next) || /^[\t\r\n]/.test(next)) next = `'${next}`
  return `"${next.replace(/"/g, "\"\"")}"`
}

export function buildCsv(rows: EnrichmentRow[]) {
  const headers = ["row_id", "sheet", "row_number", "lead_id", "status", "permission_state", "original_name", "original_company", "original_emails", "original_phones", "flags"]
  const lines = rows.map((row) => [row.row_id, row.sheet, row.row_number, row.lead.lead_id, row.status, row.lead.permission_state, row.original.name, row.original.company, row.original.emails.join("; "), row.original.phones.join("; "), row.flags.join("; ")].map(csvEscape).join(","))
  return `\uFEFF${headers.map(csvEscape).join(",")}\r\n${lines.join("\r\n")}\r\n`
}

export function reportStatus(rows: EnrichmentRow[], failed: number): EnrichmentReport["status"] {
  if (failed > 0) return "partial_or_failed"
  const unresolved = rows.some((row) => row.status !== "normalized" || row.lead.permission_state !== "source_indicates_permission" || row.duplicates.length > 0 || row.quality_flags.length > 0 || row.flags.includes("dnc_ambiguous_review") || row.flags.includes("website_company_mismatch"))
  return unresolved ? "review_required" : "normalized"
}

export function encodeBase64(value: string) {
  return btoa(unescape(encodeURIComponent(value)))
}

export function decodeBase64(value: string) {
  return decodeURIComponent(escape(atob(value)))
}

export function buildMockReport(requestId: string, mode: EnrichmentMode, rows: EnrichmentRow[], executionId = `mock-${requestId}`): EnrichmentReport {
  const csv = buildCsv(rows)
  const failed = rows.filter((row) => row.status === "research_failed").length
  const count = (status: string) => rows.filter((row) => row.status === status).length
  return {
    ok: failed === 0,
    schema_version: LEAD_ENRICHMENT_SCHEMA,
    request_id: requestId,
    execution_id: executionId,
    mode,
    status: reportStatus(rows, failed),
    counts: {
      reviewed: rows.length,
      possible_duplicate_rows: rows.filter((row) => row.duplicates.length).length,
      source_only: count("source_only_review"),
      possible_duplicate_review: count("possible_duplicate_review"),
      missing_contact_rows: rows.filter((row) => !row.original.emails.length || !row.original.phones.length).length,
      unknown_permission: rows.filter((row) => row.lead.permission_state === "unknown").length,
      normalized: count("normalized"),
      found: count("research_found_review_required"),
      needs_review: count("needs_review"),
      restricted: count("restricted"),
      no_verified_findings: count("no_verified_findings"),
      failed,
      unique_searches: 0,
      findings: rows.reduce((total, row) => total + row.findings.length, 0),
    },
    results: rows,
    output_file: {
      file_name: `reva-real-estate-leads-${requestId}.csv`,
      mime_type: "text/csv; charset=utf-8",
      encoding: "base64",
      content_base64: encodeBase64(csv),
    },
    human_review_required: true,
    no_outreach_performed: true,
  }
}

export function validateEnrichmentReport(value: unknown, requestId: string): { ok: true; report: EnrichmentReport } | { ok: false; error: string } {
  if (!value || typeof value !== "object") return { ok: false, error: "The workflow did not return a JSON report." }
  const report = value as Partial<EnrichmentReport>
  if (report.request_id !== requestId) return { ok: false, error: "The report request ID did not match this run." }
  if (report.schema_version !== "2.0" && report.schema_version !== LEAD_ENRICHMENT_SCHEMA) return { ok: false, error: "The report schema version is not supported." }
  if (!["normalized", "review_required", "partial_or_failed"].includes(String(report.status))) return { ok: false, error: "The report status is missing or unsupported." }
  if (!Array.isArray(report.results)) return { ok: false, error: "The report is missing result rows." }
  if (!report.output_file || report.output_file.encoding !== "base64" || typeof report.output_file.content_base64 !== "string") {
    return { ok: false, error: "The report is missing the downloadable CSV." }
  }
  if (report.human_review_required !== true || report.no_outreach_performed !== true) {
    return { ok: false, error: "The report did not preserve the human-review and no-outreach gates." }
  }
  if (report.status === "normalized" && report.results.some((row) => row.status === "restricted" || row.lead?.permission_state === "restricted")) {
    return { ok: false, error: "The report marked restricted records as fully normalized." }
  }
  return { ok: true, report: report as EnrichmentReport }
}

export function decodeCsv(report: EnrichmentReport) {
  return decodeBase64(report.output_file.content_base64)
}

export function classifyProviderFailure(input: { status?: number; error?: string; timedOut?: boolean }) {
  if (input.timedOut) return "firecrawl_timeout"
  if (input.status === 401 || input.status === 403) return "firecrawl_invalid_credentials"
  if (input.status === 429) return "firecrawl_rate_limited"
  if (input.error) return "firecrawl_request_failed"
  return null
}

export function fingerprint(clientId: string, mode: EnrichmentMode, sheets: SheetInput[]) {
  return `${clientId}|${mode}|${JSON.stringify(sheets.map((sheet) => ({ name: sheet.name, rows: sheet.rows })))}`
}

export function canHandoff(row: EnrichmentRow) {
  return row.review.decision === "approved"
    && row.lead.permission_state === "source_indicates_permission"
    && row.status !== "restricted"
    && !row.flags.includes("contact_restricted_no_search")
}

export type LeadManagementRecord = Lead

function normalizeAddress(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
}

export function appendApprovedLeads(
  existing: Array<Partial<Lead> & Pick<Lead, "id" | "clientId" | "address" | "seller" | "source">>,
  clientId: string,
  runId: string,
  rows: EnrichmentRow[],
) {
  const leads = existing.map((row) => completeLead(row))
  const added: Lead[] = []
  const skipped: { row_id: string; reason: string }[] = []
  const duplicateCandidates: { row_id: string; existingLeadId: string; reason: string }[] = []
  for (const row of rows) {
    if (row.review.decision !== "approved") {
      skipped.push({ row_id: row.row_id, reason: "not_approved" })
      continue
    }
    if (!canHandoff(row)) {
      skipped.push({
        row_id: row.row_id,
        reason: row.lead.permission_state === "restricted" || row.status === "restricted" || row.flags.includes("contact_restricted_no_search")
          ? "restricted_contact"
          : "permission_not_approved",
      })
      continue
    }
    const id = row.lead.lead_id.trim() || `L-ENR-${runId.slice(-8)}-${row.row_id}`
    if (leads.some((lead) => lead.clientId === clientId && lead.id === id)) {
      skipped.push({ row_id: row.row_id, reason: "existing_lead_id" })
      continue
    }
    const address = row.lead.property_address || row.original.address
    const addressMatch = address
      ? leads.find((lead) => lead.clientId === clientId && normalizeAddress(lead.address) === normalizeAddress(address))
      : undefined
    if (addressMatch) {
      duplicateCandidates.push({ row_id: row.row_id, existingLeadId: addressMatch.id, reason: "shared_address_review" })
    }
    const record = completeLead({
      id,
      clientId,
      dealId: "",
      address,
      seller: row.original.name || row.original.company || id,
      source: row.lead.lead_source || "Lead List Enrichment",
      permission: "approved",
      qualified: false,
      stage: "New Lead",
      reviewStatus: addressMatch ? "pending" : "approved",
      provenance: {
        sourceType: "lead-enrichment",
        sourceId: runId,
        originalRecordId: row.row_id,
        importedAt: new Date().toISOString(),
      },
    })
    leads.push(record)
    added.push(record)
  }
  return { leads, added, skipped, duplicateCandidates, outreachAllowed: false as const }
}
