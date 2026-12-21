import { useEffect, useState } from "react"
import { AcquisitionsLab } from "@/command/acquisitions-lab"
import { DeadLeadLab } from "@/command/dead-lead-lab"
import { metrics, visibleNav } from "@/reva-os/engine"
import { FOLDERS } from "@/reva-os/seed"
import type { Deal, OsAction, OsState, Role, ScenarioResult, Task } from "@/reva-os/types"

const MODULES = [
  ["overview", "Overview"],
  ["workspaces", "Client Workspaces"],
  ["leads", "Lead Management"],
  ["acquisitions", "Acquisitions"],
  ["pipeline", "Deal Pipeline"],
  ["underwriting", "Underwriting"],
  ["transactions", "Transaction Coordination"],
  ["tasks", "Tasks and Collaboration"],
  ["approvals", "Approval Center"],
  ["documents", "Document Center"],
  ["notifications", "Notifications"],
  ["automations", "AI Automation Center"],
  ["reports", "Reports and Analytics"],
  ["configuration", "Client Configuration"],
  ["sandbox", "Sandbox and Testing"],
] as const

type ModuleId = (typeof MODULES)[number][0]

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

async function api(path: string, token: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
  })
  const body = await response.json() as { ok: boolean; error?: string; state?: OsState; scenario?: ScenarioResult | null }
  if (!response.ok || !body.ok || !body.state) throw new Error(body.error || "The Real Estate OS request failed.")
  return body
}

export function RealEstateOs({ accessToken }: { accessToken: string }) {
  const [state, setState] = useState<OsState | null>(null)
  const [module, setModule] = useState<ModuleId>("overview")
  const [error, setError] = useState<string | null>(null)
  const [dealId, setDealId] = useState<string | null>(null)
  const [scenario, setScenario] = useState<ScenarioResult | null>(null)

  async function reload() {
    const body = await api("/api/reva-os/state", accessToken)
    setState(body.state!)
  }

  useEffect(() => {
    void reload().catch((err: unknown) => setError(err instanceof Error ? err.message : "Unable to load the sandbox."))
  }, [accessToken])

  async function run(action: OsAction) {
    setError(null)
    try {
      const body = await api("/api/reva-os/action", accessToken, { method: "POST", body: JSON.stringify(action) })
      setState(body.state!)
      if (body.scenario) setScenario(body.scenario)
    } catch (err) {
      setError(err instanceof Error ? err.message : "The sandbox action failed.")
    }
  }

  if (!state) {
    return <p className="text-sm text-[var(--ink-soft)]">{error ?? "Loading Real Estate OS sandbox…"}</p>
  }

  const client = state.clients.find((row) => row.id === state.selectedClientId)!
  const allowed = visibleNav(state.perspective)
  const unread = state.notifications.filter((row) => row.clientId === state.selectedClientId && row.role === state.perspective && !row.read).length
  const deal = state.deals.find((row) => row.id === dealId && row.clientId === state.selectedClientId) ?? null

  return (
    <div className="grid gap-4">
      <section className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-[var(--reva-blue)]">REVA REAL ESTATE OS</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">Sandbox operations</h1>
          </div>
          <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => setModule("notifications")}>
            Notifications {unread}
          </button>
        </div>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-5">
          <BannerItem label="Environment" value="Sandbox" />
          <BannerItem label="Client" value={client.name} />
          <BannerItem label="Perspective" value={labelRole(state.perspective)} />
          <BannerItem label="Automation mode" value={state.automationMode === "mock" ? "Mock" : "Connected Test"} />
          <BannerItem label="Health" value="Local sandbox store ready" />
        </dl>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <label className="grid gap-1 text-sm">Client workspace
            <select className={fieldClass} value={state.selectedClientId} onChange={(event) => void run({ type: "setClient", clientId: event.target.value })}>
              {state.clients.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Perspective
            <select className={fieldClass} value={state.perspective} onChange={(event) => void run({ type: "setPerspective", perspective: event.target.value as Role })}>
              <option value="client">Client</option>
              <option value="va">Virtual Assistant</option>
              <option value="csm">Client Services Manager</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">Automation mode
            <select className={fieldClass} value={state.automationMode} onChange={(event) => void run({ type: "setAutomationMode", mode: event.target.value as OsState["automationMode"] })}>
              <option value="mock">Mock</option>
              <option value="connected_test">Connected Test</option>
            </select>
          </label>
        </div>
        <p className="mt-3 text-xs text-[var(--ink-soft)]">Perspective switching is a sandbox demonstration only. It does not replace sign-in or grant production authorization. All records are fictional synthetic test data.</p>
      </section>

      <div className="flex gap-2 overflow-x-auto">
        {MODULES.filter(([id]) => allowed.includes(id)).map(([id, label]) => (
          <button key={id} type="button" className={`shrink-0 rounded-full px-3 py-2 text-sm ${module === id ? "bg-[var(--surface-2)] text-[var(--reva-blue)]" : "text-[var(--ink-soft)]"}`} onClick={() => setModule(id)}>
            {label}
          </button>
        ))}
      </div>

      {error ? <p className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3 text-sm text-[var(--critical)]">{error}</p> : null}

      {module === "overview" ? <Overview state={state} onOpen={setDealId} /> : null}
      {module === "workspaces" ? <Workspaces state={state} /> : null}
      {module === "leads" ? <LeadTable state={state} onOpen={setDealId} /> : null}
      {module === "acquisitions" ? <AcquisitionsPanel state={state} accessToken={accessToken} onOpen={setDealId} /> : null}
      {module === "pipeline" ? <Pipeline state={state} onOpen={setDealId} onStage={(id, stage) => void run({ type: "changeStage", dealId: id, stage })} /> : null}
      {module === "underwriting" ? <Underwriting state={state} onOpen={setDealId} /> : null}
      {module === "transactions" ? <Transactions state={state} onOpen={setDealId} /> : null}
      {module === "tasks" ? <TasksPanel state={state} run={run} /> : null}
      {module === "approvals" ? <ApprovalsPanel state={state} run={run} /> : null}
      {module === "documents" ? <DocumentsPanel state={state} run={run} /> : null}
      {module === "notifications" ? <NotificationsPanel state={state} run={run} onOpenModule={setModule} /> : null}
      {module === "automations" ? <AutomationsPanel state={state} accessToken={accessToken} /> : null}
      {module === "reports" ? <Reports state={state} /> : null}
      {module === "configuration" ? <Configuration state={state} /> : null}
      {module === "sandbox" ? <SandboxPanel state={state} run={run} scenario={scenario} /> : null}

      {deal ? <DealDrawer state={state} deal={deal} onClose={() => setDealId(null)} run={run} /> : null}
    </div>
  )
}

function BannerItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[var(--line)] px-3 py-2">
      <dt className="text-xs text-[var(--ink-soft)]">{label}</dt>
      <dd className="mt-1 font-medium">{value}</dd>
    </div>
  )
}

