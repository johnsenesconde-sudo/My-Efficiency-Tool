import { useEffect, useMemo, useRef, useState } from "react"
import { AcquisitionsLab } from "@/command/acquisitions-lab"
import { DeadLeadLab } from "@/command/dead-lead-lab"
import { Skeleton } from "@/components/ui/skeleton"
import { assignmentFeedback, blockedTaskFeedback, currentTaskCollaboration, documentReviewFeedback, latestVaSubmission, taskActivityHistory } from "@/reva-os/collaboration"
import { actorCanDecideReview, eligibleTaskAssignees, metrics, pendingTaskReviews, visibleNavFor, visibleTaskReviews, workspaceVisiblePendingReviews } from "@/reva-os/engine"
import { notificationNextAction, notificationStateLabel, relatedNotifications, responsiblePersonName, visibleNotifications } from "@/reva-os/notifications"
import { hasPermission } from "@/reva-os/permissions"
import { LeadEnrichmentPanel } from "@/reva-os/lead-enrichment"
import { OsOverview } from "@/reva-os/os-overview"
import { OsToolbar } from "@/reva-os/os-toolbar"
import { FOLDERS } from "@/reva-os/seed"
import type { Deal, OsAction, OsState, ScenarioResult, Task } from "@/reva-os/types"
import { applicableWorkflowForDeal, evaluateStageTransition, stageRequirementsForDeal, workspacePipelineStages } from "@/reva-os/workflow"
import { WorkspacesPanel } from "@/reva-os/workspaces"
import { canAccessPage, canRunAutomationConsoles, navigationContextFromAccess, pageDeniedReason } from "@/accounts/navigation"
import { roleProductCeiling } from "@/accounts/roles"
import type { PlatformRole } from "@/accounts/types"
import { REVA_PAGES, type RevaPageId } from "@/shell/navigation"

export type ModuleId = RevaPageId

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

