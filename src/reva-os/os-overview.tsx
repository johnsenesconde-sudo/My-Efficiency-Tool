import { AlertTriangle, CheckCircle2, CircleDashed, ShieldAlert } from "lucide-react"
import { clientOutstandingTasks, overviewReviewRow, overviewTaskRow, submittedTasksWaitingOnCsm, visibleRevisionTasks } from "@/reva-os/collaboration"
import { metrics, visibleTaskReviews, workspaceVisiblePendingReviews } from "@/reva-os/engine"
import { actionableNotifications, notificationNextAction, notificationStateLabel, responsiblePersonName } from "@/reva-os/notifications"
import { actingPerson } from "@/reva-os/permissions"
import type { Deal, DocumentRecord, OsState } from "@/reva-os/types"
import { applicableWorkflowForClient, workspacePipelineStages } from "@/reva-os/workflow"

function clientRows<T extends { clientId: string }>(rows: T[], clientId: string) {
  return rows.filter((row) => row.clientId === clientId)
}

export function OsOverview({ state, onOpen, platformRole = null }: { state: OsState; onOpen: (id: string) => void; platformRole?: string | null }) {
  const figures = metrics(state)
  const clientId = state.selectedClientId
  const actor = actingPerson(state, clientId)
  const deals = clientRows(state.deals, clientId)
  const documents = clientRows(state.documents, clientId)
  const now = Date.parse(state.simulatedNow)
  const today = state.simulatedNow.slice(0, 10)
  const attention = attentionRows(state)
  const assigned = assignedWork(state, actor?.id)
  const pendingReviews = visibleTaskReviews(state)
  const pendingReviewIds = new Set(pendingReviews.map((row) => row.approvalId))
  const otherPendingReviews = workspaceVisiblePendingReviews(state).filter((row) => !pendingReviewIds.has(row.approvalId))
  const revisionTasks = visibleRevisionTasks(state)
  const pendingReviewRows = pendingReviews.filter((row) => !row.blockedReason)
  const missingDocuments = documents.filter((row) => row.status === "Missing" || row.status === "Revision Required")
  const blockedDeals = deals.filter((row) => row.blocked)
  const workflow = applicableWorkflowForClient(state, clientId)
  const stageOrder = workspacePipelineStages(state, clientId)
  const pipeline = stageOrder
    .map((stage) => [stage, deals.filter((row) => row.stage === stage).length] as const)
    .filter((row) => row[1] > 0)
  const todayWork = assigned.filter((task) => task.dueAt.slice(0, 10) === today || Date.parse(task.dueAt) < now)
  const deadlines = [...assigned].sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
  const missingInfo = missingInformation(state, actor?.id)
  const clientDecisions = pendingReviewRows.filter((row) => !actor || row.reviewerId === actor.id)
  const outstandingRequests = clientOutstandingTasks(state)
  const waitingOnCsm = submittedTasksWaitingOnCsm(state)
  const notices = actionableNotifications(state)

  return (
    <section className="grid gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--ink-soft)]">
          {platformRole === "super_admin"
            ? "Platform-wide management uses the selected workspace figures below. Account Administration remains in Settings."
            : platformRole === "csm"
              ? "Assigned client operations and VA performance for the selected authorized workspace."
              : platformRole === "va"
                ? "Assigned workload and next actions for this VA account."
                : platformRole === "client_admin" || platformRole === "client_team_member"
                  ? "Business outcomes and pending decisions for your company workspace."
                  : "Figures come from the selected sandbox workspace and the current demonstration perspective. A visible screen is not evidence that a workflow, integration, or permission rule is operational."}
        </p>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <KpiGroup
          title="Operational KPIs"
          items={[
            ["Active leads", figures.activeLeads],
            ["Qualified leads", figures.qualifiedLeads],
            ["Under evaluation", figures.evaluating],
            ["Under contract", figures.underContract],
            ["Closed", figures.closed],
            ["Overdue tasks", figures.overdueTasks, figures.overdueTasks > 0 ? "bad" : "ok"],
          ]}
        />
        <KpiGroup
          title="Needs action"
          items={[
            ["Pending approvals", figures.pendingApprovals, figures.pendingApprovals > 0 ? "warn" : "ok"],
            ["Pending documents", figures.pendingDocuments, figures.pendingDocuments > 0 ? "warn" : "ok"],
            ["Blocked transactions", figures.blockedTransactions, figures.blockedTransactions > 0 ? "bad" : "ok"],
            ["Open assigned work", assigned.length, assigned.length > 0 ? "warn" : "ok"],
          ]}
        />
        {platformRole === "client_admin" || platformRole === "client_team_member" || platformRole === "va" ? null : (
        <KpiGroup
          title="Automation"
          items={[
            ["Implemented consoles", figures.activeAutomations],
            ["Unverified or failed checks", figures.automationFailures, figures.automationFailures > 0 ? "warn" : "ok"],
          ]}
          note="Implemented local consoles are not live-verified production automations."
        />
        )}
      </div>

      {state.perspective === "va" ? (
        <div className="grid gap-3 xl:grid-cols-2">
          <QueuePanel
            title="Assigned work"
            empty="No open assigned work is recorded for this VA perspective."
            rows={assigned.map((task) => overviewTaskRow(state, task, now))}
            onOpen={onOpen}
          />
          <QueuePanel
            title="Missing information"
            empty="No missing documents or blocked assigned work are recorded for this VA perspective."
            rows={missingInfo}
            onOpen={onOpen}
          />
          <QueuePanel
            title="Deadlines"
            empty="No open assigned deadlines are recorded."
            rows={deadlines.map((task) => overviewTaskRow(state, task, now))}
            onOpen={onOpen}
          />
          <QueuePanel
            title="Revision required"
            empty="No revision-required tasks are recorded for this VA perspective."
            rows={revisionTasks.map((task) => overviewTaskRow(state, task, now))}
            onOpen={onOpen}
          />
          <QueuePanel
            title="Action items"
            empty="No open VA action items are recorded."
            rows={assigned.filter((task) => task.status !== "Completed").map((task) => overviewTaskRow(state, task, now))}
            onOpen={onOpen}
          />
        </div>
      ) : null}

      {state.perspective === "client" ? (
        <div className="grid gap-3 xl:grid-cols-2">
          <QueuePanel
            title="Decisions"
            empty="No pending decisions are recorded for this client perspective."
            rows={clientDecisions.map((row) => overviewReviewRow(state, row))}
            onOpen={onOpen}
          />
          <QueuePanel
            title="Approvals"
            empty="No approvals are waiting for review."
            rows={pendingReviewRows.map((row) => overviewReviewRow(state, row))}
            onOpen={onOpen}
          />
          <QueuePanel
            title="Outstanding requests"
            empty="No outstanding client requests are recorded."
            rows={outstandingRequests.map((task) => overviewTaskRow(state, task, now))}
            onOpen={onOpen}
          />
          <QueuePanel
            title="Waiting on CSM"
            empty="No submitted tasks are waiting for the CSM reviewer."
            rows={waitingOnCsm.map((task) => overviewTaskRow(state, task, now))}
            onOpen={onOpen}
          />
          <article className="reva-panel p-4">
            <h2 className="text-sm font-medium">Deal progress</h2>
            {deals.length === 0 ? (
              <EmptyNote text="No deals are recorded for this workspace." />
            ) : (
              <ul className="mt-3 grid gap-2">
                {deals.map((deal) => (
                  <li key={deal.id}>
                    <DealButton deal={deal} onOpen={onOpen} />
                  </li>
                ))}
              </ul>
            )}
          </article>
        </div>
      ) : null}

      {state.perspective === "csm" ? (
        <div className="grid gap-3 xl:grid-cols-2">
          <QueuePanel
            title="Task reviews"
            empty="No submitted tasks are waiting in this workspace."
            rows={[...pendingReviews, ...otherPendingReviews].map((row) => overviewReviewRow(state, row))}
            onOpen={onOpen}
          />
        </div>
      ) : null}

      <QueuePanel
        title="Actionable notifications"
        empty="No unresolved notifications are recorded for this perspective."
        rows={notices.map((row) => ({
          id: row.id,
          title: row.title,
          meta: `${notificationStateLabel(row)} · Responsible: ${responsiblePersonName(state, row)} · Next action: ${notificationNextAction(row)}${row.relatedId ? ` · ${row.relatedId}` : ""}`,
          tone: row.kind === "escalation" || !row.read ? "warn" : "ok",
          dealId: row.relatedDealId ?? null,
        }))}
        onOpen={onOpen}
      />

      <div className="grid gap-3 xl:grid-cols-2">
        <QueuePanel
          title="My Work Today"
          empty={`No assigned work is due on the sandbox date ${today}, and no overdue assigned work is open.`}
          rows={todayWork.map((task) => overviewTaskRow(state, task, now))}
          onOpen={onOpen}
        />
        <QueuePanel
          title={state.perspective === "client" ? "Attention and priority queue" : state.perspective === "va" ? "Attention and priority queue" : "Management attention"}
          empty="Nothing is waiting in this perspective."
          rows={attention.map((row) => ({
            id: row.id,
            title: row.title,
            meta: row.meta,
            tone: row.tone,
            dealId: row.dealId,
          }))}
          onOpen={onOpen}
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <article className="reva-panel p-4">
          <h2 className="text-sm font-medium">Deal pipeline visualization</h2>
          {!workflow.available ? (
            <EmptyNote text={workflow.reason ?? "No published workflow is available for this workspace."} />
          ) : deals.length === 0 ? (
            <EmptyNote text="No deals are recorded for this workspace." />
          ) : pipeline.length === 0 ? (
            <EmptyNote text="Deals exist, but none match the published workspace stages." />
          ) : (
            <ul className="mt-3 grid gap-2">
              {pipeline.map(([stage, count]) => {
                const max = Math.max(1, ...pipeline.map((row) => row[1]))
                return (
                  <li key={stage}>
                    <div className="flex justify-between text-xs text-[var(--ink-soft)]">
                      <span>{stage}</span>
                      <span className="font-medium text-[var(--ink)]">{count}</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-[var(--surface-2)]" aria-hidden="true">
                      <div className="h-2 rounded-full bg-[var(--brand-accent)]" style={{ width: `${(count / max) * 100}%` }} />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </article>
        <QueuePanel
          title="Pending approvals"
          empty="No approvals are waiting for review."
          rows={pendingReviewRows.map((row) => overviewReviewRow(state, row))}
          onOpen={onOpen}
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <QueuePanel
          title="Missing documents"
          empty="No missing or revision-required documents are recorded."
          rows={missingDocuments.map((row) => documentRow(row))}
          onOpen={onOpen}
        />
        <article className="reva-panel p-4">
          <h2 className="text-sm font-medium">Blocked transactions</h2>
          {blockedDeals.length === 0 ? (
            <EmptyNote text="No blocked transactions are recorded for this workspace." />
          ) : (
            <ul className="mt-3 grid gap-2">
              {blockedDeals.map((deal) => (
                <li key={deal.id}>
                  <DealButton deal={deal} onOpen={onOpen} />
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>

      <article className="reva-panel p-4">
        <h2 className="text-sm font-medium">Automation health</h2>
        <p className="mt-1 text-xs text-[var(--ink-soft)]">
          Status text is taken from the sandbox automation records. Live n8n, Five9, and production credentials are not treated as healthy here.
        </p>
        {state.automations.length === 0 ? (
          <EmptyNote text="No automation records are loaded." />
        ) : (
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {state.automations.map((card) => {
              const failed = card.implemented && /not verified|failed/i.test(card.testingStatus)
              const tone = !card.implemented ? "inactive" : failed ? "warn" : "ok"
              return (
                <li key={card.id} className="rounded-lg border border-[var(--line)] px-3 py-2">
                  <p className="text-sm font-medium">{card.name}</p>
                  <StatusLine tone={tone} text={card.implemented ? card.testingStatus : "Not Implemented"} />
                  <p className="mt-1 text-xs text-[var(--ink-soft)]">{card.blockers}</p>
                </li>
              )
            })}
          </ul>
        )}
      </article>
    </section>
  )
}

function KpiGroup({
  title,
  items,
  note,
}: {
  title: string
  items: Array<[string, number] | [string, number, "ok" | "warn" | "bad"]>
  note?: string
}) {
  return (
    <article className="reva-panel p-4">
      <h2 className="text-sm font-medium">{title}</h2>
      <dl className="mt-3 grid grid-cols-2 gap-3">
        {items.map(([label, value, tone]) => (
          <div key={label}>
            <dt className="text-xs text-[var(--ink-soft)]">{label}</dt>
            <dd className={`mt-1 text-xl font-semibold tracking-tight ${tone === "bad" ? "text-[var(--status-bad)]" : tone === "warn" ? "text-[var(--status-warn)]" : ""}`}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {note ? <p className="mt-3 text-xs text-[var(--ink-soft)]">{note}</p> : null}
    </article>
  )
}

function QueuePanel({
  title,
  empty,
  rows,
  onOpen,
}: {
  title: string
  empty: string
  rows: Array<{ id: string; title: string; meta: string; tone: "ok" | "warn" | "bad"; dealId: string | null }>
  onOpen: (id: string) => void
}) {
  return (
    <article className="reva-panel p-4">
      <h2 className="text-sm font-medium">{title}</h2>
      {rows.length === 0 ? (
        <EmptyNote text={empty} />
      ) : (
        <ul className="mt-3 grid gap-2">
          {rows.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className="reva-focus w-full rounded-lg border border-[var(--line)] px-3 py-2 text-left hover:bg-[var(--surface-2)]"
                onClick={() => {
                  if (row.dealId) onOpen(row.dealId)
                }}
              >
                <span className="text-sm font-medium">{row.title}</span>
                <StatusLine tone={row.tone} text={row.meta} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

function DealButton({ deal, onOpen }: { deal: Deal; onOpen: (id: string) => void }) {
  return (
    <button type="button" className="reva-focus w-full rounded-lg border border-[var(--line)] px-3 py-2 text-left text-sm hover:bg-[var(--surface-2)]" onClick={() => onOpen(deal.id)}>
      <span className="font-medium">{deal.id}</span>
      <span className="mt-1 block text-xs text-[var(--ink-soft)]">{deal.address} · {deal.stage}</span>
      {deal.blocked ? <StatusLine tone="bad" text={deal.blockedReason || "Blocked"} /> : <StatusLine tone="ok" text="Not blocked" />}
    </button>
  )
}

function StatusLine({ tone, text }: { tone: "ok" | "warn" | "bad" | "inactive"; text: string }) {
  const color = tone === "ok" ? "var(--status-ok)" : tone === "warn" ? "var(--status-warn)" : tone === "bad" ? "var(--status-bad)" : "var(--status-inactive)"
  const Icon = tone === "ok" ? CheckCircle2 : tone === "warn" ? AlertTriangle : tone === "bad" ? ShieldAlert : CircleDashed
  return (
    <span className="mt-1 flex items-start gap-1.5 text-xs" style={{ color }}>
      <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <span className="whitespace-pre-wrap break-words">{text}</span>
    </span>
  )
}

function EmptyNote({ text }: { text: string }) {
  return <p className="mt-3 text-sm text-[var(--ink-soft)]">{text}</p>
}

function attentionRows(state: OsState) {
  if (state.perspective === "client") {
    const reviews = visibleTaskReviews(state).map((row) => overviewReviewRow(state, row))
    const waitingOnCsm = submittedTasksWaitingOnCsm(state).map((task) => overviewTaskRow(state, task))
    return [...reviews, ...waitingOnCsm]
  }
  if (state.perspective === "csm") {
    const own = visibleTaskReviews(state)
    const ownIds = new Set(own.map((row) => row.approvalId))
    return [...own, ...workspaceVisiblePendingReviews(state).filter((row) => !ownIds.has(row.approvalId))].map((row) => overviewReviewRow(state, row))
  }
  if (state.perspective === "va") {
    return clientRows(state.tasks, state.selectedClientId)
      .filter((row) => row.status !== "Completed")
      .map((row) => overviewTaskRow(state, row))
  }
  return clientRows(state.deals, state.selectedClientId)
    .filter((row) => row.blocked)
    .map((row) => ({
      id: row.id,
      title: row.id,
      meta: row.blockedReason || "Blocked",
      tone: "bad" as const,
      dealId: row.id,
    }))
}

function workspaceVaIds(state: OsState) {
  return new Set(state.people.filter((person) => person.clientId === state.selectedClientId && person.role === "va").map((person) => person.id))
}

function assignedWork(state: OsState, actorId: string | undefined) {
  const open = clientRows(state.tasks, state.selectedClientId).filter((row) => row.status !== "Completed" && row.status !== "Cancelled")
  if (state.perspective === "csm") return open
  if (state.perspective === "client") return open.filter((row) => row.assignedTo === actorId || row.waitingOn === "Client" || row.status === "Submitted for Review")
  const vaIds = workspaceVaIds(state)
  return open.filter((row) => state.actingPersonId ? row.assignedTo === actorId : vaIds.has(row.assignedTo))
}

function missingInformation(state: OsState, actorId: string | undefined) {
  const deals = clientRows(state.deals, state.selectedClientId)
  const vaIds = workspaceVaIds(state)
  const assignedDealIds = new Set(
    deals.filter((deal) => state.perspective === "va" ? (state.actingPersonId ? (deal.vaId === actorId || deal.coordinatorId === actorId || deal.acquisitionsId === actorId) : (vaIds.has(deal.vaId) || vaIds.has(deal.coordinatorId) || vaIds.has(deal.acquisitionsId))) : (!actorId || deal.vaId === actorId || deal.coordinatorId === actorId || deal.acquisitionsId === actorId)).map((deal) => deal.id),
  )
  const docs = clientRows(state.documents, state.selectedClientId)
    .filter((row) => (row.status === "Missing" || row.status === "Revision Required") && assignedDealIds.has(row.dealId))
    .map((row) => documentRow(row))
  const blocked = clientRows(state.tasks, state.selectedClientId)
    .filter((row) => (state.perspective === "va" ? (state.actingPersonId ? row.assignedTo === actorId : vaIds.has(row.assignedTo)) : row.assignedTo === actorId) && (row.status === "Blocked" || row.status === "Revision Required"))
    .map((task) => overviewTaskRow(state, task))
  return [...docs, ...blocked]
}

function documentRow(row: DocumentRecord) {
  return {
    id: row.id,
    title: `${row.dealId} · ${row.name}`,
    meta: `${row.folder} · ${row.status}`,
    tone: row.status === "Missing" ? "bad" as const : "warn" as const,
    dealId: row.dealId,
  }
}
