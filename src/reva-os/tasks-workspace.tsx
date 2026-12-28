import { useEffect, useMemo, useState } from "react"
import { approvalsForTask, currentTaskCollaboration, latestRevisionFeedback, latestVaSubmission, taskActivityHistory, taskFeedbackHistory } from "@/reva-os/collaboration"
import { eligibleTaskAssignees, pendingTaskReviews } from "@/reva-os/engine"
import { hasPermission } from "@/reva-os/permissions"
import { ReviewDecisionForm, type RunAction } from "@/reva-os/review-form"
import {
  designatedReviewer,
  filterWorkspaceTasks,
  nextResponsibleLabel,
  taskIsOverdue,
  taskKpis,
  taskRecordKey,
  uniqueWorkspaceTasks,
  type TaskQueueFilter,
  type TaskSort,
} from "@/reva-os/task-workspace"
import type { OsState, Task } from "@/reva-os/types"

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

const FILTERS: { id: TaskQueueFilter; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "all", label: "All tasks" },
  { id: "assigned", label: "Assigned to me" },
  { id: "review", label: "For my review" },
  { id: "waiting", label: "Waiting on others" },
  { id: "progress", label: "In progress" },
  { id: "revision", label: "Revision required" },
  { id: "overdue", label: "Overdue" },
  { id: "completed", label: "Completed" },
]

function personName(state: OsState, id: string) {
  return state.people.find((row) => row.id === id)?.name ?? id
}

function dealLabel(state: OsState, task: Task) {
  if (!task.dealId) return "No linked deal"
  const deal = state.deals.find((row) => row.id === task.dealId && row.clientId === task.clientId)
  return deal ? `${deal.id} · ${deal.address}` : task.dealId
}

function statusTone(state: OsState, task: Task) {
  if (taskIsOverdue(state, task) || task.status === "Blocked") return "bad"
  if (task.status === "Completed") return "ok"
  if (task.status === "Submitted for Review" || task.status === "Revision Required") return "warn"
  return "neutral"
}

function StatusBadge({ state, task }: { state: OsState; task: Task }) {
  const tone = statusTone(state, task)
  const color = tone === "ok" ? "var(--status-ok)" : tone === "warn" ? "var(--status-warn)" : tone === "bad" ? "var(--status-bad)" : "var(--ink-soft)"
  const label = taskIsOverdue(state, task) ? `${task.status} · Overdue` : task.status
  return <span className="inline-flex rounded-full border px-2 py-0.5 text-xs font-medium" style={{ color, borderColor: color }}>{label}</span>
}