export function RealEstateOs({
  accessToken,
  demonstration = true,
  platformRole = null,
  products,
  module,
  onModuleChange,
  onMeta,
  onBindClientSelect,
}: {
  accessToken: string
  demonstration?: boolean
  platformRole?: string | null
  products?: { command_center: boolean; email_assistant: boolean; real_estate_os: boolean; account_admin: boolean; integrations: boolean }
  module: ModuleId
  onModuleChange: (id: ModuleId) => void
  onMeta?: (meta: { unread: number; clientId: string; clientName: string; allowed: string[]; health: string; clients: { id: string; name: string }[] }) => void
  onBindClientSelect?: (select: (clientId: string) => void) => void
}) {
  const [state, setState] = useState<OsState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dealId, setDealId] = useState<string | null>(null)
  const [dealScopeClientId, setDealScopeClientId] = useState<string | null>(null)
  const [errorScope, setErrorScope] = useState("")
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
      return { ok: true as const, state: body.state! }
    } catch (err) {
      const message = err instanceof Error ? err.message : "The sandbox action failed."
      setError(message)
      return { ok: false as const, error: message }
    }
  }

  const navContext = navigationContextFromAccess({
    demonstration,
    platformRole: (platformRole as PlatformRole | null) ?? null,
    products: products ?? (platformRole ? roleProductCeiling(platformRole as PlatformRole) : { command_center: demonstration, email_assistant: demonstration, real_estate_os: true, account_admin: demonstration, integrations: demonstration }),
    osPerspective: state?.perspective ?? null,
  }, state)
  const allowed = (state ? visibleNavFor(state) : REVA_PAGES.map((page) => page.id)).filter((id) => canAccessPage(navContext, id) && (demonstration || id !== "sandbox"))
  const allowedKey = allowed.join(",")
  const unread = state
    ? visibleNotifications(state).filter((row) => !row.read).length
    : 0
  const client = state?.clients.find((row) => row.id === state.selectedClientId)
  const health = !state && error ? "Sandbox store unavailable" : state ? "Local sandbox store ready" : "Loading sandbox store"
  const clients = useMemo(
    () => state?.clients.filter((row) => !row.archived).map((row) => ({ id: row.id, name: row.name })) ?? [],
    [state?.clients],
  )
  const runRef = useRef(run)
  useEffect(() => {
    runRef.current = run
  })

  useEffect(() => {
    onMeta?.({
      unread,
      clientId: state?.selectedClientId ?? "",
      clientName: client?.name ?? "Sandbox workspace",
      allowed: allowedKey.split(",").filter(Boolean),
      health,
      clients,
    })
  }, [allowedKey, client?.name, clients, health, onMeta, state?.selectedClientId, unread])

  useEffect(() => {
    onBindClientSelect?.((clientId) => {
      void runRef.current({ type: "setClient", clientId })
    })
  }, [onBindClientSelect])

  useEffect(() => {
    if (state && module !== "profile" && module !== "preferences" && !allowedKey.split(",").includes(module)) onModuleChange("overview")
  }, [allowedKey, module, onModuleChange, state])

  if (state && dealScopeClientId !== state.selectedClientId) {
    setDealScopeClientId(state.selectedClientId)
    if (dealId) setDealId(null)
  }

  const nextErrorScope = `${module}:${state?.selectedClientId ?? ""}:${state?.perspective ?? ""}`
  if (errorScope !== nextErrorScope) {
    setErrorScope(nextErrorScope)
    if (error) setError(null)
  }

  if (!state) {
    return (
      <div className="grid gap-3" aria-busy={!error} aria-live="polite">
        {error ? (
          <p className="reva-panel p-4 text-sm text-[var(--status-bad)]" role="alert">{error}</p>
        ) : (
          <>
            <p className="text-sm text-[var(--ink-soft)]">Loading Real Estate OS sandbox…</p>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-5/6" />
          </>
        )}
      </div>
    )
  }

  const deal = state.deals.find((row) => row.id === dealId && row.clientId === state.selectedClientId) ?? null

  return (
    <div className="grid gap-4">
      <OsToolbar
        state={state}
        unread={unread}
        health={health}
        run={run}
        demonstration={demonstration}
        onNotifications={() => onModuleChange("notifications")}
      />

      {error ? <p className="reva-panel p-3 text-sm text-[var(--status-bad)]" role="alert">{error}</p> : null}

      {!canAccessPage(navContext, module) && module !== "overview" ? <p className="reva-panel p-3 text-sm text-[var(--status-bad)]" role="alert">{pageDeniedReason(navContext, module)}</p> : null}
      {module === "overview" && canAccessPage(navContext, "overview") ? <OsOverview state={state} onOpen={setDealId} platformRole={platformRole} /> : null}
      {module === "workspaces" && canAccessPage(navContext, "workspaces") ? <WorkspacesPanel state={state} run={run} accessToken={accessToken} platformRole={platformRole} demonstration={demonstration} /> : null}
      {module === "leads" && canAccessPage(navContext, "leads") ? <LeadManagementPanel state={state} onOpen={setDealId} accessToken={accessToken} platformRole={platformRole} allowConnectedTest={platformRole === "super_admin" || platformRole === "csm" || demonstration} /> : null}
      {module === "acquisitions" && canAccessPage(navContext, "acquisitions") ? <AcquisitionsPanel state={state} accessToken={accessToken} onOpen={setDealId} allowConsole={canRunAutomationConsoles(navContext)} /> : null}
      {module === "pipeline" && canAccessPage(navContext, "pipeline") ? <Pipeline state={state} onOpen={setDealId} onStage={(id, stage) => void run({ type: "changeStage", dealId: id, stage })} /> : null}
      {module === "underwriting" && canAccessPage(navContext, "underwriting") ? <Underwriting state={state} onOpen={setDealId} /> : null}
      {module === "transactions" && canAccessPage(navContext, "transactions") ? <Transactions state={state} onOpen={setDealId} /> : null}
      {module === "tasks" && canAccessPage(navContext, "tasks") ? <TasksPanel key={`${state.selectedClientId}:${state.perspective}`} state={state} run={run} /> : null}
      {module === "submissions" && canAccessPage(navContext, "submissions") ? <TasksPanel key={`${state.selectedClientId}:${state.perspective}:submissions`} state={state} run={run} submissionsOnly /> : null}
      {module === "approvals" && canAccessPage(navContext, "approvals") ? <ApprovalsPanel key={`${state.selectedClientId}:${state.perspective}`} state={state} run={run} /> : null}
      {module === "documents" && canAccessPage(navContext, "documents") ? <DocumentsPanel key={`${state.selectedClientId}:${state.perspective}`} state={state} run={run} /> : null}
      {module === "notifications" && canAccessPage(navContext, "notifications") ? <NotificationsPanel state={state} run={run} onOpenModule={onModuleChange} allowedPages={allowed} /> : null}
      {module === "automations" && canAccessPage(navContext, "automations") ? <AutomationsPanel state={state} accessToken={accessToken} allowConsoles={canRunAutomationConsoles(navContext)} vaTools={platformRole === "va"} /> : null}
      {module === "reports" && canAccessPage(navContext, "reports") ? <Reports state={state} /> : null}
      {module === "performance" && canAccessPage(navContext, "performance") ? <Reports state={state} performance /> : null}
      {module === "configuration" && canAccessPage(navContext, "configuration") ? <Configuration state={state} /> : null}
      {module === "sandbox" && canAccessPage(navContext, "sandbox") ? <SandboxPanel state={state} run={run} scenario={scenario} /> : null}

      {deal ? <DealDrawer state={state} deal={deal} onClose={() => setDealId(null)} run={run} /> : null}
    </div>
  )
}

