import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"
import { resolveAccess } from "../src/accounts/authorize.ts"
import { seedAccountDirectory } from "../src/accounts/seed.ts"
import { canReviewLeadEnrichment, canUseLeadEnrichment } from "../src/reva-os/lead-enrichment-access.ts"
import {
  appendApprovedLeads,
  buildMockReport,
  canHandoff,
  classifyDnc,
  classifyProviderFailure,
  decodeCsv,
  defaultLeadMapping,
  domainMatchesCompany,
  fingerprint,
  normalizeSheets,
  parseCsv,
  validateEnrichmentReport,
} from "../src/reva-os/lead-enrichment-core.ts"
import { canAccessPage, navigationContextFromAccess } from "../src/accounts/navigation.ts"
import { projectOsState } from "../src/accounts/authorize.ts"
import { migrateOsState } from "../src/reva-os/migrate.ts"
import { seedOsState } from "../src/reva-os/seed.ts"
import { readXlsx, readXlsxSheets } from "../server/xlsx-read.ts"

function bind(directory: ReturnType<typeof seedAccountDirectory>, accountId: string, authUserId: string) {
  const account = directory.accounts.find((row) => row.id === accountId)
  if (!account) throw new Error("missing fixture")
  account.authUserId = authUserId
  directory.bootstrapComplete = true
  return directory
}

function accessFor(accountId: string, authUserId: string) {
  return resolveAccess(authUserId, bind(seedAccountDirectory(), accountId, authUserId))
}

function crc32(buffer: Buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc ^= byte
    for (let i = 0; i < 8; i += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function zipStore(files: Record<string, string>) {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content, "utf8")
    const nameBuf = Buffer.from(name, "utf8")
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    const localFull = Buffer.concat([local, nameBuf, data])
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt32LE(offset, 42)
    locals.push(localFull)
    centrals.push(Buffer.concat([central, nameBuf]))
    offset += localFull.length
  }
  const centralDir = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 8)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(centralDir.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, centralDir, end])
}

function sheetXml(rows: string[][]) {
  return `<?xml version="1.0"?><worksheet><sheetData>${rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, column) => `<c r="${String.fromCharCode(65 + column)}${rowIndex + 1}" t="inlineStr"><is><t>${value}</t></is></c>`).join("")}</row>`).join("")}</sheetData></worksheet>`
}

function workbook() {
  return zipStore({
    "xl/workbook.xml": `<?xml version="1.0"?><workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="PurchRock" sheetId="1" r:id="rId1"/><sheet name="Northline" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0"?><Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>`,
    "xl/worksheets/sheet1.xml": sheetXml([["Lead ID", "Name", "Email"], ["PR-1", "Ada Broker", "ada@purchrock.test"]]),
    "xl/worksheets/sheet2.xml": sheetXml([["Lead ID", "Name", "Email"], ["NL-1", "Nia Owner", "nia@example.test"]]),
  })
}

test("valid CSV parsing preserves headers and row provenance", () => {
  const parsed = parseCsv("Lead ID,Name,Email\nL-1,Ada,ada@broker.test\n")
  assert.equal(parsed.records[0]?.row_number, 2)
  assert.equal(parsed.records[0]?.fields["Lead ID"], "L-1")
})

test("multi-sheet Excel keeps sheet names and row numbers", () => {
  const sheets = readXlsxSheets(workbook())
  assert.deepEqual(sheets.map((sheet) => sheet.name), ["PurchRock", "Northline"])
  assert.equal(sheets[0]?.rowNumbers[0], 2)
  assert.equal(sheets[1]?.rows[0]?.["Lead ID"], "NL-1")
  assert.equal(readXlsx(workbook()).rows[0]?.["Lead ID"], "PR-1")
})

test("invalid files and row limits are rejected", () => {
  assert.throws(() => parseCsv("Lead ID,Name\n"), /no data rows/)
  const rows = Array.from({ length: 11 }, (_, index) => ({ "Lead ID": `L-${index}`, "Lead Type": "broker", Company: "PurchRock Realty", Website: "https://purchrockrealty.test" }))
  assert.throws(() => normalizeSheets([{ name: "CSV", rows }], "enrich"), /at most 10/)
})