export function TasksWorkspace({
  state,
  run,
  submissionsOnly = false,
  focusTaskId = null,
  onFocusConsumed,
}: {
  state: OsState
  run: RunAction
  submissionsOnly?: boolean
  focusTaskId?: string | null
  onFocusConsumed?: () => void
}) {
  const [filter, setFilter] = useState<TaskQueueFilter>("active")
  const [search, setSearch] = useState("")
  const [assigneeId, setAssigneeId] = useState("")
  const [priority, setPriority] = useState("")
  const [sort, setSort] = useState<TaskSort>("due")
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const kpis = taskKpis(state, submissionsOnly)
  const assignees = eligibleTaskAssignees(state)
  const rows = useMemo(
    () => filterWorkspaceTasks(state, { filter, search, assigneeId, priority, sort, submissionsOnly }),
    [state, filter, search, assigneeId, priority, sort, submissionsOnly],
  )
  const focused = focusTaskId ? uniqueWorkspaceTasks(state, submissionsOnly).find((task) => task.id === focusTaskId) ?? null : null
  const selected = focused ?? uniqueWorkspaceTasks(state, submissionsOnly).find((task) => taskRecordKey(task) === selectedKey) ?? null
  const canCreate = state.perspective !== "va" && hasPermission(state, "tasks") && !submissionsOnly

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectedKey(null)
        setCreating(false)
        onFocusConsumed?.()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onFocusConsumed])

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{submissionsOnly ? "My Submissions" : "Tasks and Collaboration"}</h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--ink-soft)]">
            {state.perspective === "va"
              ? "Your assigned work, due dates, revisions, and submissions."
              : state.perspective === "csm"
                ? "Workspace oversight, overdue work, and reviews you are authorized to decide."
                : "Tasks that need your review, outstanding deliverables, and completed work."}
          </p>
        </div>
        {canCreate ? (
          <button type="button" className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white" onClick={() => setCreating(true)}>
            New Task
          </button>
        ) : null}
      </div>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <KpiButton label={state.perspective === "va" ? "My active tasks" : "Active"} value={kpis.active} onClick={() => setFilter("active")} />
        <KpiButton label="For my review" value={kpis.review} onClick={() => setFilter("review")} />
        <KpiButton label="Revision required" value={kpis.revision} tone="warn" onClick={() => setFilter("revision")} />
        <KpiButton label="Overdue" value={kpis.overdue} tone="bad" onClick={() => setFilter("overdue")} />
      </div>

      <div className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`rounded-full border px-3 py-1.5 text-sm ${filter === item.id ? "border-[var(--reva-blue)] bg-[var(--surface-2)] text-[var(--ink)]" : "border-[var(--line)] text-[var(--ink-soft)]"}`}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="grid gap-2 md:grid-cols-4">
          <input className={fieldClass} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, ID, deal, or VA" aria-label="Search tasks" />
          <select className={fieldClass} value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} aria-label="Filter by assignee">
            <option value="">All assignees</option>
            {assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
          <select className={fieldClass} value={priority} onChange={(event) => setPriority(event.target.value)} aria-label="Filter by priority">
            <option value="">All priorities</option>
            {(["Urgent", "High", "Medium", "Low"] as const).map((value) => <option key={value}>{value}</option>)}
          </select>
          <select className={fieldClass} value={sort} onChange={(event) => setSort(event.target.value as TaskSort)} aria-label="Sort tasks">
            <option value="due">Sort by due date</option>
            <option value="priority">Sort by priority</option>
            <option value="status">Sort by status</option>
            <option value="title">Sort by title</option>
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl border border-[var(--line)] bg-[var(--surface)]">
        <div className="hidden grid-cols-[minmax(0,1.6fr)_7rem_8rem_6rem_8rem_9rem_7rem_6.5rem] gap-3 border-b border-[var(--line)] px-4 py-2 text-xs font-medium text-[var(--ink-soft)] md:grid">
          <span>Task</span>
          <span>Deal</span>
          <span>Assigned VA</span>
          <span>Priority</span>
          <span>Status</span>
          <span>Next action</span>
          <span>Due</span>
          <span>Details</span>
        </div>
        {rows.length === 0 ? <p className="px-4 py-6 text-sm text-[var(--ink-soft)]">No tasks match this view.</p> : null}
        {rows.map((task) => {
          const key = taskRecordKey(task)
          const selectedRow = selectedKey === key
          return (
            <button
              key={key}
              type="button"
              className={`grid w-full gap-2 border-b border-[var(--line)] px-4 py-3 text-left last:border-b-0 hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--reva-blue)] md:grid-cols-[minmax(0,1.6fr)_7rem_8rem_6rem_8rem_9rem_7rem_6.5rem] md:items-center ${selectedRow ? "bg-[var(--surface-2)]" : ""}`}
              onClick={() => { onFocusConsumed?.(); setSelectedKey(key) }}
            >
              <span>
                <span className="block font-medium text-[var(--ink)]">{task.title}</span>
                <span className="block text-xs text-[var(--ink-soft)]">{task.id}</span>
              </span>
              <span className="text-sm text-[var(--ink-soft)]">{task.dealId ?? "—"}</span>
              <span className="text-sm">{personName(state, task.assignedTo)}</span>
              <span className="text-sm">{task.priority}</span>
              <StatusBadge state={state} task={task} />
              <span className="text-sm text-[var(--ink-soft)]">{nextResponsibleLabel(state, task)}</span>
              <span className={`text-sm ${taskIsOverdue(state, task) ? "text-[var(--status-bad)]" : "text-[var(--ink-soft)]"}`}>{task.dueAt ? task.dueAt.slice(0, 10) : "—"}</span>
              <span className="text-sm text-[var(--reva-blue)]">Open Details</span>
            </button>
          )
        })}
      </div>

      {creating ? <CreateTaskDrawer state={state} run={run} onClose={() => setCreating(false)} onCreated={(task) => { setCreating(false); setFilter("all"); setSelectedKey(taskRecordKey(task)) }} /> : null}
      {selected ? <TaskDetailsDrawer state={state} task={selected} run={run} onClose={() => { setSelectedKey(null); onFocusConsumed?.() }} /> : null}
    </section>
  )
}