function labelRole(role: Role) {
  if (role === "va") return "Virtual Assistant"
  if (role === "csm") return "Client Services Manager"
  return "Client"
}

function clientRows<T extends { clientId: string }>(rows: T[], clientId: string) {
  return rows.filter((row) => row.clientId === clientId)
}

function Overview({ state, onOpen }: { state: OsState; onOpen: (id: string) => void }) {
  const figures = metrics(state)
  const cards = [
    ["Total active leads", figures.activeLeads],
    ["Qualified leads", figures.qualifiedLeads],
    ["Properties under evaluation", figures.evaluating],
    ["Deals under contract", figures.underContract],
    ["Deals closed", figures.closed],
    ["Pending approvals", figures.pendingApprovals],
    ["Overdue tasks", figures.overdueTasks],
    ["Active automations", figures.activeAutomations],
    ["Automation failures", figures.automationFailures],
    ["Pending documents", figures.pendingDocuments],
    ["Blocked transactions", figures.blockedTransactions],
  ] as const
  const attention = state.perspective === "client"
    ? clientRows(state.approvals, state.selectedClientId).filter((row) => row.status === "Pending Review")
    : state.perspective === "va"
      ? clientRows(state.tasks, state.selectedClientId).filter((row) => row.status !== "Completed")
      : clientRows(state.deals, state.selectedClientId).filter((row) => row.blocked)
  return (
    <section className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <article key={label} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <p className="text-sm text-[var(--ink-soft)]">{label}</p>
            <p className="mt-2 text-2xl font-semibold">{value}</p>
          </article>
        ))}
      </div>
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-lg font-semibold">{state.perspective === "client" ? "Requires Your Attention" : state.perspective === "va" ? "My Work Today" : "Management Attention Required"}</h2>
        <div className="mt-3 grid gap-2">
          {attention.length === 0 ? <p className="text-sm text-[var(--ink-soft)]">Nothing is waiting in this perspective.</p> : attention.map((row) => (
            <button key={"id" in row ? row.id : String(row)} type="button" className="rounded-2xl border border-[var(--line)] px-3 py-2 text-left text-sm" onClick={() => "dealId" in row && row.dealId ? onOpen(row.dealId) : "id" in row && String(row.id).startsWith("PR-") || String((row as Deal).id).startsWith("NL-") ? onOpen((row as Deal).id) : undefined}>
              {"title" in row ? `${row.id} ${row.title}` : "type" in row ? `${row.id} ${row.type}` : `${(row as Deal).id} ${(row as Deal).blockedReason}`}
            </button>
          ))}
        </div>
      </article>
      <Charts state={state} />
    </section>
  )
}