test("duplicate lead IDs, emails, phones, and shared addresses are flagged without merging", () => {
  const rows = normalizeSheets([{
    name: "CSV",
    rows: [
      { "Lead ID": "DUP-1", Name: "A", Email: "same@broker.test", Phone: "5551112222", "Property Address": "10 Main", "Property City": "Austin", "Property State": "TX", "Lead Type": "seller" },
      { "Lead ID": "DUP-1", Name: "B", Email: "same@broker.test", Phone: "5551112222", "Property Address": "10 Main", "Property City": "Austin", "Property State": "TX", "Lead Type": "seller" },
    ],
  }], "normalize_only")
  assert.equal(rows[0]?.duplicates.some((item) => item.match_type === "lead_id"), true)
  assert.equal(rows[0]?.duplicates.some((item) => item.match_type === "email"), true)
  assert.equal(rows[0]?.duplicates.some((item) => item.match_type === "phone"), true)
  assert.equal(rows[0]?.flags.includes("shared_property_review_not_same_person"), true)
  assert.equal(rows[0]?.status, "possible_duplicate_review")
})

test("missing contacts, explicit DNC, and ambiguous DNC stay reviewable", () => {
  assert.equal(classifyDnc({ dnc: "Do Not Contact" }).explicit, true)
  assert.equal(classifyDnc({ dnc: "maybe" }).ambiguous, true)
  const rows = normalizeSheets([{
    name: "CSV",
    rows: [
      { "Lead ID": "M-1", Name: "Missing", "Lead Type": "seller" },
      { "Lead ID": "D-1", Name: "Blocked", DNC: "yes", "Contact Permission": "approved", Email: "a@x.test", Phone: "5551113333", "Lead Type": "broker", Company: "Acme Realty" },
      { "Lead ID": "A-1", Name: "Unclear", DNC: "maybe", Email: "b@x.test", Phone: "5551114444", "Lead Type": "broker", Company: "Acme Realty" },
    ],
  }], "normalize_only")
  assert.equal(rows[0]?.flags.includes("missing_email"), true)
  assert.equal(rows[1]?.status, "restricted")
  assert.equal(rows[2]?.flags.includes("dnc_ambiguous_review"), true)
  const report = buildMockReport("req-dnc", "normalize_only", rows)
  assert.equal(report.status, "review_required")
  assert.equal(validateEnrichmentReport({ ...report, status: "normalized" }, "req-dnc").ok, false)
})

test("business identity is required and private homeowners are not research eligible", () => {
  assert.equal(domainMatchesCompany("purchrockrealty.test", "PurchRock Realty"), true)
  assert.equal(domainMatchesCompany("unrelated-site.test", "PurchRock Realty"), false)
  const rows = normalizeSheets([{
    name: "CSV",
    rows: [
      { "Lead ID": "B-1", "Lead Type": "broker", Company: "PurchRock Realty", Website: "https://purchrockrealty.test", Email: "desk@purchrockrealty.test", Phone: "5551115555", "Contact Permission": "approved" },
      { "Lead ID": "B-2", "Lead Type": "broker", Company: "PurchRock Realty", Website: "https://unrelated-site.test", Email: "desk@purchrockrealty.test", Phone: "5551116666", "Contact Permission": "approved" },
      { "Lead ID": "H-1", "Lead Type": "homeowner", Name: "Private Owner", Email: "owner@gmail.com", Phone: "5551117777", "Property Address": "9 Oak" },
    ],
  }], "enrich")
  assert.equal(rows[0]?.business_domain, "purchrockrealty.test")
  assert.equal(rows[1]?.flags.includes("website_company_mismatch"), true)
  assert.equal(rows[1]?.business_domain, null)
  assert.equal(rows[2]?.business_research_eligible, false)
  assert.equal(rows[2]?.status, "source_only_review")
})

