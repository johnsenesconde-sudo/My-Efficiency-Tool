import { useEffect, useMemo, useState, type ReactNode } from "react"
import { DetailDrawer } from "@/components/detail-drawer"
import { Button } from "@/components/ui/button"
import {
  ACTION_STATUSES,
  deadlineText,
  draftClass,
  draftText,
  priorityClass,
  visibleLabels,
} from "@/labels"
import { controlClass } from "@/lib/control"
import { useSession } from "@/session"
import type { ActionStatus, DeskRow } from "@/types"

const PAGE_SIZE = 6
const THREAD_TEXT = "Original thread links connect after the mailbox is linked."

export type ColumnId =
  | "who"
  | "ask"
  | "subject"
  | "deadline"
  | "priority"
  | "department"
  | "draft"
  | "status"
  | "thread"
  | "reason"
  | "queue"
  | "labels"

const HEADINGS: Record<ColumnId, string> = {
  who: "Who",
  ask: "Ask",
  subject: "Subject",
  deadline: "Deadline",
  priority: "Priority",
  department: "Department",
  draft: "Draft",
  status: "Status",
  thread: "Thread",
  reason: "Reason",
  queue: "Queue",
  labels: "Labels",
}

type SortKey = "priority" | "sender" | "status" | "deadline"
type DraftFilter = "" | "verified" | "none" | "blocked"
type DeadlineFilter = "" | "stated" | "none"

const PRIORITY_RANK: Record<string, number> = {
  Critical: 0,
  High: 1,
  "Needs Reply": 2,
  "Needs Approval": 3,
  "To Do": 4,
  "Needs Review": 5,
  "Low Priority": 8,
}

function draftKind(row: DeskRow): DraftFilter {
  if (row.draft?.blocked) return "blocked"
  if (row.draft?.verified) return "verified"
  return "none"
}

function compareRows(a: DeskRow, b: DeskRow, sort: SortKey) {
  const byName = a.conversation.senderName.localeCompare(b.conversation.senderName)
  if (sort === "sender") return byName
  if (sort === "status") return a.action.status.localeCompare(b.action.status) || byName
  if (sort === "deadline") {
    const left = a.conversation.statedDeadline
    const right = b.conversation.statedDeadline
    if (left && !right) return -1
    if (!left && right) return 1
    if (left && right && left !== right) return left.localeCompare(right)
    return byName
  }
  const rank =
    (PRIORITY_RANK[a.conversation.priority] ?? 6) - (PRIORITY_RANK[b.conversation.priority] ?? 6)
  return rank || byName
}

