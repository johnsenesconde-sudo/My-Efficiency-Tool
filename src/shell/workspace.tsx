import { useCallback, useEffect, useRef, useState } from "react"
import { ACTION_STATUSES, SUPPORTED_LABELS } from "@/labels"
import { TIMEZONES } from "@/lib/time"
import { AppFrame } from "@/shell/app-frame"
import { IntegrationCard, metricValue, RecordTable, SyncButton, SyncDrawer } from "@/shell/desk-panels"
import { DetailDrawer, type DeskDetail } from "@/shell/detail-drawer"
import {
  COMMAND_PAGES,
  EMAIL_PAGES,
  REVA_PAGES,
  moduleLabel,
  type AppModuleId,
  type CommandPageId,
  type EmailPageId,
  type RevaPageId,
} from "@/shell/navigation"
import {
  canAccessModule,
  canAccessPage,
  landingModule,
  navigationContextFromAccess,
  pageDeniedReason,
  pageLabel,
  visibleNavGroups,
  visibleRevaPages,
} from "@/accounts/navigation"
import { useDesk } from "@/shell/use-desk"
import { useSync } from "@/shell/use-sync"
import { applyWorkspaceTheme, useTheme, workspaceThemeFor, type ThemeChoice } from "@/theme"
import { AccountAdministration } from "@/accounts/account-admin"
import { MyProfile } from "@/accounts/my-profile"
import type { PublicAccess } from "@/accounts/access-client"
import { CommandCenter } from "@/command/command-center"
import { RealEstateOs } from "@/reva-os/reva-os"

const TZ_KEY = "efficiency-timezone"

const DEPARTMENTS = [
  "Executive",
  "Development",
  "REVA Operations",
  "REVA OM",
  "Finance",
  "Vendors",
  "AI & Technology",
  "Product Updates",
] as const

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