test("provider failures, report validation, and original data are preserved", () => {
  assert.equal(classifyProviderFailure({ status: 401 }), "firecrawl_invalid_credentials")
  assert.equal(classifyProviderFailure({ status: 429 }), "firecrawl_rate_limited")
  assert.equal(classifyProviderFailure({ timedOut: true }), "firecrawl_timeout")
  const rows = normalizeSheets([{ name: "CSV", rows: [{ "Lead ID": "P-1", Name: "Ada", Email: "ada@broker.test", Phone: "5551118888", "Contact Permission": "approved", "Lead Type": "seller", "Property Address": "1 Main" }] }], "normalize_only")
  const report = buildMockReport("req-ok", "normalize_only", rows)
  assert.equal(validateEnrichmentReport(report, "req-ok").ok, true)
  assert.equal(validateEnrichmentReport(report, "other").ok, false)
  assert.equal(decodeCsv(report).includes("ada@broker.test") || decodeCsv(report).includes("Ada"), true)
  assert.equal(report.results[0]?.source_fields.Name, "Ada")
  assert.equal(report.no_outreach_performed, true)
})

test("Super Admin, CSM, VA, and Client enrichment permissions are independent", () => {
  const superAdmin = accessFor("sim-super-admin", "auth-super")
  const csm = accessFor("sim-csm", "auth-csm")
  const va = accessFor("sim-va-pr", "auth-va")
  const client = accessFor("sim-client-pr", "auth-client")
  assert.equal(canUseLeadEnrichment(superAdmin, "purchrock"), null)
  assert.equal(canUseLeadEnrichment(csm, "purchrock"), null)
  assert.equal(canUseLeadEnrichment(va, "purchrock"), null)
  assert.equal(canUseLeadEnrichment(client, "purchrock"), null)
  assert.equal(canUseLeadEnrichment(csm, "northline"), null)
  assert.equal(canUseLeadEnrichment(client, "northline"), "Unauthorized workspace identifier.")
  assert.equal(canUseLeadEnrichment(va, "northline"), "Unauthorized workspace identifier.")
  assert.equal(canReviewLeadEnrichment(superAdmin), true)
  assert.equal(canReviewLeadEnrichment(csm), true)
  assert.equal(canReviewLeadEnrichment(client), true)
  assert.equal(canReviewLeadEnrichment(va), false)
  assert.equal(canAccessPage(navigationContextFromAccess(superAdmin, projectOsState(seedOsState(), superAdmin)), "leads"), true)
  assert.equal(canAccessPage(navigationContextFromAccess(csm, projectOsState(seedOsState(), csm)), "automations"), true)
  assert.equal(canAccessPage(navigationContextFromAccess(va, projectOsState(seedOsState(), va)), "automations"), true)
  assert.equal(canAccessPage(navigationContextFromAccess(client, projectOsState(seedOsState(), client)), "automations"), false)
  assert.equal(canAccessPage(navigationContextFromAccess(client, projectOsState(seedOsState(), client)), "leads"), true)
})

test("workspace membership, review roles, and handoff gates are enforced", () => {
  const client = accessFor("sim-client-pr", "auth-client")
  const va = accessFor("sim-va-pr", "auth-va")
  const northline = accessFor("sim-client-nl", "auth-nl")
  assert.equal(canUseLeadEnrichment(client, "purchrock"), null)
  assert.equal(canUseLeadEnrichment(client, "northline"), "Unauthorized workspace identifier.")
  assert.equal(canUseLeadEnrichment(va, "purchrock"), null)
  assert.equal(canReviewLeadEnrichment(va), false)
  assert.equal(canReviewLeadEnrichment(client), true)
  const suspended = seedAccountDirectory()
  suspended.bootstrapComplete = true
  bind(suspended, "sim-suspended", "auth-suspended")
  assert.equal(canUseLeadEnrichment(resolveAccess("auth-suspended", suspended), "purchrock")?.includes("suspended"), true)
  const rows = normalizeSheets([{ name: "CSV", rows: [{ "Lead ID": "H-2", Name: "Ada", Email: "ada@broker.test", Phone: "5551119999", "Contact Permission": "approved", "Lead Type": "seller", "Property Address": "1 Main" }] }], "normalize_only")
  assert.equal(canHandoff(rows[0]!), false)
  rows[0]!.review.decision = "approved"
  assert.equal(canHandoff(rows[0]!), true)
  rows[0]!.lead.permission_state = "unknown"
  assert.equal(canHandoff(rows[0]!), false)
  assert.equal(fingerprint("purchrock", "normalize_only", [{ name: "CSV", rows: [] }]).startsWith("purchrock|"), true)
  assert.equal(northline.allowedClientIds.includes("purchrock"), false)
})

