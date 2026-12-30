import { useEffect, useMemo, useState } from "react"
import { LEAD_LIMITS, defaultSearch } from "@/reva-os/lead-generation-v4-core"
import { US_STATES, type GenerationJob, type SearchConfig, type SourceRegistryEntry } from "@/reva-os/lead-generation-v4-types"
import type { OsState } from "@/reva-os/types"

const fieldClass = "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

async function api(path: string, token: string, init?: RequestInit) {
  const response = await fetch(path, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) } })
  const body = await response.json() as { ok?: boolean; error?: string; job?: GenerationJob; jobs?: GenerationJob[]; sources?: SourceRegistryEntry[]; canTest?: boolean }
  if (!response.ok || !body.ok) throw new Error(body.error || "The lead generation request failed.")
  return body
}

function canRunFromRole(platformRole: string | null, perspective: OsState["perspective"]) {
  if (platformRole) return platformRole !== "va"
  return perspective !== "va"
}

function canReviewFromRole(platformRole: string | null, perspective: OsState["perspective"]) {
  if (platformRole) return platformRole === "super_admin" || platformRole === "csm" || platformRole === "client_admin"
  return perspective !== "va"
}

export function LeadGenerationV4Panel({ state, accessToken, platformRole }: { state: OsState; accessToken: string; platformRole: string | null }) {
  const campaigns = state.campaigns.filter((row) => row.clientId === state.selectedClientId)
  const [search, setSearch] = useState<SearchConfig>(defaultSearch())
  const [campaignId, setCampaignId] = useState(campaigns[0]?.id ?? "")
  const [sources, setSources] = useState<SourceRegistryEntry[]>([])
  const [jobs, setJobs] = useState<GenerationJob[]>([])
  const [active, setActive] = useState<GenerationJob | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [locations, setLocations] = useState<{ markets: string[]; cities: string[]; counties: string[]; zips: string[] }>({ markets: [], cities: [], counties: [], zips: [] })
  const canRun = canRunFromRole(platformRole, state.perspective)
  const canReview = canReviewFromRole(platformRole, state.perspective)
  const canTest = platformRole === "super_admin"

  async function reload() {
    const [registry, history] = await Promise.all([
      api(`/api/lead-generation/registry?clientId=${state.selectedClientId}`, accessToken),
      api(`/api/lead-generation/jobs?clientId=${state.selectedClientId}`, accessToken),
    ])
    setSources(registry.sources ?? [])
    setJobs(history.jobs ?? [])
    setActive((current) => current ?? history.jobs?.[0] ?? null)
  }

  useEffect(() => {
    void reload().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Lead generation could not be loaded."))
  }, [accessToken, state.selectedClientId])

  useEffect(() => {
    void fetch(`/api/lead-generation/locations?clientId=${state.selectedClientId}&state=${search.states[0] ?? ""}`, { headers: { Authorization: `Bearer ${accessToken}` } })
      .then(async (response) => {
        const body = await response.json() as { ok?: boolean; error?: string; markets?: string[]; cities?: string[]; counties?: string[]; zips?: string[] }
        if (!response.ok || body.ok === false) throw new Error(body.error || "Locations could not be loaded.")
        setLocations({ markets: body.markets ?? [], cities: body.cities ?? [], counties: body.counties ?? [], zips: body.zips ?? [] })
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Locations could not be loaded."))
  }, [accessToken, search.states, state.selectedClientId])

  const unsupported = useMemo(() => active?.unsupportedFilters ?? [], [active])

  async function run(mode: "health" | "demo" | "discover_sources" | "generate") {
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const body = await api("/api/lead-generation/run", accessToken, {
        method: "POST",
        body: JSON.stringify({ clientId: state.selectedClientId, campaignId, mode, requestId: `ui-${mode}-${Date.now()}`, ...search }),
      })
      setActive(body.job ?? null)
      setNotice(mode === "health" ? "Local connection check finished. Live n8n was not called." : "Local demonstration run finished. Live sources stayed off.")
      await reload()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The generation run failed.")
    } finally {
      setBusy(false)
    }
  }

  async function review(propertyId: string, decision: "approved" | "rejected") {
    if (!active) return
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const body = await api("/api/lead-generation/staging/review", accessToken, { method: "POST", body: JSON.stringify({ clientId: state.selectedClientId, jobId: active.id, propertyId, decision }) })
      setActive(body.job ?? active)
      setNotice(decision === "approved" ? "Staging approval saved. Demo records still cannot enter Lead Management." : "Staging rejection saved.")
      await reload()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The review was not saved.")
    } finally {
      setBusy(false)
    }
  }

  async function downloadCsv() {
    if (!active) return
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const response = await fetch(`/api/lead-generation/jobs/${active.id}/csv?clientId=${state.selectedClientId}`, { headers: { Authorization: `Bearer ${accessToken}` } })
      if (!response.ok) {
        setError("The CSV is not available in this workspace.")
        return
      }
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `reva-property-leads-${active.requestId}.csv`
      link.click()
      URL.revokeObjectURL(url)
      setNotice("CSV download started. The export does not create Lead Management records.")
    } finally {
      setBusy(false)
    }
  }

  async function handoff(propertyId: string) {
    if (!active) return
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      await api("/api/lead-generation/staging/handoff", accessToken, { method: "POST", body: JSON.stringify({ clientId: state.selectedClientId, jobId: active.id, propertyId }) })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The handoff was blocked.")
    } finally {
      setBusy(false)
    }
  }

  async function cancelJob() {
    if (!active) return
    setError(null)
    setBusy(true)
    try {
      const body = await api("/api/lead-generation/cancel", accessToken, { method: "POST", body: JSON.stringify({ clientId: state.selectedClientId, jobId: active.id }) })
      setActive(body.job ?? active)
      await reload()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The job could not be cancelled.")
    } finally {
      setBusy(false)
    }
  }

  async function retryJob() {
    if (!active) return
    setError(null)
    setBusy(true)
    try {
      const body = await api("/api/lead-generation/retry", accessToken, { method: "POST", body: JSON.stringify({ clientId: state.selectedClientId, jobId: active.id }) })
      setActive(body.job ?? active)
      await reload()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The job could not be retried.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="grid gap-4">
      <div>
        <h2 className="text-lg font-semibold">Nationwide property search</h2>
        <p className="text-sm text-[var(--ink-soft)]">Local V4 demonstration only. Live Firecrawl, RentCast, county, and n8n calls stay off. Demo records are fictional and cannot be imported as real leads.</p>
      </div>
      {error ? <p className="text-sm text-[var(--status-bad)]" role="alert">{error}</p> : null}
      {notice ? <p className="text-sm text-[var(--ink-soft)]" role="status">{notice}</p> : null}
      {busy ? <p className="text-sm text-[var(--ink-soft)]" role="status">Working on the local demonstration request…</p> : null}

      <section className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <h3 className="text-sm font-medium">Search configuration</h3>
        <div className="grid gap-2 md:grid-cols-3">
          <label className="grid gap-1 text-sm">Campaign
            <select className={fieldClass} value={campaignId} onChange={(event) => setCampaignId(event.target.value)}>
              {campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">State
            <select className={fieldClass} value={search.states[0] ?? "PA"} onChange={(event) => setSearch({ ...search, states: [event.target.value], market: "", city: "", county: "", zips: [] })}>
              {US_STATES.map((stateCode) => <option key={stateCode} value={stateCode}>{stateCode}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Market
            <select className={fieldClass} value={search.market} onChange={(event) => setSearch({ ...search, market: event.target.value })}>
              <option value="">Any market in the local index</option>
              {locations.markets.map((market) => <option key={market} value={market}>{market}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">City
            <select className={fieldClass} value={search.city} onChange={(event) => setSearch({ ...search, city: event.target.value })}>
              <option value="">Any city</option>
              {locations.cities.map((city) => <option key={city} value={city}>{city}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">County
            <select className={fieldClass} value={search.county} onChange={(event) => setSearch({ ...search, county: event.target.value })}>
              <option value="">Any county</option>
              {locations.counties.map((county) => <option key={county} value={county}>{county}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">ZIP codes
            <input className={fieldClass} value={search.zips.join(", ")} onChange={(event) => setSearch({ ...search, zips: event.target.value.split(/[,\s]+/).filter(Boolean) })} placeholder="19103, 19104" />
          </label>
          <label className="grid gap-1 text-sm">Property type
            <select className={fieldClass} value={search.propertyTypes[0] ?? "all"} onChange={(event) => setSearch({ ...search, propertyTypes: [event.target.value as SearchConfig["propertyTypes"][number]] })}>
              <option value="all">All supported property types</option>
              <option value="single_family">Single-family homes</option>
              <option value="multi_family">Multi-family properties</option>
              <option value="condo">Condominiums</option>
              <option value="townhouse">Townhouses</option>
              <option value="commercial">Commercial properties</option>
              <option value="vacant_land">Vacant land</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">Minimum value
            <input className={fieldClass} value={search.filters.minValue ?? ""} onChange={(event) => setSearch({ ...search, filters: { ...search.filters, minValue: event.target.value ? Number(event.target.value) : null } })} />
          </label>
          <label className="grid gap-1 text-sm">Maximum value
            <input className={fieldClass} value={search.filters.maxValue ?? ""} onChange={(event) => setSearch({ ...search, filters: { ...search.filters, maxValue: event.target.value ? Number(event.target.value) : null } })} />
          </label>
          <label className="grid gap-1 text-sm">Bedrooms
            <input className={fieldClass} value={search.filters.bedroomsMin ?? ""} onChange={(event) => setSearch({ ...search, filters: { ...search.filters, bedroomsMin: event.target.value ? Number(event.target.value) : null } })} />
          </label>
          <label className="grid gap-1 text-sm">Bathrooms
            <input className={fieldClass} value={search.filters.bathroomsMin ?? ""} onChange={(event) => setSearch({ ...search, filters: { ...search.filters, bathroomsMin: event.target.value ? Number(event.target.value) : null } })} />
          </label>
          <label className="grid gap-1 text-sm">Requested leads
            <select className={fieldClass} value={search.limit} onChange={(event) => setSearch({ ...search, limit: Number(event.target.value) })}>
              {LEAD_LIMITS.map((limit) => <option key={limit} value={limit}>{limit}</option>)}
            </select>
          </label>
        </div>
        <p className="text-xs text-[var(--ink-soft)]">Estimated API usage for this local run: 0 paid units. Unsupported filters are listed after the run instead of being applied silently.</p>
        <div className="grid gap-2 md:grid-cols-2">
          {sources.map((source) => (
            <label key={source.id} className="rounded-2xl border border-[var(--line)] p-3 text-sm">
              <input
                type="checkbox"
                className="mr-2"
                disabled={source.status !== "enabled" || busy}
                checked={search.sourceIds.includes(source.id)}
                onChange={(event) => setSearch({ ...search, sourceIds: event.target.checked ? [...search.sourceIds, source.id] : search.sourceIds.filter((id) => id !== source.id) })}
              />
              {source.name} · {source.status} · {source.credentialStatus}
              <span className="mt-1 block text-xs text-[var(--ink-soft)]">Supports: {source.supportedFilters.join(", ")}. {source.notes}</span>
            </label>
          ))}
        </div>
      </section>

      <section className="grid gap-2 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <h3 className="text-sm font-medium">Automation controls</h3>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="h-10 rounded-full border border-[var(--line)] px-3 text-sm" disabled={busy} onClick={() => void run("health")}>Test Connection</button>
          {canRun ? <button type="button" className="h-10 rounded-full border border-[var(--line)] px-3 text-sm" disabled={busy} onClick={() => void run("demo")}>Run Demo</button> : null}
          {canRun ? <button type="button" className="h-10 rounded-full border border-[var(--line)] px-3 text-sm" disabled={busy} onClick={() => void run("discover_sources")}>Discover Sources</button> : null}
          {canRun ? <button type="button" className="h-10 rounded-full bg-[var(--reva-blue)] px-3 text-sm text-white" disabled={busy} onClick={() => void run("generate")}>Generate Leads</button> : null}
          {active ? <button type="button" className="h-10 rounded-full border border-[var(--line)] px-3 text-sm" disabled={busy} onClick={() => void downloadCsv()}>Download CSV</button> : null}
          {canRun && active && (active.status === "queued" || active.status === "running") ? <button type="button" className="h-10 rounded-full border border-[var(--line)] px-3 text-sm" disabled={busy} onClick={() => void cancelJob()}>Cancel</button> : null}
          {canRun && active?.status === "failed" ? <button type="button" className="h-10 rounded-full border border-[var(--line)] px-3 text-sm" disabled={busy} onClick={() => void retryJob()}>Retry</button> : null}
        </div>
        <p className="text-xs text-[var(--ink-soft)]">Cancel and retry stay available for unfinished or failed local jobs. Live execution is disabled. Test Connection is a local simulation and does not call n8n.</p>
      </section>

      {active ? (
        <section className="grid gap-2 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <h3 className="text-sm font-medium">Execution progress</h3>
          <p className="text-sm">{active.status} · sources {active.progress.sourcesChecked.join(", ") || "none"} · retrieved {active.progress.retrieved} · processed {active.progress.processed} · duplicates {active.progress.duplicatesRemoved} · incomplete {active.progress.incomplete} · qualified {active.progress.qualified} · failed {active.progress.failedSources.join(", ") || "none"} · {active.progress.durationMs} ms</p>
          {unsupported.length ? <p className="text-sm text-[var(--status-warn)]">Unsupported by the selected sources: {unsupported.join(", ")}. Those criteria were not applied.</p> : null}
          {active.resolvedZips.map((row) => <p key={row.zip} className="text-xs text-[var(--ink-soft)]">{row.zip}: {row.resolved ? `${row.city}, ${row.county}, ${row.state}` : row.note}</p>)}
          {active.candidates.map((row) => <p key={row.url} className="text-sm">{row.title} · {row.approvalStatus}</p>)}
        </section>
      ) : null}

      <section className="overflow-hidden rounded-3xl border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-2 text-sm font-medium">Results table</div>
        {active && active.leads.length === 0 ? <p className="px-4 py-3 text-sm text-[var(--ink-soft)]">No matching demonstration records for this search.</p> : null}
        {!active ? <p className="px-4 py-3 text-sm text-[var(--ink-soft)]">Run a local demonstration search to stage fictional results.</p> : null}
        {(active?.leads ?? []).map((lead) => (
          <article key={lead.propertyId} className="grid gap-1 border-b border-[var(--line)] px-4 py-3 text-sm last:border-b-0">
            <p className="font-medium">{lead.address}, {lead.city}, {lead.state} {lead.zip}</p>
            <p className="text-[var(--ink-soft)]">{lead.ownerName} · {lead.propertyType} · assessed {lead.assessedValue ?? "—"} · estimated {lead.estimatedMarketValue ?? "—"} · listing {lead.listingPrice ?? "—"} · source {lead.source}</p>
            <p>Score {lead.matchScore ?? "—"} · {lead.verificationStatus} · {lead.reviewStatus} · {lead.isDemo ? "Demo / fictional" : "Live"}</p>
            {canReview ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="rounded-full border border-[var(--line)] px-3 py-1 text-sm" disabled={busy} onClick={() => void review(lead.propertyId, "approved")}>Approve selected</button>
                <button type="button" className="rounded-full border border-[var(--line)] px-3 py-1 text-sm" disabled={busy} onClick={() => void review(lead.propertyId, "rejected")}>Reject</button>
                <button type="button" className="rounded-full border border-[var(--line)] px-3 py-1 text-sm" disabled={busy} onClick={() => void handoff(lead.propertyId)}>Add to Lead Management</button>
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-soft)]">Review and Lead Management handoff stay limited to the designated reviewer roles.</p>
            )}
          </article>
        ))}
      </section>

      <section className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <h3 className="text-sm font-medium">Execution history</h3>
        {jobs.length === 0 ? <p className="mt-2 text-sm text-[var(--ink-soft)]">No local generation jobs yet.</p> : null}
        {jobs.map((job) => (
          <button key={job.id} type="button" className="mt-2 block text-left text-sm" onClick={() => setActive(job)}>
            {job.createdAt.slice(0, 16)} · {job.mode} · {job.search.states.join(", ")} · {job.status} · qualified {job.progress.qualified} · paid units {job.apiUsage.reduce((sum, row) => sum + row.units, 0)}
          </button>
        ))}
      </section>

      {canTest ? (
        <section className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <h3 className="text-sm font-medium">Super Admin testing</h3>
          <p className="text-sm text-[var(--ink-soft)]">Simulation only. These checks do not call Firecrawl, RentCast, or live n8n.</p>
        </section>
      ) : null}
    </section>
  )
}