function clientRows<T extends { clientId: string }>(rows: T[], clientId: string) {
  return rows.filter((row) => row.clientId === clientId)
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

function LeadTable({ state, onOpen }: { state: OsState; onOpen: (id: string) => void }) {
  return (
    <Table
      headers={["Lead", "Deal", "Address", "Source", "Permission", "Stage"]}
      rows={clientRows(state.leads, state.selectedClientId).map((row) => [row.id, row.dealId, row.address, row.source, row.permission, row.stage])}
      onRow={(index) => onOpen(clientRows(state.leads, state.selectedClientId)[index].dealId)}
    />
  )
}

function LeadManagementPanel({ state, onOpen, accessToken, platformRole, allowConnectedTest }: { state: OsState; onOpen: (id: string) => void; accessToken: string; platformRole: string | null; allowConnectedTest: boolean }) {
  return (
    <div className="grid gap-4">
      <LeadTable state={state} onOpen={onOpen} />
      <LeadEnrichmentPanel accessToken={accessToken} clientId={state.selectedClientId} platformRole={platformRole} allowConnectedTest={allowConnectedTest} />
    </div>
  )
}

function Pipeline({ state, onOpen, onStage }: { state: OsState; onOpen: (id: string) => void; onStage: (id: string, stage: Deal["stage"]) => void }) {
  const deals = clientRows(state.deals, state.selectedClientId)
  const workspaceWorkflow = workspacePipelineStages(state)
  return (
    <div className="grid gap-3">
      {workspaceWorkflow.length === 0 ? (
        <p className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm text-[var(--ink-soft)]">
          {applicableWorkflowForDeal(state, deals[0]?.id ?? "").reason ?? "No published workflow is available for this workspace. Operational stage changes are blocked until a configuration is published."}
        </p>
      ) : null}
      {deals.map((deal) => {
        const workflow = applicableWorkflowForDeal(state, deal.id)
        const nextStage = workflow.stages.find((row) => row.order === (workflow.stages.find((stage) => stage.name === deal.stage)?.order ?? 0) + 1)?.name ?? null
        const evaluation = nextStage ? evaluateStageTransition(state, deal.id, nextStage) : null
        const currentRequirements = stageRequirementsForDeal(state, deal.id, deal.stage)
        return (
          <article key={deal.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <button type="button" className="text-left font-medium" onClick={() => onOpen(deal.id)}>{deal.id} · {deal.address}</button>
            <p className="mt-1 text-sm text-[var(--ink-soft)]">{deal.stage}{deal.blocked ? ` · Blocked: ${deal.blockedReason}` : ""} · workflow version {deal.workflowVersion}</p>
            {workflow.available ? (
              <select className={`${fieldClass} mt-3`} value={deal.stage} onChange={(event) => onStage(deal.id, event.target.value as Deal["stage"])}>
                {workflow.stages.map((stage) => <option key={stage.id} value={stage.name}>{stage.name}</option>)}
              </select>
            ) : (
              <p className="mt-3 text-sm text-[var(--status-bad)]">{workflow.reason}</p>
            )}
            <StageRequirementList title={`Current stage requirements · ${deal.stage}`} items={currentRequirements} />
            {nextStage ? (
              <StageRequirementList
                title={`Next stage · ${nextStage}${evaluation?.responsibleUserName ? ` · Responsible: ${evaluation.responsibleUserName}` : ""}`}
                items={evaluation?.requirements ?? []}
                blockedMessage={evaluation && !evaluation.allowed ? evaluation.error : null}
              />
            ) : null}
          </article>
        )
      })}
    </div>
  )
}

function StageRequirementList({ title, items, blockedMessage = null }: { title: string; items: ReturnType<typeof stageRequirementsForDeal>; blockedMessage?: string | null }) {
  if (!items.length && !blockedMessage) return null
  return (
    <div className="mt-3 grid gap-1">
      <p className="text-xs font-medium text-[var(--ink-soft)]">{title}</p>
      {blockedMessage ? <p className="text-sm text-[var(--status-bad)]">{blockedMessage}</p> : null}
      {items.map((item) => (
        <p key={`${item.kind}:${item.key}`} className={`text-sm ${item.satisfied ? "text-[var(--ink-soft)]" : "text-[var(--status-bad)]"}`}>
          {item.satisfied ? "Complete" : "Missing"} · {item.label}
          {item.responsibleUserName ? ` · ${item.responsibleUserName}` : ""}
          {item.href ? ` · ${item.href}` : ""}
        </p>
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

function AcquisitionsPanel({ state, accessToken, onOpen, allowConsole }: { state: OsState; accessToken: string; onOpen: (id: string) => void; allowConsole: boolean }) {
  return (
    <div className="grid gap-4">
      <LeadTable state={state} onOpen={onOpen} />
      {allowConsole ? <AcquisitionsLab accessToken={accessToken} projectId="acquisitions-call-analyst" onRun={() => undefined} /> : <p className="text-sm text-[var(--ink-soft)]">Acquisition records for this workspace are shown above. Testing consoles and credentials stay in the Super Admin Command Center.</p>}
    </div>
  )
}

type RunAction = (action: OsAction) => Promise<{ ok: true; state: OsState } | { ok: false; error: string }>

function TasksPanel({ state, run, submissionsOnly = false }: { state: OsState; run: RunAction; submissionsOnly?: boolean }) {
  const deals = clientRows(state.deals, state.selectedClientId)
  const tasks = clientRows(state.tasks, state.selectedClientId).filter((task) => !submissionsOnly || ["Submitted for Review", "Revision Required", "Completed"].includes(task.status))
  const assignees = eligibleTaskAssignees(state)
  const people = clientRows(state.people, state.selectedClientId)
  const [title, setTitle] = useState("Review fictional repair notes")
  const [description, setDescription] = useState("Created from the sandbox task form.")
  const [dealId, setDealId] = useState(deals[0]?.id ?? "")
  const [assignedTo, setAssignedTo] = useState(assignees[0]?.id ?? "")
  const [priority, setPriority] = useState<Task["priority"]>("High")
  const [dueAt, setDueAt] = useState("2026-12-23T21:00")
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [formSuccess, setFormSuccess] = useState<string | null>(null)
  const selectedDealId = deals.some((deal) => deal.id === dealId) ? dealId : (deals[0]?.id ?? "")
  const selectedAssignee = assignees.some((person) => person.id === assignedTo) ? assignedTo : (assignees[0]?.id ?? "")
  const personName = (id: string) => people.find((row) => row.id === id)?.name ?? id

  return (
    <section className="grid gap-4">
      {state.perspective !== "va" && hasPermission(state, "tasks") ? (
        <form className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5" onSubmit={(event) => {
          event.preventDefault()
          if (submitting) return
          setFormError(null)
          setFormSuccess(null)
          if (!title.trim()) {
            setFormError("Task title is required.")
            return
          }
          if (!description.trim()) {
            setFormError("Task description is required.")
            return
          }
          if (!selectedAssignee) {
            setFormError("Select a VA in this workspace to assign the task.")
            return
          }
          if (!dueAt || Number.isNaN(Date.parse(dueAt))) {
            setFormError("A valid task deadline is required.")
            return
          }
          if (deals.length > 0 && !selectedDealId) {
            setFormError("Select a deal in this workspace.")
            return
          }
          setSubmitting(true)
          void run({
            type: "createTask",
            title,
            description,
            dealId: selectedDealId || null,
            assignedTo: selectedAssignee,
            priority,
            dueAt: new Date(dueAt).toISOString(),
          }).then((result) => {
            if (!result.ok) {
              setFormError(result.error)
              return
            }
            const created = result.state.tasks[0]
            setFormSuccess(created ? `${created.id} assigned to ${personName(created.assignedTo)}.` : "Task assigned.")
          }).finally(() => setSubmitting(false))
        }}>
          <h2 className="text-lg font-semibold">Assign a task</h2>
          <input className={fieldClass} value={title} onChange={(event) => setTitle(event.target.value)} aria-label="Task title" />
          <textarea className="min-h-20 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm" value={description} onChange={(event) => setDescription(event.target.value)} aria-label="Task description" />
          <select className={fieldClass} value={selectedDealId} onChange={(event) => setDealId(event.target.value)} aria-label="Linked deal">
            {deals.length === 0 ? <option value="">No deal in this workspace</option> : null}
            {deals.map((deal) => <option key={deal.id} value={deal.id}>{deal.id}</option>)}
          </select>
          <select className={fieldClass} value={selectedAssignee} onChange={(event) => setAssignedTo(event.target.value)} aria-label="Assignee">
            {assignees.length === 0 ? <option value="">No VA in this workspace</option> : null}
            {assignees.map((person) => <option key={person.id} value={person.id}>{person.name} · {person.title}</option>)}
          </select>
          <select className={fieldClass} value={priority} onChange={(event) => setPriority(event.target.value as Task["priority"])} aria-label="Priority">
            {(["Low", "Medium", "High", "Urgent"] as const).map((value) => <option key={value}>{value}</option>)}
          </select>
          <input className={fieldClass} type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} aria-label="Deadline" />
          {formError ? <p className="text-sm text-[var(--status-bad)]" role="alert">{formError}</p> : null}
          {formSuccess ? <p className="text-sm text-[var(--status-ok)]" role="status">{formSuccess}</p> : null}
          <button type="submit" disabled={submitting} className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white disabled:opacity-60">{submitting ? "Assigning…" : "Create task"}</button>
        </form>
      ) : null}
      {state.perspective !== "va" ? <TaskReviewQueue state={state} run={run} personName={personName} /> : null}
      <div className="grid gap-3">
        {tasks.map((task) => <TaskCard key={task.id} task={task} state={state} run={run} assigneeName={personName(task.assignedTo)} creatorName={personName(task.createdBy)} />)}
      </div>
      <MessageBox state={state} run={run} />
    </section>
  )
}

function TaskReviewQueue({ state, run, personName }: { state: OsState; run: RunAction; personName: (id: string) => string }) {
  const reviews = visibleTaskReviews(state)
  const [comment, setComment] = useState("Reviewed in sandbox.")
  if (reviews.length === 0) {
    return (
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <h2 className="text-lg font-semibold">Task review</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">No submitted tasks are waiting for this reviewer in the selected workspace.</p>
      </article>
    )
  }
  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-semibold">Task review</h2>
      {reviews.map((review) => (
        <article key={review.approvalId} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="font-medium">{review.task.id} · {review.task.title}</p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{review.task.status} · {review.task.dealId ?? "No linked deal"} · reviewer {review.reviewerId ? personName(review.reviewerId) : "unresolved"}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm">{latestVaSubmission(state, review.task)?.message || review.submission || "VA submission comment was not recorded."}</p>
          {review.blockedReason ? <p className="mt-2 text-sm text-[var(--status-bad)]" role="alert">{review.blockedReason}</p> : null}
          {actorCanDecideReview(state, review) ? (
            <div className="mt-3 grid gap-2">
              <input className={fieldClass} value={comment} onChange={(event) => setComment(event.target.value)} aria-label="Review feedback" />
              <div className="flex flex-wrap gap-2">
                <button type="button" className="rounded-full bg-[var(--reva-blue)] px-3 py-2 text-sm text-white" onClick={() => void run({ type: "decideApproval", approvalId: review.approvalId, decision: "Approved", comment })}>Approve</button>
                <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "decideApproval", approvalId: review.approvalId, decision: "Revision Requested", comment })}>Request revision</button>
              </div>
            </div>
          ) : null}
        </article>
      ))}
    </section>
  )
}