export function Workspace({
  email,
  accessToken,
  access,
  onLogout,
}: {
  email: string
  accessToken: string
  access: PublicAccess
  onLogout: () => void
}) {
  const navContext = navigationContextFromAccess(access)
  const landing: AppModuleId = landingModule(navContext)
  const [module, setModule] = useState<AppModuleId>(landing)
  const [commandPage, setCommandPage] = useState<CommandPageId>("overview")
  const [emailView, setEmailView] = useState<EmailPageId>("overview")
  const [revaPage, setRevaPage] = useState<RevaPageId>("overview")
  const [deniedPage, setDeniedPage] = useState<string | null>(null)
  const [revaMeta, setRevaMeta] = useState({
    unread: 0,
    clientId: "",
    clientName: "Sandbox workspace",
    allowed: visibleRevaPages(navContext).map((page) => page.id),
    health: "Loading sandbox store",
    clients: [] as { id: string; name: string }[],
  })
  const [detail, setDetail] = useState<DeskDetail | null>(null)
  const selectClientRef = useRef<((clientId: string) => void) | null>(null)
  const canUseEmail = access.products.email_assistant
  const sync = useSync(accessToken, canUseEmail)
  const desk = useDesk(canUseEmail)
  const onRevaMeta = useCallback((meta: { unread: number; clientId: string; clientName: string; allowed: string[]; health: string; clients: { id: string; name: string }[] }) => {
    setRevaMeta({
      unread: meta.unread,
      clientId: meta.clientId,
      clientName: meta.clientName,
      allowed: meta.allowed.filter((id): id is RevaPageId => REVA_PAGES.some((page) => page.id === id)),
      health: meta.health,
      clients: meta.clients,
    })
  }, [])
  const onBindClientSelect = useCallback((select: (clientId: string) => void) => {
    selectClientRef.current = select
  }, [])
  useEffect(() => {
    applyWorkspaceTheme(workspaceThemeFor(module, revaMeta.clientId))
    return () => applyWorkspaceTheme("reva")
  }, [module, revaMeta.clientId])
  useEffect(() => {
    if (sync.phase === "completed" || sync.phase === "synchronizing") void desk.reload()
  }, [sync.phase, sync.run?.last_event_at, desk.reload])

  useEffect(() => {
    const applyHash = () => {
      const raw = window.location.hash.replace(/^#\/?/, "")
      if (!raw) return
      const [nextModule, nextPage] = raw.split("/")
      if (!nextModule) return
      if (!canAccessModule(navigationContextFromAccess(access), nextModule)) {
        setDeniedPage("This module is not available for this account.")
        setModule(landingModule(navigationContextFromAccess(access)))
        return
      }
      setDeniedPage(null)
      setModule(nextModule as AppModuleId)
      if (nextModule === "command" && nextPage) setCommandPage(nextPage as CommandPageId)
      if (nextModule === "email" && nextPage) setEmailView(nextPage as EmailPageId)
      if (nextModule === "reva" && nextPage) {
        const reason = pageDeniedReason(navigationContextFromAccess(access), nextPage)
        if (reason) {
          setDeniedPage(reason)
          setRevaPage("overview")
          return
        }
        setRevaPage(nextPage as RevaPageId)
      }
    }
    applyHash()
    window.addEventListener("hashchange", applyHash)
    return () => window.removeEventListener("hashchange", applyHash)
  }, [access])

  useEffect(() => {
    const page = module === "command" ? commandPage : module === "email" ? emailView : module === "reva" ? revaPage : "settings"
    const next = `#/${module}/${page}`
    if (window.location.hash !== next) window.history.replaceState(null, "", next)
  }, [module, commandPage, emailView, revaPage])

  const groupedRevaPages = visibleNavGroups(navigationContextFromAccess(access)).flatMap((group) =>
    group.items
      .filter((page) => revaMeta.allowed.includes(page.id) || page.id === "profile" || page.id === "preferences")
      .map((page) => ({ id: page.id, label: page.label, group: group.label })),
  )
  const pages =
    module === "command"
      ? [...COMMAND_PAGES]
      : module === "email"
        ? [...EMAIL_PAGES]
        : module === "reva"
          ? groupedRevaPages
          : []
  const pageId = module === "command" ? commandPage : module === "email" ? emailView : module === "reva" ? revaPage : "settings"
  const pageTitle =
    module === "command"
      ? COMMAND_PAGES.find((page) => page.id === commandPage)?.label ?? "Overview"
      : module === "email"
        ? EMAIL_PAGES.find((page) => page.id === emailView)?.label ?? "Mail overview"
        : module === "reva"
          ? pageLabel(navigationContextFromAccess(access), revaPage)
          : "Settings"
  const purchrockWorkspace = module === "reva" && revaMeta.clientId === "purchrock"
  const allowedModules = (["command", "reva", "email", "settings"] as AppModuleId[]).filter((id) => canAccessModule(navigationContextFromAccess(access), id))
  const contextLabel =
    module === "reva"
      ? access.demonstration
        ? `${revaMeta.clientName} · Sandbox · Demonstration perspective`
        : `${revaMeta.clientName} · Account mode · ${access.platformRole}`
      : module === "email"
        ? "Email Assistant · drafts stay unsent"
        : module === "settings"
          ? "Account and appearance"
          : "Command Center · local workspace"

  return (
    <>
      <AppFrame
        email={email}
        module={module}
        moduleTitle={moduleLabel(module)}
        pageTitle={pageTitle}
        pages={pages}
        pageId={pageId}
        contextLabel={contextLabel}
        brandLabel={purchrockWorkspace ? "PR" : "REVA"}
        brandSub={purchrockWorkspace ? "PurchRock Real Estate OS · Sandbox" : "REVA Efficiency"}
        notificationCount={module === "reva" ? revaMeta.unread : desk.actions.filter((row) => row.review_required).length || null}
        workspaces={module === "reva" ? revaMeta.clients : []}
        selectedWorkspaceId={module === "reva" ? revaMeta.clientId || null : null}
        onWorkspace={(id) => selectClientRef.current?.(id)}
        onModule={(id) => {
          if (!canAccessModule(navigationContextFromAccess(access), id)) {
            setDeniedPage("This module is not available for this account.")
            return
          }
          setDeniedPage(null)
          setModule(id)
          setDetail(null)
        }}
        onPage={(id) => {
          if (module === "command") setCommandPage(id as CommandPageId)
          if (module === "email") setEmailView(id as EmailPageId)
          if (module === "reva") {
            const reason = pageDeniedReason(navigationContextFromAccess(access), id)
            if (reason) {
              setDeniedPage(reason)
              return
            }
            setDeniedPage(null)
            setRevaPage(id as RevaPageId)
          }
        }}
        onNotifications={() => {
          if (canAccessPage(navigationContextFromAccess(access), "notifications")) {
            setModule("reva")
            setRevaPage("notifications")
            return
          }
          if (!access.products.email_assistant) return
          setModule("email")
          setEmailView("review")
        }}
        onSettings={() => {
          if (canAccessModule(navigationContextFromAccess(access), "settings")) setModule("settings")
          else {
            setModule("reva")
            setRevaPage("preferences")
          }
        }}
        onLogout={onLogout}
        allowedModules={allowedModules}
      >
        {module === "command" ? (
          <CommandCenter email={email} accessToken={accessToken} section={commandPage} />
        ) : null}
        {deniedPage ? <p className="reva-panel mb-4 p-3 text-sm text-[var(--status-bad)]" role="alert">{deniedPage}</p> : null}
        {module === "reva" && revaPage === "profile" ? <MyProfile accessToken={accessToken} access={access} /> : null}
        {module === "reva" && revaPage === "preferences" ? <Settings email={email} accessToken={accessToken} access={access} onLogout={onLogout} sync={sync} messageCount={desk.messages.length} personalOnly /> : null}
        {module === "reva" && revaPage !== "profile" && revaPage !== "preferences" ? (
          <RealEstateOs
            accessToken={accessToken}
            demonstration={access.demonstration}
            platformRole={access.platformRole}
            products={access.products}
            module={revaPage}
            onModuleChange={setRevaPage}
            onMeta={onRevaMeta}
            onBindClientSelect={onBindClientSelect}
          />
        ) : null}
        {module === "reva" && (revaPage === "profile" || revaPage === "preferences") ? (
          <div className="hidden">
            <RealEstateOs
              accessToken={accessToken}
              demonstration={access.demonstration}
            platformRole={access.platformRole}
            products={access.products}
            module="overview"
              onModuleChange={setRevaPage}
              onMeta={onRevaMeta}
              onBindClientSelect={onBindClientSelect}
            />
          </div>
        ) : null}
        {module === "email" && canUseEmail && emailView === "overview" ? <Overview sync={sync} desk={desk} /> : null}
        {module === "email" && canUseEmail && emailView === "actions" ? <ActionItems desk={desk} /> : null}
        {module === "email" && canUseEmail && emailView === "drafts" ? <QueueList
          title="Drafts"
          empty="No drafts yet. They will appear here when n8n writes them in. Blocked drafts stay out of Action Items."
          rows={desk.actions.filter((row) => row.draft_exists && row.draft_id)}
          desk={desk}
        /> : null}
        {module === "email" && canUseEmail && emailView === "review" ? <QueueList
          title="Needs Review"
          empty="Nothing is waiting for review. Items labeled Needs Review will appear here when n8n writes them in."
          rows={desk.actions.filter((row) => row.review_required)}
          desk={desk}
        /> : null}
        {module === "email" && canUseEmail && emailView === "mail" ? <MailView desk={desk} /> : null}
        {module === "settings" ? <Settings email={email} accessToken={accessToken} access={access} onLogout={onLogout} sync={sync} messageCount={desk.messages.length} /> : null}
      </AppFrame>
      <DetailDrawer item={detail} onClose={() => setDetail(null)} />
      <SyncDrawer sync={sync} />
    </>
  )
}

function Overview({ sync, desk }: { sync: ReturnType<typeof useSync>; desk: ReturnType<typeof useDesk> }) {
  const actions = desk.actions
  const lastSuccess = sync.history.find((row) => row.status === "completed" || row.status === "completed_with_errors")
  const errorCount = typeof sync.run?.counts?.errors === "number" ? String(sync.run.counts.errors) : "Not connected"
  const metrics = [
    ["Outstanding action items", metricValue(desk.schemaReady, actions.length)],
    ["Drafts waiting", metricValue(desk.schemaReady, actions.filter((row) => row.draft_exists && row.draft_id).length)],
    ["Requests with a stated deadline", metricValue(desk.schemaReady, actions.filter((row) => row.deadline_text).length)],
    ["Critical", metricValue(desk.schemaReady, actions.filter((row) => row.priority === "Critical" || row.priority === "AI/Priority/Critical").length)],
    ["High", metricValue(desk.schemaReady, actions.filter((row) => row.priority === "High" || row.priority === "AI/Priority/High").length)],
    ["Needs manual review", metricValue(desk.schemaReady, actions.filter((row) => row.review_required).length)],
    ["Unprocessed / sync errors", desk.schemaReady ? errorCount : "Not connected"],
    ["Last successful sync", lastSuccess?.finished_at || "No successful sync yet"],
  ] as const
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ink-soft)]">
        No mailbox is connected until n8n stores records. Counts stay at zero while the lists are empty.
        Newsletters, low-priority mail, and blocked drafts stay out of Action Items once mail exists.
      </p>
      <div className="mt-4">
        <SyncButton sync={sync} />
      </div>
      {desk.loadError ? (
        <p className="mt-3 text-sm text-[var(--ink-soft)]" role="status">
          {desk.loadError}
        </p>
      ) : null}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map(([label, value]) => (
          <article
            key={label}
            className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] px-4 py-4"
          >
            <p className="text-sm text-[var(--ink-soft)]">{label}</p>
            <p className="mt-3 text-2xl font-semibold tracking-tight">{value}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

function ActionItems({ desk }: { desk: ReturnType<typeof useDesk> }) {
  const [query, setQuery] = useState("")
  const [sort, setSort] = useState("deadline")
  const [priority, setPriority] = useState("any")
  const [department, setDepartment] = useState("any")
  const [sender, setSender] = useState("")
  const [draft, setDraft] = useState("any")
  const [deadline, setDeadline] = useState("any")
  const [status, setStatus] = useState("any")
  const [page, setPage] = useState(0)
  const rows = desk.actions.filter((row) => {
    const who = `${row.sender_name ?? ""} ${row.sender_email ?? ""}`
    const ask = row.request_quote || row.request_summary || ""
    const haystack = `${who} ${ask}`.toLowerCase()
    if (query && !haystack.includes(query.toLowerCase())) return false
    if (sender && !who.toLowerCase().includes(sender.toLowerCase())) return false
    if (priority !== "any" && row.priority !== priority) return false
    if (department !== "any" && !(row.labels ?? []).includes(department)) return false
    const draftLabel = row.draft_exists && row.draft_id ? "Verified draft" : row.draft_status === "Blocked" ? "Blocked" : "No verified draft"
    if (draft !== "any" && draftLabel !== draft) return false
    if (deadline === "stated" && !row.deadline_text) return false
    if (deadline === "unstated" && row.deadline_text) return false
    const human = desk.statuses[`${row.mailbox_id}:${row.gmail_thread_id}`] || "Pending"
    if (status !== "any" && human !== status) return false
    return true
  })
  const sorted = [...rows].sort((a, b) => {
    if (sort === "sender") return (a.sender_name || "").localeCompare(b.sender_name || "")
    if (sort === "priority") return (a.priority || "").localeCompare(b.priority || "")
    if (sort === "status") {
      const left = desk.statuses[`${a.mailbox_id}:${a.gmail_thread_id}`] || ""
      const right = desk.statuses[`${b.mailbox_id}:${b.gmail_thread_id}`] || ""
      return left.localeCompare(right)
    }
    return (a.deadline_text || "").localeCompare(b.deadline_text || "")
  })

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Action Items</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ink-soft)]">
        No action items yet. They will appear here when n8n writes them in. Status on a row is not
        available until then, and this screen does not write to a mailbox.
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid gap-1.5 text-sm">
          Search
          <input className={fieldClass} value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <label className="grid gap-1.5 text-sm">
          Sender
          <input className={fieldClass} value={sender} onChange={(event) => setSender(event.target.value)} />
        </label>
        <label className="grid gap-1.5 text-sm">
          Sort
          <select className={fieldClass} value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="deadline">Deadline</option>
            <option value="priority">Priority</option>
            <option value="sender">Sender</option>
            <option value="status">Status</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          Priority
          <select className={fieldClass} value={priority} onChange={(event) => setPriority(event.target.value)}>
            <option value="any">Any</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          Department
          <select className={fieldClass} value={department} onChange={(event) => setDepartment(event.target.value)}>
            <option value="any">Any</option>
            {DEPARTMENTS.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          Draft availability
          <select className={fieldClass} value={draft} onChange={(event) => setDraft(event.target.value)}>
            <option value="any">Any</option>
            <option value="Verified draft">Verified draft</option>
            <option value="Blocked">Blocked</option>
            <option value="No verified draft">No verified draft</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          Deadline
          <select className={fieldClass} value={deadline} onChange={(event) => setDeadline(event.target.value)}>
            <option value="any">Any</option>
            <option value="stated">Stated</option>
            <option value="unstated">Not stated</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          Status
          <select className={fieldClass} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="any">Any</option>
            {ACTION_STATUSES.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="sr-only">Sorted by {sort}. {sorted.length} matching items.</p>
      {(() => {
        const pageSize = 8
        const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
        const pageIndex = Math.min(page, pageCount - 1)
        const pageRows = sorted.slice(pageIndex * pageSize, pageIndex * pageSize + pageSize)
        return sorted.length === 0 ? (
        <div className="mt-4 overflow-x-auto rounded-3xl border border-[var(--line)] bg-[var(--surface)]">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="text-[var(--ink-soft)]">
              <tr>
                {["Who", "Ask", "Deadline", "Priority", "Department", "Draft", "Status", "Thread"].map((column) => (
                  <th key={column} className="px-4 py-3 font-medium">{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={8} className="px-4 py-10 text-[var(--ink-soft)]">
                  No action items yet. They will appear here when n8n writes them in.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <RecordTable rows={pageRows} statuses={desk.statuses} onStatus={(row, next) => void desk.setStatus(row, next)} />
      )
      })()}
      <div className="mt-3 flex items-center justify-between text-sm text-[var(--ink-soft)]">
        <p>{sorted.length} items</p>
        <div className="flex gap-2">
          <button type="button" className="h-9 rounded-full border border-[var(--line)] px-3" disabled={page <= 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>
            Previous
          </button>
          <button
            type="button"
            className="h-9 rounded-full border border-[var(--line)] px-3"
            disabled={sorted.length === 0 || (page + 1) * 8 >= sorted.length}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </section>
  )
}

function QueueList({
  title,
  empty,
  rows,
  desk,
}: {
  title: string
  empty: string
  rows: ReturnType<typeof useDesk>["actions"]
  desk: ReturnType<typeof useDesk>
}) {
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {rows.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-[var(--line)] bg-[var(--surface)] px-5 py-10">
          <p className="max-w-2xl text-sm leading-relaxed text-[var(--ink-soft)]">{empty}</p>
        </div>
      ) : (
        <RecordTable rows={rows} statuses={desk.statuses} onStatus={(row, next) => void desk.setStatus(row, next)} />
      )}
    </section>
  )
}

function MailView({ desk }: { desk: ReturnType<typeof useDesk> }) {
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">All Emails</h1>
      {desk.messages.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-[var(--line)] bg-[var(--surface)] px-5 py-10">
          <p className="max-w-2xl text-sm leading-relaxed text-[var(--ink-soft)]">
            No emails are stored yet. They will appear here when n8n writes them in. Newsletters and low-priority mail stay out of Action Items.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-3">
          {desk.messages.map((row) => (
            <article key={row.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
              <p className="font-medium">{row.sender_name || row.sender_email || "Unknown sender"}</p>
              <p className="mt-1">{row.subject || "No subject"}</p>
              <p className="mt-2 whitespace-pre-wrap text-[var(--ink-soft)]">{row.body_text || "No message text stored."}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

function Settings({
  email,
  accessToken,
  access,
  onLogout,
  sync,
  messageCount,
  personalOnly = false,
}: {
  email: string
  accessToken: string
  access: PublicAccess
  onLogout: () => void
  sync: ReturnType<typeof useSync>
  messageCount: number
  personalOnly?: boolean
}) {
  const { theme, setTheme } = useTheme()
  const [timezone, setTimezone] = useState(readTimezone)

  useEffect(() => {
    try {
      localStorage.setItem(TZ_KEY, timezone)
    } catch {
      /* storage unavailable */
    }
  }, [timezone])

  return (
    <section className="grid gap-4">
      <div className="grid max-w-2xl gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-sm font-medium text-[var(--ink-soft)]">Signed in</h2>
        <p className="mt-2 text-lg">{email}</p>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          {access.demonstration
            ? "Demonstration mode. Client, VA, and CSM switching uses synthetic sandbox records and is not production authorization."
            : `Account mode · ${access.account?.displayName ?? "Assigned account"} · ${access.platformRole}`}
        </p>
        <button
          type="button"
          className="motion-spring mt-4 h-10 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white"
          onClick={onLogout}
        >
          Log out
        </button>
      </article>
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-sm font-medium">Appearance</h2>
        <p className="mt-1 text-sm text-[var(--ink-soft)]">Dark is the default. Your choice is saved on this browser.</p>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Appearance">
          <ThemeButton current={theme} value="dark" onPick={setTheme}>Dark</ThemeButton>
          <ThemeButton current={theme} value="light" onPick={setTheme}>Light</ThemeButton>
          <ThemeButton current={theme} value="system" onPick={setTheme}>System</ThemeButton>
        </div>
      </article>
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <label className="grid gap-2 text-sm" htmlFor="timezone">
          Timezone
          <select
            id="timezone"
            className={fieldClass}
            value={timezone}
            onChange={(event) => setTimezone(event.target.value)}
          >
            {TIMEZONES.map((zone) => (
              <option key={zone} value={zone}>{zone}</option>
            ))}
          </select>
        </label>
      </article>
      {!personalOnly && (access.products.email_assistant || access.products.integrations) ? <IntegrationCard sync={sync} messageCount={messageCount} /> : null}
      </div>
      {!personalOnly && access.products.account_admin ? <AccountAdministration accessToken={accessToken} /> : null}
      <div className="grid max-w-2xl gap-4">
      <MyProfile accessToken={accessToken} access={access} />
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-sm font-medium">Password reset and MFA</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--ink-soft)]">
          Password recovery is available from the sign-in screen through the authentication provider. This app does not send email. Administrator MFA remains a documented enforcement step and is not turned on in this local build.
        </p>
        <div className="mt-4 flex gap-2">
          <button type="button" disabled className="h-10 rounded-full border border-[var(--line)] px-4 text-sm opacity-50">
            Password reset unavailable
          </button>
          <button type="button" disabled className="h-10 rounded-full border border-[var(--line)] px-4 text-sm opacity-50">
            MFA unavailable
          </button>
        </div>
      </article>
      {!personalOnly && access.products.email_assistant ? (
        <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-medium">Labels</h2>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">
            These names are ready for later records. None are applied, because no mail is stored.
          </p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {SUPPORTED_LABELS.map((label) => (
              <li key={label} className="rounded-full border border-[var(--line)] px-3 py-1 text-sm">
                {label}
              </li>
            ))}
          </ul>
        </article>
      ) : null}
      </div>
    </section>
  )
}

function ThemeButton({
  current,
  value,
  onPick,
  children,
}: {
  current: ThemeChoice
  value: ThemeChoice
  onPick: (theme: ThemeChoice) => void
  children: string
}) {
  const selected = current === value
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`motion-spring h-10 rounded-full px-4 text-sm ${
        selected ? "bg-[var(--reva-blue)] font-medium text-white" : "border border-[var(--line)]"
      }`}
      onClick={() => onPick(value)}
    >
      {children}
    </button>
  )
}

function readTimezone() {
  try {
    const value = localStorage.getItem(TZ_KEY)
    if (value && TIMEZONES.includes(value as (typeof TIMEZONES)[number])) return value
  } catch {
    /* storage unavailable */
  }
  return "America/New_York"
}