function Charts({ state }: { state: OsState }) {
  const deals = clientRows(state.deals, state.selectedClientId)
  const leads = clientRows(state.leads, state.selectedClientId)
  const tasks = clientRows(state.tasks, state.selectedClientId)
  const sources = [...new Set(leads.map((row) => row.source))].map((source) => [source, leads.filter((row) => row.source === source).length] as const)
  const stages = [...new Set(deals.map((row) => row.stage))].map((stage) => [stage, deals.filter((row) => row.stage === stage).length] as const)
  const funnel = [
    ["Leads", leads.length],
    ["Qualified", leads.filter((row) => row.qualified).length],
    ["Under contract", deals.filter((row) => ["Under Contract", "Due Diligence", "Title and Escrow", "Closing Scheduled", "Closed"].includes(row.stage)).length],
    ["Closed", deals.filter((row) => row.stage === "Closed").length],
  ] as const
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <BarCard title="Lead-to-close conversion funnel" rows={funnel} />
      <BarCard title="Deal pipeline distribution" rows={stages} />
      <BarCard title="Marketing source performance" rows={sources} />
      <BarCard title="Task completion" rows={[["Open", tasks.filter((row) => row.status !== "Completed").length], ["Completed", tasks.filter((row) => row.status === "Completed").length]]} />
    </div>
  )
}

function BarCard({ title, rows }: { title: string; rows: readonly (readonly [string, number])[] }) {
  const max = Math.max(1, ...rows.map((row) => row[1]))
  return (
    <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
      <h2 className="text-sm font-medium">{title}</h2>
      <div className="mt-3 grid gap-2">
        {rows.map(([label, value]) => (
          <div key={label}>
            <div className="flex justify-between text-xs text-[var(--ink-soft)]"><span>{label}</span><span>{value}</span></div>
            <div className="mt-1 h-2 rounded-full bg-[var(--surface-2)]"><div className="h-2 rounded-full bg-[var(--reva-blue)]" style={{ width: `${(value / max) * 100}%` }} /></div>
          </div>
        ))}
      </div>
    </article>
  )
}

function Workspaces({ state }: { state: OsState }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {state.clients.map((client) => (
        <article key={client.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
          <h2 className="text-lg font-semibold">{client.name}</h2>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">Synthetic workspace · {client.timezone} · {client.markets.join(", ")}</p>
          <p className="mt-2 text-sm">{state.deals.filter((row) => row.clientId === client.id).length} deals · {state.tasks.filter((row) => row.clientId === client.id).length} tasks</p>
        </article>
      ))}
    </div>
  )
}

function LeadTable({ state, onOpen }: { state: OsState; onOpen: (id: string) => void }) {
  return (
    <Table
      headers={["Lead", "Deal", "Address", "Source", "Permission", "Stage"]}
      rows={clientRows(state.leads, state.selectedClientId).map((row) => [row.id, row.dealId, row.address, row.source, row.permission, row.stage])}
      onRow={(index) => onOpen(clientRows(state.leads, state.selectedClientId)[index].dealId)}
    />
  )
}