function FeedbackNotice({ title, feedback, missingLabel = "Revision feedback was not recorded on this historical approval." }: { title: string; feedback: { actorName: string; timestamp: string | null; message: string | null; missingLegacyFeedback: boolean; nextAction: string; relatedApprovalId: string | null; relatedDealId: string | null }; missingLabel?: string }) {
  return (
    <div className="mt-3 rounded-2xl border border-[var(--line)] bg-[var(--desk)] p-3">
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-1 text-sm text-[var(--ink-soft)]">{feedback.actorName}{feedback.timestamp ? ` · ${feedback.timestamp}` : ""}{feedback.relatedApprovalId ? ` · ${feedback.relatedApprovalId}` : ""}{feedback.relatedDealId ? ` · ${feedback.relatedDealId}` : ""}</p>
      {feedback.missingLegacyFeedback ? <p className="mt-2 text-sm">{missingLabel}</p> : null}
      {feedback.message ? <p className="mt-2 whitespace-pre-wrap text-sm">{feedback.message}</p> : null}
      <p className="mt-2 text-sm">Next action: {feedback.nextAction}</p>
    </div>
  )
}

function TaskCard({ task, state, run, assigneeName, creatorName }: { task: Task; state: OsState; run: RunAction; assigneeName: string; creatorName: string }) {
  const [evidence, setEvidence] = useState(task.evidence ?? "Synthetic completed work")
  const review = pendingTaskReviews(state).find((row) => row.task.id === task.id)
  const canSubmit = state.perspective === "va" && hasPermission(state, "tasks") && ["Not Started", "Assigned", "In Progress", "Revision Required", "Awaiting VA"].includes(task.status)
  const collaboration = currentTaskCollaboration(state, task)
  const submission = collaboration.submission
  const revision = collaboration.revision
  const decision = collaboration.decision
  const assignment = assignmentFeedback(state, task)
  const blocked = blockedTaskFeedback(state, task)
  const history = collaboration.history
  const activities = taskActivityHistory(state, task)
  return (
    <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
      <p className="font-medium">{task.id} · {task.title}</p>
      <p className="mt-1 text-sm text-[var(--ink-soft)]">{task.status} · {task.priority} · waiting on {task.waitingOn ?? "nobody"} · {task.dealId ?? "No linked deal"}</p>
      <p className="mt-1 text-sm text-[var(--ink-soft)]">Assigned to {assigneeName} · created by {creatorName}</p>
      <p className="mt-2 text-sm">{task.description}</p>
      {assignment && (task.status === "Assigned" || task.status === "Not Started") ? <FeedbackNotice title="Assignment" feedback={assignment} /> : null}
      {submission ? <FeedbackNotice title="VA submission" feedback={submission} missingLabel="VA submission comment was not recorded." /> : null}
      {review?.blockedReason ? <p className="mt-2 text-sm text-[var(--status-bad)]" role="alert">{review.blockedReason}</p> : null}
      {revision ? <FeedbackNotice title="Latest revision feedback" feedback={revision} /> : null}
      {decision && decision.actionType !== "revision_requested" ? <FeedbackNotice title="Latest reviewer decision" feedback={decision} /> : null}
      {blocked ? <FeedbackNotice title="Blocked work" feedback={blocked} /> : null}
      <RelatedReminderList state={state} relatedId={task.id} />
      {history.length > 1 ? (
        <div className="mt-3">
          <p className="text-sm font-medium">Review history</p>
          {history.map((row) => (
            <p key={row.eventId} className="mt-1 whitespace-pre-wrap text-sm text-[var(--ink-soft)]">
              {row.timestamp ?? "Time not recorded"} · {row.actorName} · {row.actionType.replaceAll("_", " ")}{row.message ? ` · ${row.message}` : row.missingLegacyFeedback ? " · Feedback was not recorded." : ""}
            </p>
          ))}
        </div>
      ) : null}
      {activities.length > 0 ? (
        <div className="mt-3">
          <p className="text-sm font-medium">Activity</p>
          {activities.slice(0, 6).map((row) => <p key={row.id} className="mt-1 text-sm text-[var(--ink-soft)]">{row.createdAt} · {row.text}</p>)}
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {state.perspective === "va" && hasPermission(state, "tasks") ? <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "acknowledgeTask", taskId: task.id })}>Acknowledge</button> : null}
        {state.perspective === "va" && hasPermission(state, "tasks") ? <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "startTask", taskId: task.id })}>Start</button> : null}
        {canSubmit ? <button type="button" className="rounded-full bg-[var(--reva-blue)] px-3 py-2 text-sm text-white" onClick={() => void run({ type: "submitTask", taskId: task.id, evidence })}>Submit for review</button> : null}
      </div>
      {canSubmit ? <input className={`${fieldClass} mt-3`} value={evidence} onChange={(event) => setEvidence(event.target.value)} /> : null}
    </article>
  )
}