test("unknown contact permission is not treated as ambiguous DNC", () => {
  assert.equal(classifyDnc({ contactpermission: "Unknown", dnc: "No" }).explicit, false)
  assert.equal(classifyDnc({ contactpermission: "Unknown", dnc: "No" }).ambiguous, false)
  assert.equal(classifyDnc({ dnc: "maybe" }).ambiguous, true)
})

test("the ten-lead sample CSV matches Normalize Only review expectations", () => {
  const parsed = parseCsv(fs.readFileSync("tests/fixtures/REVA_Lead_Enrichment_Sample_10_Leads.csv", "utf8"))
  const mapping = defaultLeadMapping(parsed.headers)
  assert.equal(mapping.first_name, "First Name")
  assert.equal(mapping.last_name, "Last Name")
  assert.equal(mapping.email, "Email")
  assert.equal(mapping.dnc, "Do Not Contact")
  const rows = normalizeSheets([{ name: "CSV", rows: parsed.records.map((record) => record.fields) }], "normalize_only")
  const report = buildMockReport("req-sample-10", "normalize_only", rows)
  const byId = (id: string) => rows.filter((row) => row.lead.lead_id === id)
  assert.equal(rows.length, 10)
  assert.equal(rows.filter((row) => row.status === "normalized").length, 6)
  assert.equal(rows.filter((row) => row.status === "possible_duplicate_review").length, 2)
  assert.equal(rows.filter((row) => row.status === "restricted").length, 2)
  assert.equal(rows.filter((row) => row.quality_flags.length > 0).length, 3)
  assert.equal(rows.filter((row) => ["TEST-008", "TEST-009"].includes(row.lead.lead_id) && row.flags.includes("shared_property_review_not_same_person")).length, 2)
  assert.equal(report.counts.possible_duplicate_rows, 4)
  assert.equal(rows.filter((row) => row.lead.permission_state === "unknown").length, 2)
  assert.equal(byId("TEST-001").every((row) => row.status === "possible_duplicate_review"), true)
  assert.equal(byId("TEST-005")[0]?.status, "restricted")
  assert.equal(byId("TEST-006")[0]?.status, "restricted")
  assert.equal(byId("TEST-007")[0]?.status, "normalized")
  assert.equal(byId("TEST-007")[0]?.flags.includes("invalid_email"), true)
  assert.equal(byId("TEST-007")[0]?.flags.includes("invalid_phone"), true)
  assert.equal(byId("TEST-007")[0]?.flags.includes("dnc_ambiguous_review"), false)
  assert.equal(byId("TEST-008")[0]?.flags.includes("shared_property_review_not_same_person"), true)
  assert.equal(byId("TEST-009")[0]?.flags.includes("shared_property_review_not_same_person"), true)
  assert.equal(report.status, "review_required")
  assert.equal(report.no_outreach_performed, true)
  assert.equal(rows.every((row) => row.handoff.outreachAllowed === false), true)
})

