import { useMemo, useState } from "react"
import { eligibleTaskAssignees } from "@/reva-os/engine"
import { campaignMetrics } from "@/reva-os/lead-generation-core"
import { DEMO_EXPECTED } from "@/reva-os/lead-generation-fixtures"
import { defaultProspectingCriteria, outreachAllowed } from "@/reva-os/lead-model"
import type { RunAction } from "@/reva-os/review-form"
import { LeadGenerationV4Panel } from "@/reva-os/lead-generation-v4"
import type { Opportunity, OsState, ProspectingCampaign } from "@/reva-os/types"

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

type QueueFilter = "all" | "matching" | "review" | "approval" | "restricted" | "transferred"

export function LeadGenerationCenter({ state, run, accessToken, platformRole = null }: { state: OsState; run: RunAction; accessToken?: string; platformRole?: string | null }) {
  const [filter, setFilter] = useState<QueueFilter>("all")
  const [search, setSearch] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [campaignOpen, setCampaignOpen] = useState(false)
  const [csvText, setCsvText] = useState("")
  const [importFileName, setImportFileName] = useState("dataset.csv")
  const [importRows, setImportRows] = useState<Record<string, string>[]>([])
  const [importPreview, setImportPreview] = useState<string | null>(null)
  const [referralName, setReferralName] = useState("")
  const [referralAddress, setReferralAddress] = useState("")
  const [error, setError] = useState<string | null>(null)
  const qualification = state.workspaceConfigs.find((row) => row.clientId === state.selectedClientId)
  const schedules = (state.discoverySchedules ?? []).filter((row) => row.clientId === state.selectedClientId)
  const imports = (state.datasetImports ?? []).filter((row) => row.clientId === state.selectedClientId)
  const metrics = campaignMetrics(state)
  const campaigns = state.campaigns.filter((row) => row.clientId === state.selectedClientId)
  const sources = state.leadSources.filter((row) => row.clientId === state.selectedClientId)
  const opportunities = state.opportunities.filter((row) => row.clientId === state.selectedClientId)
  const runs = state.discoveryRuns.filter((row) => row.clientId === state.selectedClientId)
  const demo = campaigns.find((row) => row.id.endsWith("DEMO")) ?? campaigns[0]
  const rows = useMemo(() => {
    const query = search.trim().toLowerCase()
    return opportunities
      .filter((row) => {
        if (filter === "matching") return row.match === "matching"
        if (filter === "review") return row.status === "Pending verification"
        if (filter === "approval") return row.status === "Pending approval" || row.status === "Approved"
        if (filter === "restricted") return row.status === "Restricted"
        if (filter === "transferred") return row.status === "Transferred to Lead Management"
        return true
      })
      .filter((row) => !query || [row.id, row.ownerName, row.address, row.sourceRecordId, row.status].some((value) => value.toLowerCase().includes(query)))
  }, [filter, opportunities, search])
  const selected = opportunities.find((row) => row.id === selectedId) ?? null
  const canConfigure = state.perspective !== "va"

  async function act(action: Parameters<RunAction>[0]) {
    setError(null)
    const result = await run(action)
    if (!result.ok) setError(result.error)
    return result
  }

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Lead Generation Center</h1>
          <p className="mt-1 max-w-3xl text-sm text-[var(--ink-soft)]">
            Configure investment criteria, discover candidates from authorized local sources, and send approved records to Lead Management. Scores measure criteria match only. They do not infer seller motivation or authorize outreach.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canConfigure ? <button type="button" className="h-11 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => setCampaignOpen(true)}>New campaign</button> : null}
          {canConfigure && demo ? <button type="button" className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white" onClick={() => void act({ type: "runDiscovery", campaignId: demo.id, sourceId: `${state.selectedClientId}-src-synthetic` })}>Run demo campaign</button> : null}
        </div>
      </div>
      {metrics.synthetic ? <p className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--ink-soft)]">Synthetic test metrics. These counts come from locally stored discovery records, not live market results.</p> : null}
      {error ? <p className="rounded-2xl border border-[var(--line)] px-4 py-3 text-sm text-[var(--status-bad)]" role="alert">{error}</p> : null}
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Records reviewed" value={metrics.recordsReviewed} onClick={() => setFilter("all")} />
        <Kpi label="Matching opportunities" value={metrics.matching} onClick={() => setFilter("matching")} />
        <Kpi label="Pending verification" value={metrics.pendingVerification} tone="warn" onClick={() => setFilter("review")} />
        <Kpi label="Pending approval" value={metrics.pendingApproval} tone="warn" onClick={() => setFilter("approval")} />
        <Kpi label="Restricted contacts" value={metrics.restricted} tone="bad" onClick={() => setFilter("restricted")} />
        <Kpi label="Transferred leads" value={metrics.transferred} onClick={() => setFilter("transferred")} />
        <Kpi label="Duplicate candidates" value={metrics.duplicates} />
        <Kpi label="Leads assigned" value={metrics.assigned} />
      </div>

      <section className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <h2 className="text-sm font-medium">Lead sources</h2>
        <div className="grid gap-2 md:grid-cols-2">
          {sources.map((source) => (
            <article key={source.id} className="rounded-2xl border border-[var(--line)] p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">{source.name}</p>
                <span className="text-xs text-[var(--ink-soft)]">{source.state}</span>
              </div>
              <p className="mt-1 text-sm text-[var(--ink-soft)]">{source.notes}</p>
              <p className="mt-1 text-xs text-[var(--ink-soft)]">Provider {source.providerName || source.name} · authorization {source.authorizationStatus || "not_authorized"} · connection {source.connectionStatus || source.state} · last import {source.lastSuccessfulImport ?? "none"}</p>
              <p className="mt-1 text-xs text-[var(--ink-soft)]">Provenance: {source.dataProvenance || "Local sandbox record"} · duplicate policy: {source.duplicatePolicy || "independent_until_reviewed"}</p>
              <p className="mt-1 text-xs text-[var(--ink-soft)]">Restrictions: {(source.usageRestrictions ?? []).join("; ") || "Local use only"}</p>
              {source.errorHistory?.[0] ? <p className="mt-1 text-xs text-[var(--status-bad)]">Last error: {source.errorHistory[0].message}</p> : null}
            </article>
          ))}
        </div>
      </section>

      <section className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <h2 className="text-sm font-medium">Campaigns and published criteria</h2>
        {campaigns.map((campaign) => (
          <article key={campaign.id} className="rounded-2xl border border-[var(--line)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">{campaign.name}</p>
                <p className="text-xs text-[var(--ink-soft)]">{campaign.id} · {campaign.status} · version {campaign.publishedVersion ?? campaign.version}</p>
              </div>
              {canConfigure ? (
                <div className="flex flex-wrap gap-2">
                  {campaign.status !== "Published" ? <button type="button" className="rounded-full border border-[var(--line)] px-3 py-1.5 text-sm" onClick={() => void act({ type: "publishCampaign", campaignId: campaign.id })}>Publish criteria</button> : null}
                  <button type="button" className="rounded-full border border-[var(--line)] px-3 py-1.5 text-sm" onClick={() => void act({ type: "runDiscovery", campaignId: campaign.id })}>Run discovery</button>
                </div>
              ) : null}
            </div>
            <p className="mt-2 text-sm text-[var(--ink-soft)]">
              {campaign.criteria.cities.join(", ") || "Any city"} · {campaign.criteria.propertyTypes.join(", ") || "Any type"} · value {campaign.criteria.minValue ?? "—"} to {campaign.criteria.maxValue ?? "—"}
            </p>
            <p className="mt-1 text-xs text-[var(--ink-soft)]">
              Workspace business rules: {qualification ? `${qualification.status} version ${qualification.publishedVersion ?? qualification.version}` : "none"} · markets {(qualification?.businessRules.acceptedMarkets ?? []).join(", ") || "none"} · types {(qualification?.businessRules.propertyTypes ?? []).join(", ") || "none"}
            </p>
            {canConfigure ? <CriteriaEditor campaign={campaign} run={act} /> : null}
          </article>
        ))}
        {canConfigure ? (
          <div className="grid gap-2">
            <label className="text-sm text-[var(--ink-soft)]" htmlFor="generation-csv">Optional CSV for the client-provided CSV source</label>
            <textarea id="generation-csv" className="min-h-24 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm" value={csvText} onChange={(event) => setCsvText(event.target.value)} placeholder="ownerName,address,city,state,zip,propertyType,estimatedValue,estimatedEquityPercent,ownershipYears,permission" />
            {demo ? <button type="button" className="h-11 w-fit rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void act({ type: "runDiscovery", campaignId: demo.id, sourceId: `${state.selectedClientId}-src-csv`, csvText })}>Run CSV discovery</button> : null}
            <button type="button" className="h-11 w-fit rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void act({ type: "surfaceDeadLeadOpportunities" })}>Surface existing-lead reactivation opportunities</button>
            <label className="text-sm text-[var(--ink-soft)]" htmlFor="generation-dataset">Upload an authorized CSV or XLSX property dataset</label>
            <input id="generation-dataset" className={fieldClass} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => {
              const file = event.target.files?.[0]
              if (!file || !accessToken) return
              void file.arrayBuffer().then(async (buffer) => {
                const bytes = new Uint8Array(buffer)
                let binary = ""
                bytes.forEach((byte) => { binary += String.fromCharCode(byte) })
                const response = await fetch("/api/reva-os/dataset-preview", {
                  method: "POST",
                  headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
                  body: JSON.stringify({ fileName: file.name, contentBase64: btoa(binary), sourceId: `${state.selectedClientId}-src-${file.name.toLowerCase().endsWith(".xlsx") ? "xlsx" : "csv"}` }),
                })
                const body = await response.json() as { ok: boolean; error?: string; preview?: { rowCount: number; reviewRequired: number; duplicates: number; restrictedOrUnknown: number; fileName: string }; rows?: Record<string, string>[] }
                if (!response.ok || !body.ok || !body.preview) {
                  setError(body.error || "The dataset preview failed.")
                  return
                }
                setImportFileName(body.preview.fileName)
                setImportRows(body.rows ?? [])
                setImportPreview(`Preview ${body.preview.fileName}: ${body.preview.rowCount} rows, ${body.preview.reviewRequired} need review, ${body.preview.duplicates} duplicate candidates, ${body.preview.restrictedOrUnknown} restricted or unknown permission. Outreach authorized: 0.`)
              })
            }} />
            {importPreview ? <p className="text-sm text-[var(--ink-soft)]">{importPreview} Uploaded contents are untrusted and are never executed.</p> : null}
            {demo && importRows.length ? <button type="button" className="h-11 w-fit rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void act({ type: "importPropertyDataset", campaignId: demo.id, sourceId: `${state.selectedClientId}-src-${importFileName.toLowerCase().endsWith(".xlsx") ? "xlsx" : "csv"}`, fileName: importFileName, rows: importRows })}>Import previewed dataset</button> : null}
            <div className="grid gap-2 md:grid-cols-2">
              <input className={fieldClass} value={referralName} onChange={(event) => setReferralName(event.target.value)} placeholder="Referral or inbound owner name" />
              <input className={fieldClass} value={referralAddress} onChange={(event) => setReferralAddress(event.target.value)} placeholder="Property address" />
            </div>
            {demo ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="h-11 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void act({ type: "recordReferralIntake", campaignId: demo.id, ownerName: referralName, address: referralAddress, city: "", state: "", zip: "", permission: "unknown" })}>Record referral intake</button>
                <button type="button" className="h-11 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void act({ type: "recordInboundSellerIntake", campaignId: demo.id, ownerName: referralName, address: referralAddress, city: "", state: "", zip: "", permission: "unknown" })}>Record inbound seller intake</button>
                <button type="button" className="h-11 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void act({ type: "runMockPropertyAdapter", campaignId: demo.id, sourceId: `${state.selectedClientId}-src-provider`, adapterId: "mock-attom" })}>Run mock property adapter</button>
                <button type="button" className="h-11 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void act({ type: "saveDiscoverySchedule", campaignId: demo.id, sourceId: `${state.selectedClientId}-src-synthetic`, cadence: "daily", enabled: true })}>Save daily local schedule</button>
                <button type="button" className="h-11 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void act({ type: "evaluateDiscoverySchedules" })}>Evaluate local schedules</button>
              </div>
            ) : null}
          </div>
        ) : null}
        <p className="text-xs text-[var(--ink-soft)]">Demo fixture expects {DEMO_EXPECTED.reviewedPurchRock} PurchRock synthetic records. Expected matching count: {DEMO_EXPECTED.matching}.</p>
      </section>

      <div className="grid gap-2 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 md:grid-cols-[1fr_auto]">
        <input className={fieldClass} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search opportunity ID, owner, or address" aria-label="Search opportunities" />
        <div className="flex flex-wrap gap-2">
          {(["all", "matching", "review", "approval", "restricted", "transferred"] as QueueFilter[]).map((item) => (
            <button key={item} type="button" className={`rounded-full border px-3 py-1.5 text-sm ${filter === item ? "border-[var(--reva-blue)] bg-[var(--surface-2)]" : "border-[var(--line)]"}`} onClick={() => setFilter(item)}>{item}</button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl border border-[var(--line)] bg-[var(--surface)]">
        <div className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_5rem_8rem_8rem_6rem] gap-3 border-b border-[var(--line)] px-4 py-2 text-xs font-medium text-[var(--ink-soft)] md:grid">
          <span>Opportunity</span><span>Property</span><span>Score</span><span>Match</span><span>Status</span><span>Details</span>
        </div>
        {rows.length === 0 ? <p className="px-4 py-6 text-sm text-[var(--ink-soft)]">No opportunity records in this view. Run the demo campaign to load the synthetic dataset.</p> : null}
        {rows.map((row) => (
          <button key={`${row.clientId}:${row.id}`} type="button" className={`grid w-full gap-2 border-b border-[var(--line)] px-4 py-3 text-left last:border-b-0 hover:bg-[var(--surface-2)] md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_5rem_8rem_8rem_6rem] md:items-center ${selectedId === row.id ? "bg-[var(--surface-2)]" : ""}`} onClick={() => setSelectedId(row.id)}>
            <span><span className="block font-medium">{row.ownerName}</span><span className="block text-xs text-[var(--ink-soft)]">{row.id} · {row.sourceRecordId}</span></span>
            <span className="text-sm text-[var(--ink-soft)]">{row.address}, {row.city}</span>
            <span>{row.score}</span>
            <span className="text-sm">{row.match}</span>
            <span className="text-sm">{row.status}</span>
            <span className="text-sm text-[var(--reva-blue)]">Open Details</span>
          </button>
        ))}
      </div>

      <section className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <h2 className="text-sm font-medium">Local discovery schedules</h2>
        <p className="mt-1 text-sm text-[var(--ink-soft)]">These are local schedule settings evaluated from the simulated clock. They are not a continuously running production scheduler. Automatic external execution stays disabled.</p>
        {schedules.length === 0 ? <p className="mt-2 text-sm text-[var(--ink-soft)]">No local discovery schedule is saved.</p> : (
          <ul className="mt-2 grid gap-2 text-sm">
            {schedules.map((item) => <li key={item.id}>{item.id} · {item.cadence} · {item.enabled ? "enabled" : "disabled"} · external execution {item.automaticExternalExecution ? "on" : "off"} · last run {item.lastRunKey ?? "none"}</li>)}
          </ul>
        )}
        {imports.length ? <p className="mt-2 text-xs text-[var(--ink-soft)]">Latest import {imports[0]?.fileName} · {imports[0]?.rowCount} rows · provenance preserved.</p> : null}
      </section>

      <section className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <h2 className="text-sm font-medium">Execution history</h2>
        {runs.length === 0 ? <p className="mt-2 text-sm text-[var(--ink-soft)]">No discovery runs yet.</p> : (
          <ul className="mt-2 grid gap-2 text-sm">
            {runs.map((item) => <li key={item.id}>{item.id} · {item.createdAt.slice(0, 16)} · reviewed {item.counts.reviewed} · matching {item.counts.matching} · external calls {item.externalCalls}{item.synthetic ? " · synthetic" : ""}</li>)}
          </ul>
        )}
      </section>

      {accessToken ? <LeadGenerationV4Panel state={state} accessToken={accessToken} platformRole={platformRole ?? null} /> : null}
      {campaignOpen ? <CampaignDrawer state={state} run={run} onClose={() => setCampaignOpen(false)} /> : null}
      {selected ? <OpportunityDrawer state={state} opportunity={selected} run={run} onClose={() => setSelectedId(null)} /> : null}
    </section>
  )
}

function Kpi({ label, value, onClick, tone }: { label: string; value: number; onClick?: () => void; tone?: "warn" | "bad" }) {
  const color = tone === "bad" ? "var(--status-bad)" : tone === "warn" ? "var(--status-warn)" : "var(--ink)"
  const content = (
    <>
      <p className="text-xs text-[var(--ink-soft)]">{label}</p>
      <p className="mt-1 text-2xl font-semibold" style={{ color }}>{value}</p>
    </>
  )
  if (!onClick) return <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">{content}</article>
  return <button type="button" className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-left hover:bg-[var(--surface-2)]" onClick={onClick}>{content}</button>
}

function CriteriaEditor({ campaign, run }: { campaign: ProspectingCampaign; run: (action: Parameters<RunAction>[0]) => Promise<{ ok: true; state: OsState } | { ok: false; error: string }> }) {
  const [city, setCity] = useState(campaign.criteria.cities[0] ?? "")
  const [propertyType, setPropertyType] = useState(campaign.criteria.propertyTypes[0] ?? "")
  const [minValue, setMinValue] = useState(String(campaign.criteria.minValue ?? ""))
  const [maxValue, setMaxValue] = useState(String(campaign.criteria.maxValue ?? ""))
  const [error, setError] = useState<string | null>(null)
  return (
    <form className="mt-3 grid gap-2 md:grid-cols-4" onSubmit={(event) => {
      event.preventDefault()
      void run({
        type: "saveCampaignCriteria",
        campaignId: campaign.id,
        criteria: {
          ...campaign.criteria,
          cities: city.trim() ? [city.trim()] : [],
          markets: city.trim() ? [city.trim()] : [],
          propertyTypes: propertyType.trim() ? [propertyType.trim()] : [],
          minValue: minValue ? Number(minValue) : null,
          maxValue: maxValue ? Number(maxValue) : null,
        },
      }).then((result) => {
        if (!result.ok) setError(result.error)
        else setError(null)
      })
    }}>
      <input className={fieldClass} value={city} onChange={(event) => setCity(event.target.value)} placeholder="City" aria-label="Campaign city" />
      <input className={fieldClass} value={propertyType} onChange={(event) => setPropertyType(event.target.value)} placeholder="Property type" aria-label="Campaign property type" />
      <input className={fieldClass} value={minValue} onChange={(event) => setMinValue(event.target.value)} placeholder="Minimum value" aria-label="Minimum estimated value" />
      <input className={fieldClass} value={maxValue} onChange={(event) => setMaxValue(event.target.value)} placeholder="Maximum value" aria-label="Maximum estimated value" />
      <button type="submit" className="h-11 rounded-full border border-[var(--line)] px-4 text-sm md:col-span-4 md:w-fit">Save criteria draft</button>
      {error ? <p className="text-sm text-[var(--status-bad)] md:col-span-4" role="alert">{error}</p> : null}
    </form>
  )
}

function CampaignDrawer({ state, run, onClose }: { state: OsState; run: RunAction; onClose: () => void }) {
  const sources = state.leadSources.filter((row) => row.clientId === state.selectedClientId && row.enabled)
  const assignees = eligibleTaskAssignees(state)
  const [name, setName] = useState("")
  const [sourceId, setSourceId] = useState(sources[0]?.id ?? "")
  const [targetCount, setTargetCount] = useState(30)
  const [assignedVaId, setAssignedVaId] = useState(assignees[0]?.id ?? "")
  const [error, setError] = useState<string | null>(null)
  return (
    <aside className="fixed inset-y-0 right-0 z-40 w-full overflow-y-auto border-l border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl md:max-w-xl">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xl font-semibold">New campaign</h2>
        <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={onClose}>Close</button>
      </div>
      <form className="mt-4 grid gap-3" onSubmit={(event) => {
        event.preventDefault()
        void run({
          type: "createCampaign",
          name,
          sourceId,
          targetCount,
          assignedVaId: assignedVaId || null,
          reviewProcedure: "csm",
          criteria: defaultProspectingCriteria(),
        }).then((result) => {
          if (!result.ok) setError(result.error)
          else onClose()
        })
      }}>
        <input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="Campaign name" />
        <select className={fieldClass} value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
          {sources.map((source) => <option key={source.id} value={source.id}>{source.name}</option>)}
        </select>
        <input className={fieldClass} type="number" min={1} value={targetCount} onChange={(event) => setTargetCount(Number(event.target.value))} />
        <select className={fieldClass} value={assignedVaId} onChange={(event) => setAssignedVaId(event.target.value)}>
          {assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
        <p className="text-sm text-[var(--ink-soft)]">New campaigns start with the PurchRock Philadelphia demo criteria. Save creates a draft. Publish before discovery.</p>
        {error ? <p className="text-sm text-[var(--status-bad)]" role="alert">{error}</p> : null}
        <button type="submit" className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white">Save draft campaign</button>
      </form>
    </aside>
  )
}

function OpportunityDrawer({ state, opportunity, run, onClose }: { state: OsState; opportunity: Opportunity; run: RunAction; onClose: () => void }) {
  const [comment, setComment] = useState("")
  const [findings, setFindings] = useState("")
  const [assignedVaId, setAssignedVaId] = useState(opportunity.assignedVaId ?? "")
  const [error, setError] = useState<string | null>(null)
  const assignees = eligibleTaskAssignees(state)
  const campaign = state.campaigns.find((row) => row.id === opportunity.campaignId)
  const canDecide = state.perspective !== "va"
  return (
    <aside className="fixed inset-y-0 right-0 z-40 w-full overflow-y-auto border-l border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl md:max-w-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{opportunity.id}</h2>
          <p className="text-sm text-[var(--ink-soft)]">{opportunity.ownerName} · {opportunity.address}</p>
        </div>
        <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={onClose}>Close</button>
      </div>
      <p className="mt-3 text-sm">Score {opportunity.score} / 100 · {opportunity.scoreVersion}. This is a criteria match, not a probability of motivation or conversion.</p>
      <p className="mt-1 text-sm text-[var(--ink-soft)]">Business-rule version {opportunity.businessRuleVersion ?? "none"} · {opportunity.businessRuleOrigin ?? "none"}.</p>
      {(opportunity.qualificationExplanation ?? []).length ? <ul className="mt-2 grid gap-1 text-sm text-[var(--ink-soft)]">{opportunity.qualificationExplanation.map((line) => <li key={line}>{line}</li>)}</ul> : null}
      <p className="mt-1 text-sm text-[var(--ink-soft)]">Permission: {opportunity.permission}. {outreachAllowed(opportunity.permission, opportunity.restrictions) ? "Contact permission is recorded as approved." : "Outreach is not authorized."}</p>
      {opportunity.duplicateCandidateIds.length ? <p className="mt-2 text-sm text-[var(--status-warn)]">Duplicate candidates: {opportunity.duplicateCandidateIds.join(", ")}. Records stay independent.</p> : null}
      {opportunity.missing.length ? <p className="mt-2 text-sm text-[var(--status-warn)]">Missing information: {opportunity.missing.join(", ")}</p> : null}
      {opportunity.conflicts.length ? <p className="mt-2 text-sm text-[var(--status-warn)]">{opportunity.conflicts.join(" ")}</p> : null}
      <ul className="mt-3 grid gap-2 text-sm">
        {opportunity.factors.map((factor) => <li key={factor.factor}>{factor.factor}: {factor.points}/{factor.weight} · {factor.explanation} · source {factor.sourceValue}</li>)}
      </ul>
      <details className="mt-4 rounded-2xl border border-[var(--line)] p-3">
        <summary className="cursor-pointer text-sm font-medium">Original source record</summary>
        <pre className="mt-2 overflow-auto text-xs">{JSON.stringify(opportunity.original, null, 2)}</pre>
      </details>
      {state.perspective === "va" ? (
        <form className="mt-4 grid gap-2" onSubmit={(event) => {
          event.preventDefault()
          void run({ type: "submitOpportunityResearch", opportunityId: opportunity.id, findings }).then((result) => {
            if (!result.ok) setError(result.error)
          })
        }}>
          <textarea className="min-h-24 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm" value={findings} onChange={(event) => setFindings(event.target.value)} placeholder="Research findings" />
          <button type="submit" className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white">Submit research</button>
        </form>
      ) : null}
      {canDecide ? (
        <div className="mt-4 grid gap-2">
          <textarea className="min-h-20 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm" value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Review comment, at least 8 characters" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "reviewOpportunity", opportunityId: opportunity.id, comment }).then((result) => { if (!result.ok) setError(result.error) })}>Save review</button>
            <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "approveOpportunity", opportunityId: opportunity.id, comment }).then((result) => { if (!result.ok) setError(result.error) })}>Approve</button>
            <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "rejectOpportunity", opportunityId: opportunity.id, comment }).then((result) => { if (!result.ok) setError(result.error) })}>Reject</button>
          </div>
          <select className={fieldClass} value={assignedVaId} onChange={(event) => setAssignedVaId(event.target.value)}>
            <option value="">Keep campaign VA</option>
            {assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
          <button type="button" className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white" onClick={() => void run({ type: "transferOpportunity", opportunityId: opportunity.id, assignedVaId: assignedVaId || null }).then((result) => { if (!result.ok) setError(result.error) })}>Transfer to Lead Management</button>
        </div>
      ) : null}
      {campaign ? <p className="mt-3 text-xs text-[var(--ink-soft)]">Campaign {campaign.name} · review procedure {campaign.reviewProcedure}</p> : null}
      {error ? <p className="mt-2 text-sm text-[var(--status-bad)]" role="alert">{error}</p> : null}
      <details className="mt-4 rounded-2xl border border-[var(--line)] p-3">
        <summary className="cursor-pointer text-sm font-medium">Review history</summary>
        <ul className="mt-2 grid gap-2 text-sm text-[var(--ink-soft)]">
          {opportunity.reviewComments.length === 0 ? <li>No review comments yet.</li> : opportunity.reviewComments.map((row, index) => <li key={`${row.at}-${index}`}>{row.actorId}: {row.text}</li>)}
        </ul>
      </details>
    </aside>
  )
}

export type { ProspectingCampaign }