function ApprovalsPanel({ state, run }: { state: OsState; run: RunAction }) {
  const [comment, setComment] = useState("Reviewed in sandbox.")
  const reviews = visibleTaskReviews(state)
  const visibleIds = new Set(reviews.map((row) => row.approvalId))
  const otherPending = workspaceVisiblePendingReviews(state).filter((row) => !visibleIds.has(row.approvalId))
  const historical = clientRows(state.approvals, state.selectedClientId).filter((approval) => approval.status !== "Pending Review")
  const people = clientRows(state.people, state.selectedClientId)
  const personName = (id: string) => people.find((row) => row.id === id)?.name ?? id
  return (
    <div className="grid gap-3">
      {reviews.length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No eligible task submissions are waiting for this reviewer.</p> : null}
      {reviews.map((review) => (
        <article key={review.approvalId} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="font-medium">{review.task.id} · {review.task.title}</p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{review.approvalId} · {review.task.dealId ?? "No linked deal"} · Pending Review · reviewer {review.reviewerId ? personName(review.reviewerId) : "unresolved"}</p>
          <RelatedReminderList state={state} relatedId={review.approvalId} />
          <RelatedReminderList state={state} relatedId={review.task.id} />
          <p className="mt-2 whitespace-pre-wrap text-sm">{latestVaSubmission(state, review.task)?.message || review.submission || "VA submission comment was not recorded."}</p>
          {review.blockedReason ? <p className="mt-2 text-sm text-[var(--status-bad)]" role="alert">{review.blockedReason}</p> : null}
          {actorCanDecideReview(state, review) ? (
            <div className="mt-3 grid gap-2">
              <input className={fieldClass} value={comment} onChange={(event) => setComment(event.target.value)} aria-label="Approval feedback" />
              <div className="flex flex-wrap gap-2">
                <button type="button" className="rounded-full bg-[var(--reva-blue)] px-3 py-2 text-sm text-white" onClick={() => void run({ type: "decideApproval", approvalId: review.approvalId, decision: "Approved", comment })}>Approve</button>
                <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "decideApproval", approvalId: review.approvalId, decision: "Revision Requested", comment })}>Request revision</button>
                <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "decideApproval", approvalId: review.approvalId, decision: "Rejected", comment })}>Reject</button>
              </div>
            </div>
          ) : null}
          {state.perspective === "va" ? <p className="mt-2 text-sm text-[var(--ink-soft)]">VA perspective cannot approve this request.</p> : null}
        </article>
      ))}
      {otherPending.map((review) => (
        <article key={`workspace-${review.approvalId}`} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="font-medium">{review.task.id} · {review.task.title}</p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{review.approvalId} · {review.task.dealId ?? "No linked deal"} · Pending Review · waiting on {review.reviewerId ? personName(review.reviewerId) : "an authorized reviewer"}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm">{latestVaSubmission(state, review.task)?.message || review.submission || "VA submission comment was not recorded."}</p>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">This submission is visible in the selected workspace. Only the designated reviewer can approve or request a revision.</p>
        </article>
      ))}
      {historical.map((approval) => {
        const task = state.tasks.find((row) => row.id === approval.taskId)
        return (
          <article key={approval.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <p className="font-medium">{task ? `${task.id} · ${task.title}` : `${approval.id} · ${approval.type}`}</p>
            <p className="mt-1 text-sm text-[var(--ink-soft)]">{approval.dealId} · {approval.status} · version {approval.version}</p>
            <p className="mt-2 text-sm">{approval.submission}</p>
            {approval.comments.length > 0 ? approval.comments.map((comment, index) => <p key={`${approval.id}-${index}`} className="mt-2 whitespace-pre-wrap text-sm">{comment}</p>) : approval.status === "Revision Requested" ? <p className="mt-2 text-sm">Revision feedback was not recorded on this historical approval.</p> : null}
          </article>
        )
      })}
    </div>
  )
}