export function RecordList({
  rows,
  columns,
  filters = false,
  editableStatus = false,
  threadHeading = "Thread",
  note,
}: {
  rows: DeskRow[]
  columns: ColumnId[]
  filters?: boolean
  editableStatus?: boolean
  threadHeading?: string
  note?: string
}) {
  const { setStatus, showEmail, hiddenLabels, statusNote } = useSession()
  const [search, setSearch] = useState("")
  const [priority, setPriority] = useState("")
  const [department, setDepartment] = useState("")
  const [sender, setSender] = useState("")
  const [draft, setDraft] = useState<DraftFilter>("")
  const [deadline, setDeadline] = useState<DeadlineFilter>("")
  const [sort, setSort] = useState<SortKey>("priority")
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    setPage(1)
  }, [search, priority, department, sender, draft, deadline, sort])

  const priorities = useMemo(
    () => [...new Set(rows.map((row) => row.conversation.priority))].sort(),
    [rows],
  )
  const departments = useMemo(
    () => [...new Set(rows.map((row) => row.conversation.department))].sort(),
    [rows],
  )
  const senders = useMemo(
    () =>
      [...new Map(rows.map((row) => [row.conversation.senderEmail, row.conversation.senderName])).entries()].sort(
        (a, b) => a[1].localeCompare(b[1]),
      ),
    [rows],
  )

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return rows
      .filter((row) => {
        if (priority && row.conversation.priority !== priority) return false
        if (department && row.conversation.department !== department) return false
        if (sender && row.conversation.senderEmail !== sender) return false
        if (draft && draftKind(row) !== draft) return false
        if (deadline === "stated" && !row.conversation.statedDeadline) return false
        if (deadline === "none" && row.conversation.statedDeadline) return false
        if (!query) return true
        const haystack = [
          row.conversation.senderName,
          row.conversation.senderEmail,
          row.conversation.subject,
          row.conversation.ask,
          row.conversation.department,
          row.conversation.priority,
          ...row.conversation.labels,
          ...row.action.reviewReasons,
        ]
          .join("\n")
          .toLowerCase()
        return haystack.includes(query)
      })
      .sort((a, b) => compareRows(a, b, sort))
  }, [rows, search, priority, department, sender, draft, deadline, sort])

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, pages)
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  const openRow = rows.find((row) => row.conversation.id === openId) ?? null
  const headings = columns.map((column) => (column === "thread" ? threadHeading : HEADINGS[column]))

  return (
    <div>
      {note ? <p className="px-4 pt-3 text-sm text-muted-foreground">{note}</p> : null}
      <p className="sr-only" aria-live="polite">
        {statusNote}
      </p>
      <div className="flex flex-wrap gap-3 px-4 py-3">
        <label className="grid gap-1 text-xs font-medium">
          Search
          <input
            className={`${controlClass} w-44`}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-xs font-medium">
          Sort
          <select
            className={controlClass}
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
          >
            <option value="priority">Priority</option>
            <option value="sender">Sender</option>
            <option value="status">Status</option>
            <option value="deadline">Deadline</option>
          </select>
        </label>
        {filters ? (
          <>
            <Filter label="Priority" value={priority} onChange={setPriority}>
              {priorities.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Filter>
            <Filter label="Department" value={department} onChange={setDepartment}>
              {departments.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Filter>
            <Filter label="Sender" value={sender} onChange={setSender}>
              {senders.map(([email, name]) => (
                <option key={email} value={email}>
                  {name}
                </option>
              ))}
            </Filter>
            <Filter label="Draft" value={draft} onChange={(value) => setDraft(value as DraftFilter)}>
              <option value="verified">Verified draft</option>
              <option value="none">No verified draft</option>
              <option value="blocked">Blocked</option>
            </Filter>
            <Filter
              label="Deadline"
              value={deadline}
              onChange={(value) => setDeadline(value as DeadlineFilter)}
            >
              <option value="stated">Stated</option>
              <option value="none">Not stated</option>
            </Filter>
          </>
        ) : null}
      </div>
      {filtered.length === 0 ? (
        <p className="px-4 py-6 text-sm">No example rows match this filter.</p>
      ) : (
        <>
          <div className="hidden overflow-x-auto border-t md:block">
            <table className="w-full min-w-[64rem] border-collapse text-sm">
              <thead>
                <tr className="border-b text-left">
                  {headings.map((heading) => (
                    <th
                      key={heading}
                      className="px-3 py-2 text-xs font-medium tracking-wide text-muted-foreground uppercase"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.conversation.id} className="border-b align-top">
                    {columns.map((column) => (
                      <td key={column} className="px-3 py-2.5">
                        {renderCell(column, row, {
                          showEmail,
                          hiddenLabels,
                          editableStatus,
                          setStatus,
                          onOpen: () => setOpenId(row.conversation.id),
                        })}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="border-t md:hidden">
            {visible.map((row) => (
              <li key={row.conversation.id} className="border-b px-4 py-3">
                <div className="grid gap-2">
                  {columns.map((column, index) => (
                    <div key={column} className="grid grid-cols-[6.75rem_minmax(0,1fr)] gap-2">
                      <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {headings[index]}
                      </span>
                      <div className="min-w-0">
                        {renderCell(column, row, {
                          showEmail,
                          hiddenLabels,
                          editableStatus,
                          setStatus,
                          onOpen: () => setOpenId(row.conversation.id),
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <p>
              Page {current} of {pages}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={current <= 1}
                onClick={() => setPage(current - 1)}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={current >= pages}
                onClick={() => setPage(current + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
      <DetailDrawer row={openRow} onOpenChange={(open) => { if (!open) setOpenId(null) }} />
    </div>
  )
}

function Filter({
  label,
  value,
  onChange,
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
}) {
  return (
    <label className="grid gap-1 text-xs font-medium">
      {label}
      <select className={controlClass} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Any</option>
        {children}
      </select>
    </label>
  )
}

function renderCell(
  column: ColumnId,
  row: DeskRow,
  ctx: {
    showEmail: boolean
    hiddenLabels: string[]
    editableStatus: boolean
    setStatus: (actionId: string, status: ActionStatus, name: string) => void
    onOpen: () => void
  },
) {
  if (column === "who") {
    return (
      <div>
        <button
          type="button"
          className="text-left font-semibold underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring"
          onClick={ctx.onOpen}
        >
          {row.conversation.senderName}
        </button>
        {ctx.showEmail ? (
          <p className="text-xs break-all text-muted-foreground">{row.conversation.senderEmail}</p>
        ) : null}
      </div>
    )
  }
  if (column === "ask") return <p className="leading-snug">{row.conversation.ask}</p>
  if (column === "subject") return <p className="leading-snug">{row.conversation.subject}</p>
  if (column === "deadline") return <p>{deadlineText(row.conversation.statedDeadline)}</p>
  if (column === "priority") {
    return <p className={priorityClass(row.conversation.priority)}>{row.conversation.priority}</p>
  }
  if (column === "department") return <p>{row.conversation.department}</p>
  if (column === "draft") {
    return <p className={draftClass(row.draft)}>{draftText(row.draft)}</p>
  }
  if (column === "status") {
    if (!ctx.editableStatus) return <p>{row.action.status}</p>
    return (
      <select
        className={controlClass}
        aria-label={`Status for ${row.conversation.senderName}`}
        value={row.action.status}
        onChange={(event) =>
          ctx.setStatus(
            row.action.id,
            event.target.value as ActionStatus,
            row.conversation.senderName,
          )
        }
      >
        {ACTION_STATUSES.map((status) => (
          <option key={status} value={status}>
            {status}
          </option>
        ))}
      </select>
    )
  }
  if (column === "thread") {
    return (
      <button
        type="button"
        disabled
        className="max-w-64 text-left text-xs leading-snug text-muted-foreground disabled:opacity-100"
      >
        {THREAD_TEXT}
      </button>
    )
  }
  if (column === "reason") {
    return <p>{row.action.reviewReasons.join("; ") || "None"}</p>
  }
  if (column === "queue") {
    return (
      <p>{row.action.inActionQueue ? "In action queue" : "Excluded from action queue"}</p>
    )
  }
  const labels = visibleLabels(row.conversation.labels, ctx.hiddenLabels)
  return <p>{labels.length > 0 ? labels.join(", ") : "No visible labels"}</p>
}