function KpiButton({ label, value, onClick, tone }: { label: string; value: number; onClick: () => void; tone?: "warn" | "bad" }) {
  const color = tone === "bad" ? "var(--status-bad)" : tone === "warn" ? "var(--status-warn)" : "var(--ink)"
  return (
    <button type="button" className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-left hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--reva-blue)]" onClick={onClick}>
      <p className="text-xs text-[var(--ink-soft)]">{label}</p>
      <p className="mt-1 text-2xl font-semibold" style={{ color }}>{value}</p>
    </button>
  )
}

function CreateTaskDrawer({ state, run, onClose, onCreated }: { state: OsState; run: RunAction; onClose: () => void; onCreated: (task: Task) => void }) {
  const deals = state.deals.filter((row) => row.clientId === state.selectedClientId)
  const assignees = eligibleTaskAssignees(state)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [dealId, setDealId] = useState(deals[0]?.id ?? "")
  const [assignedTo, setAssignedTo] = useState(assignees[0]?.id ?? "")
  const [priority, setPriority] = useState<Task["priority"]>("High")
  const [dueAt, setDueAt] = useState("2026-12-30T21:00")
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const selectedDealId = deals.some((deal) => deal.id === dealId) ? dealId : (deals[0]?.id ?? "")
  const selectedAssignee = assignees.some((person) => person.id === assignedTo) ? assignedTo : (assignees[0]?.id ?? "")

  return (
    <aside className="fixed inset-y-0 right-0 z-40 w-full overflow-y-auto border-l border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl md:max-w-xl">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xl font-semibold">New Task</h2>
        <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={onClose}>Close</button>
      </div>
      <form className="mt-4 grid gap-3" onSubmit={(event) => {
        event.preventDefault()
        if (submitting) return
        setFormError(null)
        if (!title.trim()) return setFormError("Task title is required.")
        if (!description.trim()) return setFormError("Task description is required.")
        if (!selectedAssignee) return setFormError("Select a VA in this workspace to assign the task.")
        if (!dueAt || Number.isNaN(Date.parse(dueAt))) return setFormError("A valid task deadline is required.")
        if (deals.length > 0 && !selectedDealId) return setFormError("Select a deal in this workspace.")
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
          const before = new Set(state.tasks.map((row) => row.id))
          const created = result.state.tasks.find((row) => !before.has(row.id) && row.clientId === state.selectedClientId)
          if (created) onCreated(created)
        }).finally(() => setSubmitting(false))
      }}>
        <input className={fieldClass} value={title} onChange={(event) => setTitle(event.target.value)} aria-label="Task title" placeholder="Task title" />
        <textarea className="min-h-20 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm" value={description} onChange={(event) => setDescription(event.target.value)} aria-label="Task description" placeholder="What should the VA complete?" />
        <select className={fieldClass} value={selectedDealId} onChange={(event) => setDealId(event.target.value)} aria-label="Linked deal">
          {deals.length === 0 ? <option value="">No deal in this workspace</option> : null}
          {deals.map((deal) => <option key={deal.id} value={deal.id}>{deal.id} · {deal.address}</option>)}
        </select>
        <select className={fieldClass} value={selectedAssignee} onChange={(event) => setAssignedTo(event.target.value)} aria-label="Assignee">
          {assignees.map((person) => <option key={person.id} value={person.id}>{person.name} · {person.title}</option>)}
        </select>
        <select className={fieldClass} value={priority} onChange={(event) => setPriority(event.target.value as Task["priority"])} aria-label="Priority">
          {(["Low", "Medium", "High", "Urgent"] as const).map((value) => <option key={value}>{value}</option>)}
        </select>
        <input className={fieldClass} type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} aria-label="Deadline" />
        {formError ? <p className="text-sm text-[var(--status-bad)]" role="alert">{formError}</p> : null}
        <button type="submit" disabled={submitting} className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white disabled:opacity-60">{submitting ? "Assigning…" : "Create task"}</button>
      </form>
    </aside>
  )
}