function Pipeline({ state, onOpen, onStage }: { state: OsState; onOpen: (id: string) => void; onStage: (id: string, stage: Deal["stage"]) => void }) {
  const config = state.configs.find((row) => row.clientId === state.selectedClientId)
  return (
    <div className="grid gap-3">
      {clientRows(state.deals, state.selectedClientId).map((deal) => (
        <article key={deal.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <button type="button" className="text-left font-medium" onClick={() => onOpen(deal.id)}>{deal.id} · {deal.address}</button>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{deal.stage}{deal.blocked ? ` · Blocked: ${deal.blockedReason}` : ""}</p>
          <select className={`${fieldClass} mt-3`} value={deal.stage} onChange={(event) => onStage(deal.id, event.target.value as Deal["stage"])}>
            {(config?.stages ?? []).concat(["Lost", "Disqualified", "On Hold", "Cancelled"]).map((stage) => <option key={stage}>{stage}</option>)}
          </select>
        </article>
      ))}
    </div>
  )
}

function Underwriting({ state, onOpen }: { state: OsState; onOpen: (id: string) => void }) {
  return (
    <div className="grid gap-3">
      {clientRows(state.deals, state.selectedClientId).filter((row) => row.stage === "Under Evaluation" || row.stage === "Offer Preparation").map((deal) => (
        <article key={deal.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
          <button type="button" className="font-medium" onClick={() => onOpen(deal.id)}>{deal.id}</button>
          <p className="mt-2 text-sm">Asking price: {deal.askingPrice ? `$${deal.askingPrice.toLocaleString()}` : "Not recorded"}</p>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">Proposed analysis uses the recorded asking price only. No ROI or savings figure is calculated.</p>
        </article>
      ))}
    </div>
  )
}

function Transactions({ state, onOpen }: { state: OsState; onOpen: (id: string) => void }) {
  return (
    <div className="grid gap-3">
      {clientRows(state.deals, state.selectedClientId).filter((row) => ["Under Contract", "Due Diligence", "Title and Escrow", "Closing Scheduled"].includes(row.stage) || row.blocked).map((deal) => (
        <article key={deal.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
          <button type="button" className="font-medium" onClick={() => onOpen(deal.id)}>{deal.id} · {deal.stage}</button>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">{deal.blocked ? deal.blockedReason : "No blocking dependency recorded."}</p>
        </article>
      ))}
    </div>
  )
}

function AcquisitionsPanel({ state, accessToken, onOpen }: { state: OsState; accessToken: string; onOpen: (id: string) => void }) {
  return (
    <div className="grid gap-4">
      <LeadTable state={state} onOpen={onOpen} />
      <AcquisitionsLab accessToken={accessToken} projectId="acquisitions-call-analyst" onRun={() => undefined} />
    </div>
  )
}

function TasksPanel({ state, run }: { state: OsState; run: (action: OsAction) => Promise<void> }) {
  const people = clientRows(state.people, state.selectedClientId)
  const tasks = clientRows(state.tasks, state.selectedClientId)
  const [title, setTitle] = useState("Review fictional repair notes")
  const [dealId, setDealId] = useState(clientRows(state.deals, state.selectedClientId)[0]?.id ?? "")
  const va = people.find((row) => row.role === "va")
  return (
    <section className="grid gap-4">
      {state.perspective !== "va" ? (
        <form className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5" onSubmit={(event) => {
          event.preventDefault()
          if (!va) return
          void run({ type: "createTask", title, description: "Created from the sandbox task form.", dealId, assignedTo: va.id, priority: "High", dueAt: "2026-12-23T21:00:00.000Z" })
        }}>
          <h2 className="text-lg font-semibold">Assign a task</h2>
          <input className={fieldClass} value={title} onChange={(event) => setTitle(event.target.value)} />
          <select className={fieldClass} value={dealId} onChange={(event) => setDealId(event.target.value)}>
            {clientRows(state.deals, state.selectedClientId).map((deal) => <option key={deal.id}>{deal.id}</option>)}
          </select>
          <button type="submit" className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white">Create task</button>
        </form>
      ) : null}
      <div className="grid gap-3">
        {tasks.map((task) => <TaskCard key={task.id} task={task} state={state} run={run} />)}
      </div>
      <MessageBox state={state} run={run} />
    </section>
  )
}

function TaskCard({ task, state, run }: { task: Task; state: OsState; run: (action: OsAction) => Promise<void> }) {
  const [evidence, setEvidence] = useState(task.evidence ?? "Synthetic completed work")
  return (
    <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
      <p className="font-medium">{task.id} · {task.title}</p>
      <p className="mt-1 text-sm text-[var(--ink-soft)]">{task.status} · {task.priority} · waiting on {task.waitingOn ?? "nobody"} · {task.dealId}</p>
      <p className="mt-2 text-sm">{task.description}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {state.perspective === "va" ? <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "acknowledgeTask", taskId: task.id })}>Acknowledge</button> : null}
        {state.perspective === "va" ? <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "startTask", taskId: task.id })}>Start</button> : null}
        {state.perspective === "va" ? <button type="button" className="rounded-full bg-[var(--reva-blue)] px-3 py-2 text-sm text-white" onClick={() => void run({ type: "submitTask", taskId: task.id, evidence })}>Submit for review</button> : null}
      </div>
      {state.perspective === "va" ? <input className={`${fieldClass} mt-3`} value={evidence} onChange={(event) => setEvidence(event.target.value)} /> : null}
    </article>
  )
}