test("duplicate lead-list submissions require an explicit reprocess confirmation in the UI", () => {
  const source = fs.readFileSync("src/reva-os/lead-enrichment.tsx", "utf8")
  const plugin = fs.readFileSync("server/lead-enrichment-plugin.ts", "utf8")
  assert.equal(plugin.includes("reprocess_authorized !== true && findActiveFingerprint(print)"), true)
  assert.equal(source.includes("reprocess_authorized: reprocessAuthorized"), true)
  assert.equal(source.includes("I confirm reprocessing this previously submitted lead list."), true)
  assert.equal(source.includes("needsReprocess && !reprocessAuthorized"), true)
})

test("the versioned workflow keeps V2 and fixes the confirmed defects", () => {
  const original = fs.readFileSync("docs/n8n/REVA_Real_Estate_Lead_List_Enrichment_V2.json", "utf8")
  const next = fs.readFileSync("docs/n8n/REVA_Real_Estate_Lead_List_Enrichment_V2_1.json", "utf8")
  assert.equal(original.includes("query:'+t.company+ real estate business official company website contact'"), true)
  assert.equal(next.includes("query:t.company+' real estate business official company website contact'"), true)
  assert.equal(next.includes("dnc_ambiguous_review"), true)
  assert.equal(next.includes("firecrawl_rate_limited"), true)
  assert.equal(JSON.parse(next).active, false)
  assert.equal(migrateOsState(seedOsState()).automations.some((card) => card.id === "lead-list-enrichment"), true)
})

test("approved handoff adds Lead Management records without overwrite, outreach, or restricted contacts", () => {
  const existing = seedOsState().leads
  const rows = normalizeSheets([{
    name: "CSV",
    rows: [
      { "Lead ID": "SYN-NEW-1", Name: "Synthetic Broker", Email: "new@broker.test", Phone: "5550001111", "Contact Permission": "approved", "Lead Type": "broker", "Property Address": "88 Synthetic Ave, Philadelphia", Company: "PurchRock Realty" },
      { "Lead ID": "L-PR-001", Name: "Taylor Brooks", Email: "taylor@example.test", Phone: "5550002222", "Contact Permission": "approved", "Lead Type": "seller", "Property Address": "18 Fictional Lane, Philadelphia" },
      { "Lead ID": "SYN-DNC-1", Name: "Blocked Contact", Email: "blocked@example.test", Phone: "5550003333", DNC: "yes", "Contact Permission": "approved", "Lead Type": "seller", "Property Address": "12 Restricted Road" },
      { "Lead ID": "SYN-UNK-1", Name: "Unknown Permission", Email: "unknown@example.test", Phone: "5550004444", "Lead Type": "seller", "Property Address": "3 Unknown Street" },
    ],
  }], "normalize_only")
  rows[0]!.review.decision = "approved"
  rows[1]!.review.decision = "approved"
  rows[2]!.review.decision = "approved"
  rows[3]!.review.decision = "approved"
  const result = appendApprovedLeads(existing, "purchrock", "ler-synthetic", rows)
  assert.equal(result.added.length, 1)
  assert.equal(result.added[0]?.id, "SYN-NEW-1")
  assert.equal(result.added[0]?.clientId, "purchrock")
  assert.equal(result.outreachAllowed, false)
  assert.equal(result.leads.find((lead) => lead.id === "L-PR-001")?.seller, "Taylor Brooks")
  assert.equal(result.leads.some((lead) => lead.id === "SYN-DNC-1"), false)
  assert.equal(result.leads.some((lead) => lead.id === "SYN-UNK-1"), false)
  assert.equal(result.skipped.some((row) => row.reason === "existing_lead_id"), true)
  assert.equal(result.skipped.some((row) => row.reason === "existing_address"), false)
  assert.equal(result.skipped.some((row) => row.reason === "restricted_contact"), true)
  assert.equal(result.skipped.some((row) => row.reason === "permission_not_approved"), true)
  const northline = appendApprovedLeads(existing, "northline", "ler-synthetic", rows)
  assert.equal(northline.added.every((lead) => lead.clientId === "northline"), true)
  assert.equal(existing.find((lead) => lead.id === "L-NL-001")?.address, "5 Isolation Way, Columbus")
})