function TaskDetailsDrawer({ state, task, run, onClose }: { state: OsState; task: Task; run: RunAction; onClose: () => void }) {
  const [tab, setTab] = useState<"overview" | "review" | "comments" | "activity">("overview")
  const [evidence, setEvidence] = useState(task.evidence ?? "")
  const [comment, setComment] = useState("")
  const [reviewNotice, setReviewNotice] = useState<string | null>(null)
  const review = pendingTaskReviews(state).find((row) => row.task.id === task.id)
  const reviewer = designatedReviewer(state, task)
  const collaboration = currentTaskCollaboration(state, task)
  const history = taskFeedbackHistory(state, task)
  const activities = taskActivityHistory(state, task)
  const approvals = approvalsForTask(state, task.id, task.clientId)
  const messages = state.messages.filter((row) => row.clientId === task.clientId && row.taskId === task.id && (state.perspective === "csm" || !row.internal))
  const documents = task.dealId ? state.documents.filter((row) => row.clientId === task.clientId && row.dealId === task.dealId) : []
  const canSubmit = state.perspective === "va" && hasPermission(state, "tasks") && ["Not Started", "Assigned", "In Progress", "Revision Required", "Awaiting VA"].includes(task.status)
  const tabs = [
    ["overview", "Overview"],
    ["review", "Submissions and review"],
    ["comments", "Comments and attachments"],
    ["activity", "Activity history"],
  ] as const

  return (
    <aside className="fixed inset-y-0 right-0 z-40 w-full overflow-y-auto border-l border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl md:max-w-xl" aria-label={`${task.id} details`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-[var(--ink-soft)]">{task.id}</p>
          <h2 className="text-xl font-semibold">{task.title}</h2>
        </div>
        <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={onClose}>Close</button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <StatusBadge state={state} task={task} />
        <span className="text-sm text-[var(--ink-soft)]">{nextResponsibleLabel(state, task)}</span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" className={`rounded-full border px-3 py-1.5 text-sm ${tab === id ? "border-[var(--reva-blue)] bg-[var(--surface-2)]" : "border-[var(--line)]"}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <dl className="mt-4 grid gap-2 text-sm">
          <div><dt className="text-[var(--ink-soft)]">Description</dt><dd>{task.description}</dd></div>
          <div><dt className="text-[var(--ink-soft)]">Assigned person</dt><dd>{personName(state, task.assignedTo)}</dd></div>
          <div><dt className="text-[var(--ink-soft)]">Created by</dt><dd>{personName(state, task.createdBy)}</dd></div>
          <div><dt className="text-[var(--ink-soft)]">Due date</dt><dd className={taskIsOverdue(state, task) ? "text-[var(--status-bad)]" : ""}>{task.dueAt}</dd></div>
          <div><dt className="text-[var(--ink-soft)]">Priority</dt><dd>{task.priority}</dd></div>
          <div><dt className="text-[var(--ink-soft)]">Status</dt><dd>{task.status}</dd></div>
          <div><dt className="text-[var(--ink-soft)]">Associated deal</dt><dd>{dealLabel(state, task)}</dd></div>
          <div><dt className="text-[var(--ink-soft)]">Designated reviewer</dt><dd>{reviewer?.name ?? "Unresolved"}</dd></div>
          <div><dt className="text-[var(--ink-soft)]">Next required action</dt><dd>{collaboration.nextAction}</dd></div>
        </dl>
      ) : null}

      {tab === "review" ? (
        <div className="mt-4 grid gap-3">
          <section>
            <h3 className="text-sm font-medium">Latest VA submission</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm">{latestVaSubmission(state, task)?.message || "No VA submission is recorded for this task."}</p>
          </section>
          <section>
            <h3 className="text-sm font-medium">Latest revision comment</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm">{latestRevisionFeedback(state, task)?.message || (task.status === "Revision Required" ? "Revision feedback was not recorded on this historical approval." : "No revision comment is recorded for this task.")}</p>
          </section>
          {reviewNotice ? <p className="text-sm text-[var(--status-ok)]" role="status">{reviewNotice}</p> : null}
          {review && state.perspective !== "va" ? <ReviewDecisionForm state={state} review={review} run={run} allowReject onDecided={setReviewNotice} /> : null}
          {state.perspective === "va" && hasPermission(state, "tasks") ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "acknowledgeTask", taskId: task.id })}>Acknowledge</button>
              <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "startTask", taskId: task.id })}>Start</button>
              {canSubmit ? <button type="button" className="rounded-full bg-[var(--reva-blue)] px-3 py-2 text-sm text-white" onClick={() => void run({ type: "submitTask", taskId: task.id, evidence })}>Submit for review</button> : null}
            </div>
          ) : null}
          {canSubmit ? <input className={fieldClass} value={evidence} onChange={(event) => setEvidence(event.target.value)} aria-label="Submission comment" /> : null}
          <details className="rounded-2xl border border-[var(--line)] p-3">
            <summary className="cursor-pointer text-sm font-medium">Previous submission versions</summary>
            {approvals.length === 0 ? <p className="mt-2 text-sm text-[var(--ink-soft)]">No earlier submission versions are recorded.</p> : approvals.map((approval) => (
              <p key={approval.id} className="mt-2 whitespace-pre-wrap text-sm text-[var(--ink-soft)]">{approval.id} · version {approval.version} · {approval.status} · {approval.submission || "Submission comment was not recorded."}</p>
            ))}
          </details>
          <details className="rounded-2xl border border-[var(--line)] p-3">
            <summary className="cursor-pointer text-sm font-medium">Reviewer decisions</summary>
            {history.length === 0 ? <p className="mt-2 text-sm text-[var(--ink-soft)]">No reviewer decisions are recorded.</p> : history.map((row) => (
              <p key={row.eventId} className="mt-2 whitespace-pre-wrap text-sm text-[var(--ink-soft)]">{row.timestamp ?? "Time not recorded"} · {row.actorName} · {row.actionType.replaceAll("_", " ")}{row.message ? ` · ${row.message}` : ""}</p>
            ))}
          </details>
        </div>
      ) : null}

      {tab === "comments" ? (
        <div className="mt-4 grid gap-3">
          {messages.length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No task comments are recorded.</p> : messages.map((row) => (
            <article key={row.id} className="rounded-2xl border border-[var(--line)] p-3 text-sm">
              <p className="text-xs text-[var(--ink-soft)]">{personName(state, row.fromId)} · {row.createdAt}</p>
              <p className="mt-1 whitespace-pre-wrap">{row.body}</p>
            </article>
          ))}
          <textarea className="min-h-20 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm" value={comment} onChange={(event) => setComment(event.target.value)} aria-label="Task comment" />
          <button type="button" className="h-10 w-fit rounded-full bg-[var(--reva-blue)] px-4 text-sm text-white" onClick={() => { void run({ type: "sendMessage", body: comment, dealId: task.dealId, taskId: task.id, internal: false }); setComment("") }}>Send comment</button>
          <details className="rounded-2xl border border-[var(--line)] p-3">
            <summary className="cursor-pointer text-sm font-medium">Deal documents</summary>
            {documents.length === 0 ? <p className="mt-2 text-sm text-[var(--ink-soft)]">No documents are linked to this deal.</p> : documents.map((doc) => (
              <p key={doc.id} className="mt-2 text-sm text-[var(--ink-soft)]">{doc.name} · {doc.status}</p>
            ))}
          </details>
        </div>
      ) : null}

      {tab === "activity" ? (
        <details className="mt-4 rounded-2xl border border-[var(--line)] p-3">
          <summary className="cursor-pointer text-sm font-medium">Chronological task events</summary>
          {activities.length === 0 ? <p className="mt-2 text-sm text-[var(--ink-soft)]">No activity is recorded for this task.</p> : activities.map((row) => (
            <p key={row.id} className="mt-2 text-sm text-[var(--ink-soft)]">{row.createdAt} · {row.text}</p>
          ))}
        </details>
      ) : null}
    </aside>
  )
}