function ApprovalsPanel({ state, run }: { state: OsState; run: (action: OsAction) => Promise<void> }) {
  const [comment, setComment] = useState("Reviewed in sandbox.")
  return (
    <div className="grid gap-3">
      {clientRows(state.approvals, state.selectedClientId).map((approval) => (
        <article key={approval.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="font-medium">{approval.id} · {approval.type}</p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{approval.dealId} · {approval.status} · version {approval.version}</p>
          <p className="mt-2 text-sm">{approval.submission}</p>
          {state.perspective === "client" && approval.status === "Pending Review" ? (
            <div className="mt-3 grid gap-2">
              <input className={fieldClass} value={comment} onChange={(event) => setComment(event.target.value)} />
              <div className="flex flex-wrap gap-2">
                <button type="button" className="rounded-full bg-[var(--reva-blue)] px-3 py-2 text-sm text-white" onClick={() => void run({ type: "decideApproval", approvalId: approval.id, decision: "Approved", comment })}>Approve</button>
                <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "decideApproval", approvalId: approval.id, decision: "Revision Requested", comment })}>Request revision</button>
                <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "decideApproval", approvalId: approval.id, decision: "Rejected", comment })}>Reject</button>
              </div>
            </div>
          ) : null}
          {state.perspective === "va" && approval.status === "Pending Review" ? <p className="mt-2 text-sm text-[var(--ink-soft)]">VA perspective cannot approve this request.</p> : null}
        </article>
      ))}
    </div>
  )
}

function DocumentsPanel({ state, run }: { state: OsState; run: (action: OsAction) => Promise<void> }) {
  const deals = clientRows(state.deals, state.selectedClientId)
  const [dealId, setDealId] = useState(deals[0]?.id ?? "")
  const [content, setContent] = useState("SYNTHETIC TEST DOCUMENT")
  return (
    <section className="grid gap-4">
      <form className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5" onSubmit={(event) => {
        event.preventDefault()
        void run({ type: "uploadDocument", dealId, folder: FOLDERS[1], name: "inspection-report.txt", content })
      }}>
        <h2 className="text-lg font-semibold">Upload synthetic document</h2>
        <select className={fieldClass} value={dealId} onChange={(event) => setDealId(event.target.value)}>{deals.map((deal) => <option key={deal.id}>{deal.id}</option>)}</select>
        <textarea className="min-h-24 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm" value={content} onChange={(event) => setContent(event.target.value)} />
        <button type="submit" className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white">Upload to inspections folder</button>
      </form>
      {clientRows(state.documents, state.selectedClientId).map((doc) => (
        <article key={doc.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
          <p className="font-medium">{doc.dealId} · {doc.folder} · {doc.name}</p>
          <p className="mt-1 text-[var(--ink-soft)]">{doc.status} · version {doc.version}</p>
          {doc.content ? <pre className="mt-2 whitespace-pre-wrap text-[var(--ink-soft)]">{doc.content}</pre> : <p className="mt-2 text-[var(--critical)]">Missing required document</p>}
        </article>
      ))}
    </section>
  )
}

function NotificationsPanel({ state, run, onOpenModule }: { state: OsState; run: (action: OsAction) => Promise<void>; onOpenModule: (id: ModuleId) => void }) {
  const rows = state.notifications.filter((row) => row.clientId === state.selectedClientId && row.role === state.perspective)
  return (
    <section className="grid gap-3">
      <button type="button" className="w-fit rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "markAllRead" })}>Mark all as read</button>
      {rows.map((row) => (
        <article key={row.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="font-medium">{row.title}</p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{row.body}</p>
          <p className="mt-1 text-xs text-[var(--ink-soft)]">{row.read ? "Read" : "Unread"} · {row.resolved ? "Resolved" : row.actionRequired ? "Action required" : "Informational"} · {row.createdAt}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "markRead", notificationId: row.id })}>Mark read</button>
            <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => onOpenModule(row.href as ModuleId)}>Open related item</button>
          </div>
        </article>
      ))}
    </section>
  )
}