function DocumentsPanel({ state, run }: { state: OsState; run: RunAction }) {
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
        {!hasPermission(state, "documents") ? <p className="text-sm text-[var(--status-bad)]">The current sandbox role does not have documents permission in the active workspace configuration.</p> : null}
        <select className={fieldClass} value={dealId} onChange={(event) => setDealId(event.target.value)}>{deals.map((deal) => <option key={deal.id}>{deal.id}</option>)}</select>
        <textarea className="min-h-24 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm" value={content} onChange={(event) => setContent(event.target.value)} />
        <button type="submit" disabled={!hasPermission(state, "documents")} className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white disabled:opacity-60">Upload to inspections folder</button>
      </form>
      {clientRows(state.documents, state.selectedClientId).map((doc) => {
        const feedback = documentReviewFeedback(state, doc)
        return (
        <article key={doc.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
          <p className="font-medium">{doc.dealId} · {doc.folder} · {doc.name}</p>
          <p className="mt-1 text-[var(--ink-soft)]">{doc.status} · version {doc.version}</p>
          {feedback ? <p className="mt-2 text-sm">Next action: {feedback.nextAction}</p> : null}
          {doc.content ? <pre className="mt-2 whitespace-pre-wrap text-[var(--ink-soft)]">{doc.content}</pre> : <p className="mt-2 text-[var(--critical)]">Missing required document</p>}
        </article>
        )
      })}
    </section>
  )
}

function RelatedReminderList({ state, relatedId }: { state: OsState; relatedId: string }) {
  const rows = relatedNotifications(state, relatedId).filter((row) => row.role === state.perspective || state.perspective === "csm")
  if (rows.length === 0) return null
  return (
    <div className="mt-3 grid gap-1">
      <p className="text-sm font-medium">Related notifications</p>
      {rows.slice(0, 6).map((row) => (
        <p key={row.id} className="text-sm text-[var(--ink-soft)]">
          {row.title} · {notificationStateLabel(row)} · Responsible: {responsiblePersonName(state, row)} · Next action: {notificationNextAction(row)}
        </p>
      ))}
    </div>
  )
}

