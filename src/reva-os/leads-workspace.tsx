import { useMemo, useState } from "react"
import { eligibleTaskAssignees } from "@/reva-os/engine"
import { outreachAllowed } from "@/reva-os/lead-model"
import type { RunAction } from "@/reva-os/review-form"
import type { Lead, OsState } from "@/reva-os/types"

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

function personName(state: OsState, id: string | null) {
  if (!id) return "Unassigned"
  return state.people.find((row) => row.id === id)?.name ?? id
}

export function LeadsWorkspace({ state, run }: { state: OsState; run: RunAction }) {
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("")
  const [permission, setPermission] = useState("")
  const [assigneeId, setAssigneeId] = useState("")
  const [sort, setSort] = useState<"id" | "seller" | "score">("id")
  const [page, setPage] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const leads = state.leads.filter((row) => row.clientId === state.selectedClientId)
  const assignees = eligibleTaskAssignees(state)
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return leads
      .filter((lead) => !status || lead.status === status || lead.stage === status)
      .filter((lead) => !permission || lead.permission === permission)
      .filter((lead) => !assigneeId || lead.assignedVaId === assigneeId)
      .filter((lead) => !query || [lead.id, lead.seller, lead.address, lead.source, lead.contactId, lead.propertyId].some((value) => value.toLowerCase().includes(query)))
      .sort((left, right) => {
        if (sort === "seller") return left.seller.localeCompare(right.seller)
        if (sort === "score") return (right.qualificationScore ?? -1) - (left.qualificationScore ?? -1)
        return left.id.localeCompare(right.id)
      })
  }, [assigneeId, leads, permission, search, sort, status])
  const pageSize = 8
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const rows = filtered.slice(page * pageSize, page * pageSize + pageSize)
  const selected = leads.find((row) => row.id === selectedId) ?? null
  const canCreate = state.perspective !== "va"

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Lead Management</h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--ink-soft)]">Canonical workspace leads with independent contact and property identities. Shared names, phones, or addresses are not treated as the same person.</p>
        </div>
        {canCreate ? <button type="button" className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white" onClick={() => setCreating(true)}>New Lead</button> : null}
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Leads" value={leads.length} />
        <Kpi label="Assigned" value={leads.filter((row) => row.assignedVaId).length} />
        <Kpi label="Unknown permission" value={leads.filter((row) => row.permission === "unknown").length} tone="warn" />
        <Kpi label="Restricted" value={leads.filter((row) => row.permission === "denied").length} tone="bad" />
      </div>
      <div className="grid gap-2 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 md:grid-cols-5">
        <input className={fieldClass} value={search} onChange={(event) => { setSearch(event.target.value); setPage(0) }} placeholder="Search ID, seller, address, or source" aria-label="Search leads" />
        <select className={fieldClass} value={status} onChange={(event) => { setStatus(event.target.value); setPage(0) }} aria-label="Filter by status">
          <option value="">All statuses</option>
          {[...new Set(leads.map((row) => row.status))].map((value) => <option key={value}>{value}</option>)}
        </select>
        <select className={fieldClass} value={permission} onChange={(event) => { setPermission(event.target.value); setPage(0) }} aria-label="Filter by permission">
          <option value="">All permissions</option>
          <option value="approved">Approved</option>
          <option value="unknown">Unknown</option>
          <option value="denied">Denied</option>
        </select>
        <select className={fieldClass} value={assigneeId} onChange={(event) => { setAssigneeId(event.target.value); setPage(0) }} aria-label="Filter by VA">
          <option value="">All VAs</option>
          {assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
        <select className={fieldClass} value={sort} onChange={(event) => setSort(event.target.value as "id" | "seller" | "score")} aria-label="Sort leads">
          <option value="id">Sort by ID</option>
          <option value="seller">Sort by seller</option>
          <option value="score">Sort by score</option>
        </select>
      </div>
      <div className="overflow-hidden rounded-3xl border border-[var(--line)] bg-[var(--surface)]">
        <div className="hidden grid-cols-[7rem_minmax(0,1.3fr)_minmax(0,1.4fr)_7rem_7rem_8rem_6rem] gap-3 border-b border-[var(--line)] px-4 py-2 text-xs font-medium text-[var(--ink-soft)] md:grid">
          <span>Lead</span><span>Seller</span><span>Property</span><span>Permission</span><span>Status</span><span>VA</span><span>Details</span>
        </div>
        {rows.length === 0 ? <p className="px-4 py-6 text-sm text-[var(--ink-soft)]">No leads match this view.</p> : null}
        {rows.map((lead) => (
          <button key={`${lead.clientId}:${lead.id}`} type="button" className={`grid w-full gap-2 border-b border-[var(--line)] px-4 py-3 text-left last:border-b-0 hover:bg-[var(--surface-2)] md:grid-cols-[7rem_minmax(0,1.3fr)_minmax(0,1.4fr)_7rem_7rem_8rem_6rem] md:items-center ${selectedId === lead.id ? "bg-[var(--surface-2)]" : ""}`} onClick={() => setSelectedId(lead.id)}>
            <span className="font-medium">{lead.id}</span>
            <span>{lead.seller}</span>
            <span className="text-sm text-[var(--ink-soft)]">{lead.address}</span>
            <span className="text-sm">{lead.permission}</span>
            <span className="text-sm">{lead.status}</span>
            <span className="text-sm">{personName(state, lead.assignedVaId)}</span>
            <span className="text-sm text-[var(--reva-blue)]">Open Details</span>
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between text-sm text-[var(--ink-soft)]">
        <span>{filtered.length} record(s)</span>
        <div className="flex gap-2">
          <button type="button" className="rounded-full border border-[var(--line)] px-3 py-1.5" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</button>
          <span>Page {page + 1} of {pageCount}</span>
          <button type="button" className="rounded-full border border-[var(--line)] px-3 py-1.5" disabled={page + 1 >= pageCount} onClick={() => setPage((value) => value + 1)}>Next</button>
        </div>
      </div>
      {creating ? <LeadFormDrawer state={state} run={run} onClose={() => setCreating(false)} /> : null}
      {selected ? <LeadDetailsDrawer state={state} lead={selected} run={run} onClose={() => setSelectedId(null)} /> : null}
    </section>
  )
}

function Kpi({ label, value, tone }: { label: string; value: number; tone?: "warn" | "bad" }) {
  const color = tone === "bad" ? "var(--status-bad)" : tone === "warn" ? "var(--status-warn)" : "var(--ink)"
  return (
    <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
      <p className="text-xs text-[var(--ink-soft)]">{label}</p>
      <p className="mt-1 text-2xl font-semibold" style={{ color }}>{value}</p>
    </article>
  )
}

function LeadFormDrawer({ state, run, onClose }: { state: OsState; run: RunAction; onClose: () => void }) {
  const assignees = eligibleTaskAssignees(state)
  const [seller, setSeller] = useState("")
  const [address, setAddress] = useState("")
  const [source, setSource] = useState("Manual entry")
  const [permission, setPermission] = useState<Lead["permission"]>("unknown")
  const [assignedVaId, setAssignedVaId] = useState("")
  const [error, setError] = useState<string | null>(null)
  return (
    <aside className="fixed inset-y-0 right-0 z-40 w-full overflow-y-auto border-l border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl md:max-w-xl">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xl font-semibold">New Lead</h2>
        <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={onClose}>Close</button>
      </div>
      <form className="mt-4 grid gap-3" onSubmit={(event) => {
        event.preventDefault()
        if (!seller.trim() || !address.trim()) return setError("Seller name and property address are required.")
        void run({ type: "createLead", seller, address, source, permission, assignedVaId: assignedVaId || null }).then((result) => {
          if (!result.ok) setError(result.error)
          else onClose()
        })
      }}>
        <input className={fieldClass} value={seller} onChange={(event) => setSeller(event.target.value)} placeholder="Seller or contact name" />
        <input className={fieldClass} value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Property address" />
        <input className={fieldClass} value={source} onChange={(event) => setSource(event.target.value)} placeholder="Lead source" />
        <select className={fieldClass} value={permission} onChange={(event) => setPermission(event.target.value as Lead["permission"])}>
          <option value="unknown">Unknown permission</option>
          <option value="approved">Approved permission</option>
          <option value="denied">Denied / restricted</option>
        </select>
        <select className={fieldClass} value={assignedVaId} onChange={(event) => setAssignedVaId(event.target.value)}>
          <option value="">Unassigned</option>
          {assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
        {error ? <p className="text-sm text-[var(--status-bad)]" role="alert">{error}</p> : null}
        <button type="submit" className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white">Save lead</button>
      </form>
    </aside>
  )
}

function LeadDetailsDrawer({ state, lead, run, onClose }: { state: OsState; lead: Lead; run: RunAction; onClose: () => void }) {
  const assignees = eligibleTaskAssignees(state)
  const contact = state.contacts.find((row) => row.id === lead.contactId)
  const property = state.properties.find((row) => row.id === lead.propertyId)
  const [assignedVaId, setAssignedVaId] = useState(lead.assignedVaId ?? "")
  const [status, setStatus] = useState(lead.status)
  const [motivation, setMotivation] = useState(lead.sellerMotivation ?? "")
  const [error, setError] = useState<string | null>(null)
  const canAssign = state.perspective !== "va"
  return (
    <aside className="fixed inset-y-0 right-0 z-40 w-full overflow-y-auto border-l border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl md:max-w-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{lead.id}</h2>
          <p className="text-sm text-[var(--ink-soft)]">{lead.seller} · {lead.address}</p>
        </div>
        <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={onClose}>Close</button>
      </div>
      <dl className="mt-4 grid gap-2 text-sm">
        <div><dt className="text-[var(--ink-soft)]">Contact ID</dt><dd>{lead.contactId} · {contact?.name ?? lead.seller}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">Property ID</dt><dd>{lead.propertyId} · {property?.address ?? lead.address}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">Source / provenance</dt><dd>{lead.source} · {lead.provenance.sourceType} · {lead.provenance.originalRecordId}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">Permission</dt><dd>{lead.permission}{outreachAllowed(lead.permission, lead.contactRestrictions) ? "" : " · Outreach is not authorized"}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">Score</dt><dd>{lead.qualificationScore ?? "Not scored"} · This is a criteria match, not seller motivation.</dd></div>
        <div><dt className="text-[var(--ink-soft)]">Campaign</dt><dd>{lead.campaignId ?? "None"}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">Deal</dt><dd>{lead.dealId || "No deal yet"}</dd></div>
      </dl>
      <form className="mt-4 grid gap-3" onSubmit={(event) => {
        event.preventDefault()
        void run({ type: "updateLead", leadId: lead.id, status, sellerMotivation: motivation || null }).then((result) => {
          if (!result.ok) setError(result.error)
        })
      }}>
        <select className={fieldClass} value={status} onChange={(event) => setStatus(event.target.value)}>
          {["New", "Assigned", "In review", "Qualified", "Restricted", "Rejected"].map((value) => <option key={value}>{value}</option>)}
        </select>
        <input className={fieldClass} value={motivation} onChange={(event) => setMotivation(event.target.value)} placeholder="Recorded seller motivation, if stated by a person" />
        {canAssign ? (
          <select className={fieldClass} value={assignedVaId} onChange={(event) => setAssignedVaId(event.target.value)}>
            <option value="">Unassigned</option>
            {assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        ) : null}
        {error ? <p className="text-sm text-[var(--status-bad)]" role="alert">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white">Save changes</button>
          {canAssign && assignedVaId ? <button type="button" className="h-11 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void run({ type: "assignLead", leadId: lead.id, assignedVaId })}>Assign VA</button> : null}
        </div>
      </form>
      <details className="mt-4 rounded-2xl border border-[var(--line)] p-3">
        <summary className="cursor-pointer text-sm font-medium">Activity history</summary>
        <ul className="mt-2 grid gap-2 text-sm text-[var(--ink-soft)]">
          {(lead.activity ?? []).length === 0 ? <li>No recorded lead activity yet.</li> : lead.activity.map((row) => <li key={row.id}>{row.createdAt.slice(0, 16)} · {row.text}</li>)}
        </ul>
      </details>
    </aside>
  )
}