function AutomationsPanel({ state, accessToken }: { state: OsState; accessToken: string }) {
  return (
    <div className="grid gap-4">
      {state.automations.map((card) => (
        <article key={card.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
          <h2 className="text-lg font-semibold">{card.name}</h2>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">{card.description}</p>
          <p className="mt-2 text-sm">{card.implemented ? card.testingStatus : "Not Implemented"} · {card.version}</p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">Blockers: {card.blockers}</p>
        </article>
      ))}
      {state.automationMode === "connected_test" ? <p className="text-sm text-[var(--ink-soft)]">Connected Test uses the existing authenticated Dead Lead and Acquisitions consoles. A successful HTTP response is not a passed workflow test.</p> : <p className="text-sm text-[var(--ink-soft)]">Mock mode keeps these consoles available for local inspection. Placeholder automations cannot be run.</p>}
      <DeadLeadLab accessToken={accessToken} projectId="dead-lead-reactivation" onRun={() => undefined} />
      <AcquisitionsLab accessToken={accessToken} projectId="acquisitions-call-analyst" onRun={() => undefined} />
    </div>
  )
}

function Reports({ state }: { state: OsState }) {
  const figures = metrics(state)
  const tasks = clientRows(state.tasks, state.selectedClientId)
  const completed = tasks.filter((row) => row.status === "Completed").length
  return (
    <section className="grid gap-3">
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-lg font-semibold">Accountability</h2>
        <p className="mt-2 text-sm">Waiting on Client: {tasks.filter((row) => row.waitingOn === "Client").length}</p>
        <p className="text-sm">Waiting on VA: {tasks.filter((row) => row.waitingOn === "VA").length}</p>
        <p className="text-sm">Waiting on Third Party: {tasks.filter((row) => row.waitingOn === "Third Party").length}</p>
        <p className="text-sm">Blocked deals: {figures.blockedTransactions}</p>
        <p className="text-sm">Awaiting approval: {figures.pendingApprovals}</p>
        <p className="text-sm">Task completion: {completed}/{tasks.length}</p>
        <p className="mt-3 text-sm text-[var(--ink-soft)]">These figures are calculated from sandbox records. No ROI or productivity savings are reported.</p>
      </article>
      <Charts state={state} />
    </section>
  )
}

function Configuration({ state }: { state: OsState }) {
  const config = state.configs.find((row) => row.clientId === state.selectedClientId)
  return (
    <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
      <h2 className="text-lg font-semibold">Client configuration</h2>
      <p className="mt-2 text-sm">Version {config?.version} · {config?.status}</p>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">{config?.notes}</p>
      <p className="mt-3 text-sm">Stages: {config?.stages.join(" → ")}</p>
      <p className="mt-2 text-sm">Escalation hours: first {config?.escalationHours.firstReminder}, second {config?.escalationHours.secondReminder}, CSM {config?.escalationHours.csm}, unresolved {config?.escalationHours.unresolved}</p>
      <p className="mt-3 text-sm text-[var(--ink-soft)]">AI configuration proposals are not published automatically. The configuration assistant remains a human-review placeholder.</p>
    </article>
  )
}

function SandboxPanel({ state, run, scenario }: { state: OsState; run: (action: OsAction) => Promise<void>; scenario: ScenarioResult | null }) {
  return (
    <section className="grid gap-4">
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-lg font-semibold">Simulated clock</h2>
        <p className="mt-2 text-sm">Simulated now: {state.simulatedNow}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "advanceTime", hours: 2 })}>Advance two business hours</button>
          <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "advanceTime", hours: 4 })}>Advance four business hours</button>
          <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "advanceTime", hours: 8 })}>Advance one business day</button>
          <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "resetClock" })}>Reset simulated time</button>
        </div>
      </article>
      <div className="flex flex-wrap gap-2">
        {(["A", "B", "C", "D", "H"] as const).map((id) => (
          <button key={id} type="button" className="rounded-full bg-[var(--reva-blue)] px-3 py-2 text-sm text-white" onClick={() => void run({ type: "runScenario", scenario: id })}>Run scenario {id}</button>
        ))}
        <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => {
          if (window.confirm("Reset sandbox records only? Existing Email Assistant and Command Center data will stay unchanged.")) void run({ type: "resetSandbox", confirm: true })
        }}>Reset sandbox data</button>
      </div>
      {scenario ? (
        <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 text-sm">
          <p className="font-medium">Scenario {scenario.scenario}: {scenario.status}</p>
          <p className="mt-2">Expected: {scenario.expected}</p>
          <p className="mt-1">Actual: {scenario.actual}</p>
          <p className="mt-1 text-[var(--ink-soft)]">{scenario.logs.join(" → ")}</p>
        </article>
      ) : null}
      <p className="text-sm text-[var(--ink-soft)]">Scenarios E, F, and G use the existing Acquisitions and Dead Lead consoles in AI Automation Center. Five9 remains not connected.</p>
    </section>
  )
}

