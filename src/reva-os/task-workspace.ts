import { canViewTaskCollaboration } from "./collaboration.ts"
import { actorCanDecideReview, pendingTaskReviews, resolveTaskReviewer } from "./engine.ts"
import { actingPerson } from "./permissions.ts"
import type { OsState, Task } from "./types.ts"

export type TaskQueueFilter =
  | "all"
  | "active"
  | "assigned"
  | "review"
  | "waiting"
  | "progress"
  | "revision"
  | "overdue"
  | "completed"

export type TaskSort = "due" | "priority" | "status" | "title"

export type TaskListQuery = {
  filter: TaskQueueFilter
  search: string
  assigneeId: string
  priority: string
  sort: TaskSort
  submissionsOnly?: boolean
}

const PRIORITY_RANK: Record<Task["priority"], number> = { Urgent: 0, High: 1, Medium: 2, Low: 3 }
const ACTIVE_STATUSES = new Set(["Not Started", "Assigned", "In Progress", "Awaiting Client", "Awaiting VA", "Awaiting Third Party", "Submitted for Review", "Revision Required", "Blocked"])

export function taskRecordKey(task: Task) {
  return `${task.clientId}:${task.id}`
}

export function uniqueWorkspaceTasks(state: OsState, submissionsOnly = false) {
  const seen = new Set<string>()
  return state.tasks.filter((task) => {
    if (task.clientId !== state.selectedClientId) return false
    if (!canViewTaskCollaboration(state, task)) return false
    if (state.perspective === "va" && state.actingPersonId && task.assignedTo !== state.actingPersonId) return false
    if (submissionsOnly && !["Submitted for Review", "Revision Required", "Completed"].includes(task.status)) return false
    const key = taskRecordKey(task)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function taskIsActive(task: Task) {
  return ACTIVE_STATUSES.has(task.status)
}

export function taskIsOverdue(state: OsState, task: Task) {
  if (!taskIsActive(task) || !task.dueAt) return false
  return Date.parse(task.dueAt) < Date.parse(state.simulatedNow)
}

export function designatedReviewer(state: OsState, task: Task) {
  const pending = pendingTaskReviews(state).find((row) => row.task.id === task.id)
  if (pending?.reviewerId) {
    return state.people.find((row) => row.id === pending.reviewerId && row.clientId === task.clientId) ?? null
  }
  return resolveTaskReviewer(state, task).reviewer
}

export function taskNeedsMyReview(state: OsState, task: Task) {
  const review = pendingTaskReviews(state).find((row) => row.task.id === task.id)
  return Boolean(review && actorCanDecideReview(state, review))
}

export function taskAssignedToMe(state: OsState, task: Task) {
  const actor = actingPerson(state)
  if (!actor) return false
  if (task.assignedTo === actor.id) return true
  return task.createdBy === actor.id
}

export function nextResponsibleLabel(state: OsState, task: Task) {
  if (task.status === "Completed" || task.status === "Cancelled") return "No further action"
  if (task.status === "Submitted for Review") {
    const reviewer = designatedReviewer(state, task)
    return reviewer ? `Waiting for ${reviewer.name}` : "Waiting for an authorized reviewer"
  }
  if (task.status === "Revision Required" || task.waitingOn === "VA") {
    return state.people.find((row) => row.id === task.assignedTo)?.name ?? "Assigned VA"
  }
  if (task.waitingOn === "Client" || task.waitingOn === "CSM") {
    const reviewer = designatedReviewer(state, task)
    return reviewer?.name ?? task.waitingOn
  }
  return task.waitingOn ?? "No further action"
}

export function filterWorkspaceTasks(state: OsState, query: TaskListQuery) {
  const actor = actingPerson(state)
  const search = query.search.trim().toLowerCase()
  const people = new Map(state.people.map((row) => [row.id, row.name]))
  const rows = uniqueWorkspaceTasks(state, query.submissionsOnly).filter((task) => {
    if (query.filter === "active" && !taskIsActive(task)) return false
    if (query.filter === "assigned" && !taskAssignedToMe(state, task)) return false
    if (query.filter === "review" && !taskNeedsMyReview(state, task)) return false
    if (query.filter === "waiting") {
      if (!taskIsActive(task) || taskNeedsMyReview(state, task)) return false
      if (state.perspective === "va" && actor && task.assignedTo === actor.id && task.status !== "Submitted for Review") return false
    }
    if (query.filter === "progress" && task.status !== "In Progress") return false
    if (query.filter === "revision" && task.status !== "Revision Required") return false
    if (query.filter === "overdue" && !taskIsOverdue(state, task)) return false
    if (query.filter === "completed" && task.status !== "Completed") return false
    if (query.assigneeId && task.assignedTo !== query.assigneeId) return false
    if (query.priority && task.priority !== query.priority) return false
    if (!search) return true
    const haystack = [task.id, task.title, task.dealId ?? "", people.get(task.assignedTo) ?? "", task.status, task.priority].join(" ").toLowerCase()
    return haystack.includes(search)
  })
  return rows.slice().sort((left, right) => {
    if (query.sort === "title") return left.title.localeCompare(right.title) || left.id.localeCompare(right.id)
    if (query.sort === "status") return left.status.localeCompare(right.status) || left.id.localeCompare(right.id)
    if (query.sort === "priority") return PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority] || left.id.localeCompare(right.id)
    const overdue = Number(taskIsOverdue(state, right)) - Number(taskIsOverdue(state, left))
    if (overdue) return overdue
    return Date.parse(left.dueAt) - Date.parse(right.dueAt) || left.id.localeCompare(right.id)
  })
}

export function taskKpis(state: OsState, submissionsOnly = false) {
  const tasks = uniqueWorkspaceTasks(state, submissionsOnly)
  return {
    active: tasks.filter(taskIsActive).length,
    review: tasks.filter((task) => taskNeedsMyReview(state, task)).length,
    revision: tasks.filter((task) => task.status === "Revision Required").length,
    overdue: tasks.filter((task) => taskIsOverdue(state, task)).length,
    progress: tasks.filter((task) => task.status === "In Progress").length,
    completed: tasks.filter((task) => task.status === "Completed").length,
  }
}

export function resolveNotificationTaskId(state: OsState, relatedId: string | undefined) {
  if (!relatedId) return null
  const task = state.tasks.find((row) => row.id === relatedId && row.clientId === state.selectedClientId)
  if (task) return task.id
  const approval = state.approvals.find((row) => row.id === relatedId && row.clientId === state.selectedClientId)
  return approval?.taskId ?? null
}
