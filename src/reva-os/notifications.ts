import type {
  Notification,
  NotificationRelatedType,
  NotificationRule,
  OsState,
  TeamRole,
  WorkspaceConfig,
} from "./types.ts"

export const SUPPORTED_NOTIFICATION_TRIGGERS = [
  "config.published",
  "config.review",
  "workspace.created",
  "sop.proposal",
  "task.assigned",
  "task.deadline",
  "task.overdue",
  "approval.pending",
  "task.revision",
  "document.outstanding",
  "deal.blocked",
  "escalation",
] as const

export type EscalationInterpretation = {
  supported: boolean
  recipientRole: "csm" | null
  condition: "unpublished_changes" | "review_overdue" | "still_outstanding" | null
  label: string
}

type OutstandingItem = {
  trigger: string
  relatedType: NotificationRelatedType
  relatedId: string
  relatedDealId: string | null
  startedAt: string
  responsibleUserId: string | null
  nextAction: string
  title: string
  body: string
  href: string
}

function id(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`
}

function currentConfig(state: OsState, clientId: string) {
  return state.workspaceConfigs.find((row) => row.clientId === clientId) ?? null
}

export function applicableNotificationConfig(state: OsState, clientId: string): WorkspaceConfig | null {
  const current = currentConfig(state, clientId)
  if (!current) return null
  if (current.status === "Published") return current
  const published = [...state.configVersions]
    .filter((row) => row.clientId === clientId && row.status === "Published")
    .sort((left, right) => right.version - left.version)[0]
  return published?.snapshot ?? null
}

export function interpretEscalationRule(text: string): EscalationInterpretation {
  const value = text.trim()
  if (!value) return { supported: false, recipientRole: null, condition: null, label: "No escalation rule is stored." }
  const notifyCsm = /notify\s+csm/i.test(value)
  if (notifyCsm && /unpublished changes remain/i.test(value)) {
    return { supported: true, recipientRole: "csm", condition: "unpublished_changes", label: value }
  }
  if (notifyCsm && /review is overdue/i.test(value)) {
    return { supported: true, recipientRole: "csm", condition: "review_overdue", label: value }
  }
  if (notifyCsm) {
    return {
      supported: true,
      recipientRole: "csm",
      condition: "still_outstanding",
      label: `${value} Executed as: notify CSM while the related item remains outstanding after the reminder interval.`,
    }
  }
  return { supported: false, recipientRole: null, condition: null, label: `Unsupported escalation rule: ${value}` }
}

export function timezoneSupported(timeZone: string) {
  try {
    Intl.DateTimeFormat("en-US", { timeZone }).format(new Date())
    return true
  } catch {
    return false
  }
}

export function zonedParts(iso: string, timeZone: string) {
  if (!timezoneSupported(timeZone)) return null
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "long",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(iso)).map((part) => [part.type, part.value]),
  )
  return {
    weekday: parts.weekday,
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  }
}

function parseClock(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

export function isBusinessOpen(config: WorkspaceConfig, iso: string) {
  const zone = config.profile.timezone
  if (!timezoneSupported(zone)) return false
  const parts = zonedParts(iso, zone)
  if (!parts) return false
  if (!config.profile.operatingDays.includes(parts.weekday)) return false
  if (config.profile.holidayCalendar.some((row) => row.date === parts.date)) return false
  const start = parseClock(config.profile.businessHours.start)
  const end = parseClock(config.profile.businessHours.end)
  if (start == null || end == null) return false
  const minutes = parts.hour * 60 + parts.minute
  return minutes >= start && minutes < end
}

export function nextBusinessOpen(config: WorkspaceConfig, iso: string) {
  if (isBusinessOpen(config, iso)) return iso
  const start = Date.parse(iso)
  const step = 15 * 60 * 1000
  for (let index = 1; index <= 14 * 24 * 4; index += 1) {
    const candidate = new Date(start + index * step).toISOString()
    if (isBusinessOpen(config, candidate)) return candidate
  }
  return null
}

export function elapsedRuleHours(config: WorkspaceConfig, fromIso: string, toIso: string, businessHoursOnly: boolean) {
  const from = Date.parse(fromIso)
  const to = Date.parse(toIso)
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return 0
  if (!businessHoursOnly) return (to - from) / 36e5
  let counted = 0
  const step = 15 * 60 * 1000
  for (let time = from; time < to; time += step) {
    if (isBusinessOpen(config, new Date(time).toISOString())) counted += Math.min(step, to - time)
  }
  return counted / 36e5
}

export function notificationDelivered(row: Notification) {
  return row.deliveryStatus !== "deferred"
}

export function notificationStateLabel(row: Notification) {
  const parts = [
    row.read ? "Read" : "Unread",
    row.resolved ? "Resolved" : "Unresolved",
  ]
  if (row.kind === "escalation" || /escalat/i.test(row.title) || row.dedupeKey.includes("escalation")) parts.push("Escalated")
  if (row.deliveryStatus === "deferred") parts.push("Deferred until business hours")
  if (row.kind === "reminder") parts.push("Reminder")
  return parts.join(" · ")
}

export function relatedNotifications(state: OsState, relatedId: string, clientId = state.selectedClientId) {
  return state.notifications.filter((row) =>
    row.clientId === clientId
    && notificationDelivered(row)
    && (row.relatedId === relatedId || row.dedupeKey.includes(relatedId) || row.body.includes(relatedId) || row.title.includes(relatedId)),
  )
}

export function notificationBelongsToActor(state: OsState, row: { role: OsState["perspective"]; userId: string }) {
  if (row.userId === "account-request") return Boolean(state.accessAccountId || !state.actingPersonId)
  if (state.actingPersonId) return row.userId === state.actingPersonId
  if (state.accessAccountId) return false
  return row.role === state.perspective
}

export function visibleNotifications(state: OsState) {
  return state.notifications.filter((row) =>
    row.clientId === state.selectedClientId
    && notificationDelivered(row)
    && notificationBelongsToActor(state, row),
  )
}

export function actionableNotifications(state: OsState) {
  return visibleNotifications(state).filter((row) => !row.resolved)
}

function personForTeamRole(state: OsState, clientId: string, teamRole: TeamRole) {
  return state.people.find((row) => row.clientId === clientId && row.teamRole === teamRole)
    ?? state.people.find((row) => row.clientId === clientId && row.role === (teamRole === "csm" ? "csm" : teamRole === "va" || teamRole === "acquisition_specialist" || teamRole === "transaction_coordinator" ? "va" : "client"))
    ?? null
}

function ruleFor(config: WorkspaceConfig | null, trigger: string) {
  return config?.notificationRules.find((row) => row.eventTrigger === trigger) ?? null
}

function canDeliverNow(config: WorkspaceConfig | null, rule: NotificationRule | null, iso: string) {
  if (!rule?.businessHoursOnly) return { deliver: true, deferred: false, reason: null as string | null }
  if (!config) return { deliver: true, deferred: false, reason: null }
  if (!timezoneSupported(config.profile.timezone)) {
    return { deliver: false, deferred: true, reason: `Timezone ${config.profile.timezone} is unsupported. Business-hours delivery cannot be evaluated.` }
  }
  if (isBusinessOpen(config, iso)) return { deliver: true, deferred: false, reason: null }
  return { deliver: false, deferred: true, reason: "Deferred until the next configured business-hours window." }
}

function upsertNotification(state: OsState, input: Omit<Notification, "id" | "read" | "resolved" | "createdAt"> & { createdAt?: string }) {
  const existing = state.notifications.find((row) => row.dedupeKey === input.dedupeKey && !row.resolved)
  if (existing) {
    if (existing.deliveryStatus === "deferred" && input.deliveryStatus !== "deferred") {
      existing.deliveryStatus = "delivered"
      existing.createdAt = state.simulatedNow
    }
    return existing
  }
  const notification: Notification = {
    ...input,
    id: id("N"),
    read: false,
    resolved: false,
    createdAt: input.createdAt ?? state.simulatedNow,
  }
  state.notifications.unshift(notification)
  return notification
}

export function notifyWorkspaceEvent(
  state: OsState,
  clientId: string,
  trigger: string,
  title: string,
  body: string,
  options: { allowUnpublished?: boolean; relatedType?: NotificationRelatedType; relatedId?: string; relatedDealId?: string | null; nextAction?: string } = {},
) {
  const published = applicableNotificationConfig(state, clientId)
  const current = currentConfig(state, clientId)
  const config = published ?? (options.allowUnpublished ? current : null)
  const rule = ruleFor(config, trigger)
  const roles = rule?.recipients ?? (["csm"] as TeamRole[])
  const delivery = canDeliverNow(config, rule, state.simulatedNow)
  for (const teamRole of roles) {
    const person = personForTeamRole(state, clientId, teamRole)
    if (!person) continue
    const dedupeKey = `${trigger}:${clientId}:${person.id}:${config?.version ?? current?.version ?? 0}`
    upsertNotification(state, {
      clientId,
      userId: person.id,
      role: person.role,
      title,
      body: delivery.deferred ? `${body} ${delivery.reason}` : body,
      priority: rule?.priority ?? "Medium",
      actionRequired: true,
      href: "workspaces",
      dedupeKey,
      kind: "notice",
      deliveryStatus: delivery.deferred ? "deferred" : "delivered",
      relatedType: options.relatedType ?? "workspace",
      relatedId: options.relatedId ?? clientId,
      relatedDealId: options.relatedDealId ?? null,
      responsibleUserId: person.id,
      nextAction: options.nextAction ?? "Review the workspace configuration.",
      ruleId: rule?.id,
      eventTrigger: trigger,
    })
  }
}

function outstandingItems(state: OsState, clientId: string, config: WorkspaceConfig): OutstandingItem[] {
  const items: OutstandingItem[] = []
  const current = currentConfig(state, clientId)
  if (current && current.publishedVersion != null && current.status !== "Published") {
    items.push({
      trigger: "config.published",
      relatedType: "workspace",
      relatedId: clientId,
      relatedDealId: null,
      startedAt: current.changeHistory[0]?.at ?? state.simulatedNow,
      responsibleUserId: state.people.find((row) => row.clientId === clientId && row.role === "csm")?.id ?? null,
      nextAction: "Review and publish the outstanding workspace changes.",
      title: "Unpublished workspace changes remain",
      body: `${clientId} has unpublished configuration changes after a published version.`,
      href: "workspaces",
    })
  }
  if (current?.status === "Under Review") {
    items.push({
      trigger: "config.review",
      relatedType: "workspace",
      relatedId: clientId,
      relatedDealId: null,
      startedAt: current.changeHistory.find((row) => /review/i.test(row.text))?.at ?? state.simulatedNow,
      responsibleUserId: state.people.find((row) => row.clientId === clientId && row.role === "client")?.id ?? null,
      nextAction: "Approve or return the configuration under review.",
      title: "Configuration review outstanding",
      body: `${clientId} configuration is still waiting for review.`,
      href: "workspaces",
    })
  }
  for (const task of state.tasks.filter((row) => row.clientId === clientId && row.status !== "Completed" && row.status !== "Cancelled")) {
    if (["Assigned", "Not Started", "In Progress", "Awaiting VA"].includes(task.status)) {
      items.push({
        trigger: "task.assigned",
        relatedType: "task",
        relatedId: task.id,
        relatedDealId: task.dealId,
        startedAt: task.createdAt,
        responsibleUserId: task.assignedTo,
        nextAction: "Acknowledge, start, or submit the assigned task.",
        title: "Task assignment reminder",
        body: `${task.id} ${task.title} is still assigned and outstanding.`,
        href: "tasks",
      })
    }
    const due = Date.parse(task.dueAt)
    const now = Date.parse(state.simulatedNow)
    const intervalMs = (ruleFor(config, "task.deadline")?.reminderIntervalHours ?? 0) * 36e5
    if (Number.isFinite(due) && due >= now && intervalMs > 0 && due - now <= intervalMs) {
      items.push({
        trigger: "task.deadline",
        relatedType: "task",
        relatedId: task.id,
        relatedDealId: task.dealId,
        startedAt: new Date(due - intervalMs).toISOString(),
        responsibleUserId: task.assignedTo,
        nextAction: "Complete the task before the recorded deadline.",
        title: "Task deadline approaching",
        body: `${task.id} ${task.title} is approaching its deadline ${task.dueAt}.`,
        href: "tasks",
      })
    }
    if (Number.isFinite(due) && due < now) {
      items.push({
        trigger: "task.overdue",
        relatedType: "task",
        relatedId: task.id,
        relatedDealId: task.dealId,
        startedAt: task.dueAt,
        responsibleUserId: task.assignedTo,
        nextAction: "Complete or update the overdue task.",
        title: "Task overdue",
        body: `${task.id} ${task.title} is overdue.`,
        href: "tasks",
      })
    }
    if (task.status === "Revision Required") {
      items.push({
        trigger: "task.revision",
        relatedType: "task",
        relatedId: task.id,
        relatedDealId: task.dealId,
        startedAt: task.createdAt,
        responsibleUserId: task.assignedTo,
        nextAction: "Update the evidence and resubmit.",
        title: "Revision request reminder",
        body: `${task.id} ${task.title} still requires revision.`,
        href: "tasks",
      })
    }
  }
  for (const approval of state.approvals.filter((row) => row.clientId === clientId && row.status === "Pending Review")) {
    items.push({
      trigger: "approval.pending",
      relatedType: "approval",
      relatedId: approval.id,
      relatedDealId: approval.dealId || null,
      startedAt: approval.submittedAt,
      responsibleUserId: approval.approverId,
      nextAction: "Approve, reject, or request a revision.",
      title: "Approval reminder",
      body: `${approval.id} is still waiting for a review decision.`,
      href: "approvals",
    })
  }
  for (const document of state.documents.filter((row) => row.clientId === clientId && ["Missing", "In Review", "Revision Required"].includes(row.status))) {
    items.push({
      trigger: "document.outstanding",
      relatedType: "document",
      relatedId: document.id,
      relatedDealId: document.dealId,
      startedAt: document.updatedAt,
      responsibleUserId: document.status === "In Review" ? (document.reviewerId ?? document.uploadedBy) : document.uploadedBy,
      nextAction: document.status === "In Review" ? "Review the submitted document." : "Upload or review the outstanding document.",
      title: "Outstanding document reminder",
      body: `${document.name} on ${document.dealId} is ${document.status}.`,
      href: "documents",
    })
  }
  for (const deal of state.deals.filter((row) => row.clientId === clientId && row.blocked)) {
    items.push({
      trigger: "deal.blocked",
      relatedType: "deal",
      relatedId: deal.id,
      relatedDealId: deal.id,
      startedAt: state.activities.find((row) => row.dealId === deal.id && /blocked/i.test(row.text))?.createdAt ?? state.simulatedNow,
      responsibleUserId: deal.coordinatorId || deal.vaId,
      nextAction: "Clear the blocking dependency.",
      title: "Blocked transaction reminder",
      body: `${deal.id} remains blocked. ${deal.blockedReason ?? ""}`.trim(),
      href: "pipeline",
    })
  }
  return items
}

function itemStillOutstanding(state: OsState, item: { relatedType?: NotificationRelatedType; relatedId?: string; eventTrigger?: string; clientId: string }) {
  if (!item.relatedId) return false
  if (item.relatedType === "task") {
    const task = state.tasks.find((row) => row.id === item.relatedId && row.clientId === item.clientId)
    if (!task || task.status === "Completed" || task.status === "Cancelled") return false
    if (item.eventTrigger === "task.revision") return task.status === "Revision Required"
    if (item.eventTrigger === "task.assigned") return ["Assigned", "Not Started", "In Progress", "Awaiting VA", "Revision Required"].includes(task.status)
    if (item.eventTrigger === "task.overdue") return Date.parse(task.dueAt) < Date.parse(state.simulatedNow)
    return true
  }
  if (item.relatedType === "approval") {
    return state.approvals.some((row) => row.id === item.relatedId && row.status === "Pending Review")
  }
  if (item.relatedType === "document") {
    const document = state.documents.find((row) => row.id === item.relatedId)
    return Boolean(document && ["Missing", "In Review", "Revision Required"].includes(document.status))
  }
  if (item.relatedType === "deal") {
    return state.deals.some((row) => row.id === item.relatedId && row.blocked)
  }
  if (item.relatedType === "workspace") {
    const current = currentConfig(state, item.clientId)
    if (item.eventTrigger === "config.review") return current?.status === "Under Review"
    if (item.eventTrigger === "config.published") return Boolean(current && current.publishedVersion != null && current.status !== "Published")
    return Boolean(current)
  }
  return false
}

function resolveSettledWorkspaceNotifications(state: OsState, clientId: string) {
  for (const row of state.notifications) {
    if (row.clientId !== clientId || row.resolved) continue
    if (!row.eventTrigger && !row.dedupeKey.startsWith("workspace-")) continue
    if (row.relatedType && row.relatedId && !itemStillOutstanding(state, row) && (row.kind === "reminder" || row.kind === "escalation" || row.eventTrigger === "config.review" || row.eventTrigger === "config.published")) {
      if (row.kind === "notice" && row.eventTrigger === "config.published" && currentConfig(state, clientId)?.status === "Published") continue
      if (row.kind === "reminder" || row.kind === "escalation" || row.eventTrigger === "config.review") row.resolved = true
    }
  }
}

function deliverDeferred(state: OsState, clientId: string, config: WorkspaceConfig) {
  for (const row of state.notifications) {
    if (row.clientId !== clientId || row.deliveryStatus !== "deferred" || row.resolved) continue
    const rule = ruleFor(config, row.eventTrigger ?? "")
    const delivery = canDeliverNow(config, rule, state.simulatedNow)
    if (delivery.deliver) {
      row.deliveryStatus = "delivered"
      row.createdAt = state.simulatedNow
    }
  }
}

function escalateIfNeeded(
  state: OsState,
  clientId: string,
  config: WorkspaceConfig,
  rule: NotificationRule,
  item: OutstandingItem,
  elapsed: number,
) {
  const interpretation = interpretEscalationRule(rule.escalationRule)
  if (!interpretation.supported || interpretation.recipientRole !== "csm") return
  const reviewDeadline = config.approvalMatrix[0]?.reviewDeadlineHours ?? rule.reminderIntervalHours
  const threshold = interpretation.condition === "review_overdue" ? reviewDeadline : rule.reminderIntervalHours
  if (elapsed < threshold) return
  if (interpretation.condition === "unpublished_changes") {
    const current = currentConfig(state, clientId)
    if (!current || current.status === "Published" || current.publishedVersion == null) return
  }
  if (interpretation.condition === "review_overdue" && item.trigger !== "approval.pending" && item.trigger !== "config.review") return
  const csm = personForTeamRole(state, clientId, "csm")
  if (!csm) return
  const delivery = canDeliverNow(config, rule, state.simulatedNow)
  upsertNotification(state, {
    clientId,
    userId: csm.id,
    role: csm.role,
    title: "Workspace escalation",
    body: `${interpretation.label} ${item.body}`,
    priority: "Urgent",
    actionRequired: true,
    href: item.href,
    dedupeKey: `workspace-escalation:${rule.id}:${item.relatedId}:${csm.id}`,
    kind: "escalation",
    deliveryStatus: delivery.deferred ? "deferred" : "delivered",
    relatedType: item.relatedType,
    relatedId: item.relatedId,
    relatedDealId: item.relatedDealId,
    responsibleUserId: item.responsibleUserId ?? csm.id,
    nextAction: item.nextAction,
    ruleId: rule.id,
    eventTrigger: item.trigger,
  })
}

function remindItem(state: OsState, clientId: string, config: WorkspaceConfig, rule: NotificationRule, item: OutstandingItem) {
  if (!(rule.reminderIntervalHours > 0)) return
  const elapsed = elapsedRuleHours(config, item.startedAt, state.simulatedNow, rule.businessHoursOnly)
  const reminderCount = Math.floor(elapsed / rule.reminderIntervalHours)
  const delivery = canDeliverNow(config, rule, state.simulatedNow)
  if (reminderCount >= 1) {
    for (const teamRole of rule.recipients) {
      const person = personForTeamRole(state, clientId, teamRole)
      if (!person) continue
      upsertNotification(state, {
        clientId,
        userId: person.id,
        role: person.role,
        title: item.title,
        body: `${item.body} Reminder after ${rule.reminderIntervalHours} configured hours.`,
        priority: rule.priority,
        actionRequired: true,
        href: item.href,
        dedupeKey: `workspace-reminder:${rule.id}:${item.relatedId}:${person.id}:${reminderCount}`,
        kind: "reminder",
        deliveryStatus: delivery.deferred ? "deferred" : "delivered",
        relatedType: item.relatedType,
        relatedId: item.relatedId,
        relatedDealId: item.relatedDealId,
        responsibleUserId: item.responsibleUserId ?? person.id,
        nextAction: item.nextAction,
        ruleId: rule.id,
        eventTrigger: item.trigger,
      })
    }
  }
  escalateIfNeeded(state, clientId, config, rule, item, elapsed)
}

export function evaluateWorkspaceNotifications(state: OsState, clientId?: string) {
  const clientIds = clientId ? [clientId] : state.clients.filter((row) => !row.archived).map((row) => row.id)
  for (const idValue of clientIds) {
    const config = applicableNotificationConfig(state, idValue)
    if (!config) continue
    deliverDeferred(state, idValue, config)
    resolveSettledWorkspaceNotifications(state, idValue)
    const items = outstandingItems(state, idValue, config)
    for (const rule of config.notificationRules) {
      if (!SUPPORTED_NOTIFICATION_TRIGGERS.includes(rule.eventTrigger as typeof SUPPORTED_NOTIFICATION_TRIGGERS[number])) continue
      for (const item of items.filter((row) => row.trigger === rule.eventTrigger || (rule.eventTrigger === "config.published" && row.trigger === "config.published"))) {
        remindItem(state, idValue, config, rule, item)
      }
      if (rule.eventTrigger === "escalation") {
        for (const item of items) remindItem(state, idValue, config, rule, item)
      }
    }
    resolveSettledWorkspaceNotifications(state, idValue)
  }
}

export function notificationRuleSupport(rule: NotificationRule, config: WorkspaceConfig | null) {
  const triggerSupported = SUPPORTED_NOTIFICATION_TRIGGERS.includes(rule.eventTrigger as typeof SUPPORTED_NOTIFICATION_TRIGGERS[number])
  const escalation = interpretEscalationRule(rule.escalationRule)
  const timezoneOk = config ? timezoneSupported(config.profile.timezone) : false
  return {
    triggerSupported,
    escalation,
    timezoneOk,
    reminderSupported: rule.reminderIntervalHours > 0,
    businessHoursSupported: !rule.businessHoursOnly || timezoneOk,
    summary: [
      triggerSupported ? `Trigger ${rule.eventTrigger} is supported.` : `Trigger ${rule.eventTrigger} is stored and not executed.`,
      rule.businessHoursOnly ? (timezoneOk ? "Business-hours delivery is supported." : "Business-hours delivery is unsupported because the timezone cannot be evaluated.") : "Delivery is allowed outside business hours.",
      rule.reminderIntervalHours > 0 ? `Reminders use every ${rule.reminderIntervalHours} configured hours.` : "Reminder interval is unsupported.",
      escalation.label,
    ].join(" "),
  }
}

export function responsiblePersonName(state: OsState, row: Notification) {
  const personId = row.responsibleUserId ?? row.userId
  return state.people.find((person) => person.id === personId)?.name ?? personId
}

export function notificationNextAction(row: Notification) {
  if (row.nextAction) return row.nextAction
  if (row.resolved) return "No further action is required."
  if (row.actionRequired) return "Open the related record and complete the outstanding action."
  return "Review the notice."
}