function NotificationsPanel({ state, run, onOpenModule, allowedPages }: { state: OsState; run: RunAction; onOpenModule: (id: ModuleId) => void; allowedPages: string[] }) {
  const rows = visibleNotifications(state)
  const deferred = state.notifications.filter((row) => row.clientId === state.selectedClientId && row.role === state.perspective && row.deliveryStatus === "deferred" && !row.resolved)
  return (
    <section className="grid gap-3">
      <p className="text-sm text-[var(--ink-soft)]">These are in-app sandbox notices. Reminder and escalation timing is evaluated from published workspace rules when simulated time is advanced or due reminders are evaluated. No production scheduler is running, and no email or SMS is sent.</p>
      {deferred.length > 0 ? <p className="text-sm text-[var(--status-warn)]">{deferred.length} notice{deferred.length === 1 ? " is" : "s are"} deferred until the next configured business-hours window.</p> : null}
      <button type="button" className="w-fit rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "markAllRead" })}>Mark all as read</button>
      {rows.map((row) => (
        <article key={row.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="font-medium">{row.title}</p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{row.body}</p>
          <p className="mt-1 text-xs text-[var(--ink-soft)]">{notificationStateLabel(row)} · {row.actionRequired && !row.resolved ? "Action required" : "Informational"} · {row.createdAt}</p>
          <p className="mt-1 text-xs text-[var(--ink-soft)]">Responsible: {responsiblePersonName(state, row)} · Next action: {notificationNextAction(row)}{row.relatedId ? ` · Related: ${row.relatedId}` : ""}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "markRead", notificationId: row.id })}>Mark read</button>
            {allowedPages.includes(row.href === "deals" ? "pipeline" : row.href) ? <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => onOpenModule((row.href === "deals" ? "pipeline" : row.href) as ModuleId)}>Open related item</button> : null}
          </div>
        </article>
      ))}
    </section>
  )
}

function AutomationsPanel({ state, accessToken, allowConsoles, vaTools }: { state: OsState; accessToken: string; allowConsoles: boolean; vaTools: boolean }) {
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{vaTools ? "AI Tools" : "AI Automation Center"}</h1>
      {state.automations.map((card) => (
        <article key={card.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
          <h2 className="text-lg font-semibold">{card.name}</h2>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">{card.description}</p>
          <p className="mt-2 text-sm">{card.implemented ? card.testingStatus : "Not Implemented"} · {card.version}</p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">Status: {card.blockers}</p>
        </article>
      ))}
      {allowConsoles ? (
        <>
          {state.automationMode === "connected_test" ? <p className="text-sm text-[var(--ink-soft)]">Connected Test uses the existing authenticated Dead Lead and Acquisitions consoles. A successful HTTP response is not a passed workflow test.</p> : <p className="text-sm text-[var(--ink-soft)]">Mock mode keeps these consoles available for local inspection. Placeholder automations cannot be run.</p>}
          <DeadLeadLab accessToken={accessToken} projectId="dead-lead-reactivation" onRun={() => undefined} />
          <AcquisitionsLab accessToken={accessToken} projectId="acquisitions-call-analyst" onRun={() => undefined} />
          <LeadEnrichmentPanel accessToken={accessToken} clientId={state.selectedClientId} platformRole="super_admin" allowConnectedTest />
        </>
      ) : (
        <p className="text-sm text-[var(--ink-soft)]">This view shows authorized operational status only. Testing tools, credentials, integrations, and global execution logs are not available here.</p>
      )}
    </div>
  )
}

function Reports({ state, performance = false }: { state: OsState; performance?: boolean }) {
  const figures = metrics(state)
  const tasks = clientRows(state.tasks, state.selectedClientId)
  const completed = tasks.filter((row) => row.status === "Completed").length
  return (
    <section className="grid gap-3">
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-lg font-semibold">{performance ? "My Performance" : "Accountability"}</h2>
        <p className="mt-2 text-sm">Waiting on Client: {tasks.filter((row) => row.waitingOn === "Client").length}</p>
        <p className="text-sm">Waiting on CSM: {tasks.filter((row) => row.waitingOn === "CSM").length}</p>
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
  const publishedStages = workspacePipelineStages(state)
  return (
    <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
      <h2 className="text-lg font-semibold">Client configuration</h2>
      <p className="mt-2 text-sm">Version {config?.version} · {config?.status}</p>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">{config?.notes}</p>
      <p className="mt-3 text-sm">Published operational stages: {publishedStages.length ? publishedStages.join(" → ") : "No published workflow is available."}</p>
      <p className="mt-2 text-sm">Escalation hours: first {config?.escalationHours.firstReminder}, second {config?.escalationHours.secondReminder}, CSM {config?.escalationHours.csm}, unresolved {config?.escalationHours.unresolved}</p>
      <p className="mt-3 text-sm text-[var(--ink-soft)]">Client Workspaces is now the configuration source for this sandbox. This screen still shows the legacy summary. AI configuration proposals are not published automatically.</p>
    </article>
  )
}

function SandboxPanel({ state, run, scenario }: { state: OsState; run: RunAction; scenario: ScenarioResult | null }) {
  return (
    <section className="grid gap-4">
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-lg font-semibold">Simulated clock</h2>
        <p className="mt-2 text-sm">Simulated now: {state.simulatedNow}</p>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">Advance time and Evaluate due reminders are sandbox testing controls. They use the simulated clock. They are not a continuously running production scheduler.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "advanceTime", hours: 2 })}>Advance two business hours</button>
          <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "advanceTime", hours: 4 })}>Advance four business hours</button>
          <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "advanceTime", hours: 8 })}>Advance one business day</button>
          <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "evaluateNotifications" })}>Evaluate due reminders and escalations</button>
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