function DealDrawer({ state, deal, onClose, run }: { state: OsState; deal: Deal; onClose: () => void; run: (action: OsAction) => Promise<void> }) {
  const people = state.people
  const name = (id: string) => people.find((row) => row.id === id)?.name ?? id
  return (
    <aside className="fixed inset-y-0 right-0 z-30 w-full max-w-xl overflow-y-auto border-l border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-[var(--ink-soft)]">Universal Deal ID</p>
          <h2 className="text-xl font-semibold">{deal.id}</h2>
        </div>
        <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={onClose}>Close</button>
      </div>
      <dl className="mt-4 grid gap-2 text-sm">
        <div><dt className="text-[var(--ink-soft)]">Property</dt><dd>{deal.address}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">Seller</dt><dd>{deal.seller}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">Stage</dt><dd>{deal.stage}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">Source</dt><dd>{deal.source}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">VA</dt><dd>{name(deal.vaId)}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">Acquisitions</dt><dd>{name(deal.acquisitionsId)}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">Coordinator</dt><dd>{name(deal.coordinatorId)}</dd></div>
      </dl>
      <h3 className="mt-5 font-medium">Tasks</h3>
      {state.tasks.filter((row) => row.dealId === deal.id).map((task) => <p key={task.id} className="mt-1 text-sm">{task.id} · {task.status}</p>)}
      <h3 className="mt-5 font-medium">Documents</h3>
      {state.documents.filter((row) => row.dealId === deal.id).map((doc) => <p key={doc.id} className="mt-1 text-sm">{doc.name} · {doc.status}</p>)}
      <h3 className="mt-5 font-medium">Activity</h3>
      {state.activities.filter((row) => row.dealId === deal.id).map((row) => <p key={row.id} className="mt-1 text-sm">{row.text}</p>)}
      <MessageBox state={state} run={run} dealId={deal.id} />
    </aside>
  )
}

function MessageBox({ state, run, dealId = null }: { state: OsState; run: (action: OsAction) => Promise<void>; dealId?: string | null }) {
  const [body, setBody] = useState("")
  const messages = state.messages.filter((row) => row.clientId === state.selectedClientId && (state.perspective === "csm" || !row.internal) && (!dealId || row.dealId === dealId))
  return (
    <section className="mt-4 grid gap-2">
      <h3 className="font-medium">Conversation</h3>
      {messages.map((row) => <p key={row.id} className="rounded-2xl border border-[var(--line)] px-3 py-2 text-sm">{row.body}</p>)}
      <textarea className="min-h-20 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm" value={body} onChange={(event) => setBody(event.target.value)} />
      <button type="button" className="h-10 w-fit rounded-full bg-[var(--reva-blue)] px-4 text-sm text-white" onClick={() => { void run({ type: "sendMessage", body, dealId, taskId: null, internal: false }); setBody("") }}>Send</button>
    </section>
  )
}

function Table({ headers, rows, onRow }: { headers: string[]; rows: string[][]; onRow: (index: number) => void }) {
  return (
    <div className="overflow-x-auto rounded-3xl border border-[var(--line)] bg-[var(--surface)]">
      <table className="min-w-full text-left text-sm">
        <thead><tr>{headers.map((header) => <th key={header} className="px-3 py-3 font-medium text-[var(--ink-soft)]">{header}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.join("-")} className="border-t border-[var(--line)]">
              {row.map((cell, cellIndex) => (
                <td key={`${cell}-${cellIndex}`} className="px-3 py-3">
                  {cellIndex === 0 ? <button type="button" className="text-[var(--reva-blue)]" onClick={() => onRow(index)}>{cell}</button> : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