function DealWorkflowPanel({ state, deal }: { state: OsState; deal: Deal }) {
  const workflow = applicableWorkflowForDeal(state, deal.id)
  const nextStage = workflow.stages.find((row) => row.order === (workflow.stages.find((stage) => stage.name === deal.stage)?.order ?? 0) + 1)?.name ?? null
  const evaluation = nextStage ? evaluateStageTransition(state, deal.id, nextStage) : null
  return (
    <section className="mt-5 grid gap-2">
      <h3 className="font-medium">Published workflow</h3>
      {workflow.available ? (
        <p className="text-sm text-[var(--ink-soft)]">Version {workflow.workflowVersion} · {workflow.stages.map((row) => row.name).join(" → ")}</p>
      ) : (
        <p className="text-sm text-[var(--status-bad)]">{workflow.reason}</p>
      )}
      <StageRequirementList title={`Current stage · ${deal.stage}`} items={stageRequirementsForDeal(state, deal.id, deal.stage)} />
      {nextStage ? (
        <StageRequirementList
          title={`Next stage · ${nextStage}${evaluation?.responsibleUserName ? ` · Responsible: ${evaluation.responsibleUserName}` : ""}`}
          items={evaluation?.requirements ?? []}
          blockedMessage={evaluation && !evaluation.allowed ? evaluation.error : null}
        />
      ) : null}
    </section>
  )
}

function DealMigratePanel({ state, deal, run }: { state: OsState; deal: Deal; run: RunAction }) {
  const versions = [...new Set(state.configVersions.filter((row) => row.clientId === deal.clientId && row.status === "Published").map((row) => row.version))].sort((a, b) => b - a)
  const [version, setVersion] = useState(String(versions.find((row) => row !== deal.workflowVersion) ?? deal.workflowVersion))
  if (state.perspective !== "csm") {
    return <p className="mt-3 text-xs text-[var(--ink-soft)]">Only the CSM perspective can migrate a deal to another published workflow version.</p>
  }
  if (versions.length === 0) {
    return <p className="mt-3 text-sm text-[var(--ink-soft)]">No published workflow version is available for migration in this workspace.</p>
  }
  return (
    <section className="mt-4 grid gap-2">
      <h3 className="font-medium">Migrate workflow version</h3>
      <p className="text-sm text-[var(--ink-soft)]">Publishing does not move existing deals. A CSM must migrate a deal explicitly. The current stage must exist in the target published version.</p>
      <select className={fieldClass} value={version} onChange={(event) => setVersion(event.target.value)}>
        {versions.map((row) => <option key={row} value={row}>Published version {row}{row === deal.workflowVersion ? " · current" : ""}</option>)}
      </select>
      <button
        type="button"
        className="h-10 w-fit rounded-full border border-[var(--line)] px-4 text-sm"
        onClick={() => void run({ type: "migrateDealWorkflow", dealId: deal.id, version: Number(version) })}
      >
        Migrate deal workflow
      </button>
    </section>
  )
}

function DealDrawer({ state, deal, onClose, run }: { state: OsState; deal: Deal; onClose: () => void; run: RunAction }) {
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
        <div><dt className="text-[var(--ink-soft)]">Workflow version</dt><dd>{deal.workflowVersion}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">Source</dt><dd>{deal.source}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">VA</dt><dd>{name(deal.vaId)}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">Acquisitions</dt><dd>{name(deal.acquisitionsId)}</dd></div>
        <div><dt className="text-[var(--ink-soft)]">Coordinator</dt><dd>{name(deal.coordinatorId)}</dd></div>
      </dl>
      <DealWorkflowPanel state={state} deal={deal} />
      <DealMigratePanel state={state} deal={deal} run={run} />
      <h3 className="mt-5 font-medium">Tasks</h3>
      {state.tasks.filter((row) => row.dealId === deal.id && row.clientId === deal.clientId).map((task) => {
        const collaboration = currentTaskCollaboration(state, task)
        const submission = collaboration.submission?.message
        const revision = collaboration.revision
        return (
          <p key={task.id} className="mt-1 whitespace-pre-wrap text-sm">
            {task.id} · {task.status}
            {submission ? ` · VA: ${submission}` : collaboration.submission?.missingLegacyFeedback ? " · VA submission comment was not recorded." : ""}
            {revision?.message ? ` · Revision: ${revision.message}` : revision?.missingLegacyFeedback ? " · Revision feedback was not recorded." : ""}
          </p>
        )
      })}
      <RelatedReminderList state={state} relatedId={deal.id} />
      <h3 className="mt-5 font-medium">Documents</h3>
      {state.documents.filter((row) => row.dealId === deal.id).map((doc) => (
        <div key={doc.id}>
          <p className="mt-1 text-sm">{doc.name} · {doc.status}</p>
          <RelatedReminderList state={state} relatedId={doc.id} />
        </div>
      ))}
      <h3 className="mt-5 font-medium">Activity</h3>
      {state.activities.filter((row) => row.dealId === deal.id).map((row) => <p key={row.id} className="mt-1 text-sm">{row.text}</p>)}
      <MessageBox state={state} run={run} dealId={deal.id} />
    </aside>
  )
}

function MessageBox({ state, run, dealId = null }: { state: OsState; run: RunAction; dealId?: string | null }) {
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
