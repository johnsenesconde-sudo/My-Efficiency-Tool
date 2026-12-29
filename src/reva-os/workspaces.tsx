import { useEffect, useMemo, useState, type ReactNode } from "react"
import { workspaceReviewFeedback } from "@/reva-os/collaboration"
import { notificationRuleSupport } from "@/reva-os/notifications"
import { clampPermissionMatrix, hasPermission } from "@/reva-os/permissions"
import { lifecycleActionReasons, workspaceReadiness, workspaceSummaries } from "@/reva-os/workspace-config"
import { defaultPermissions, PERMISSION_AREAS, TEAM_ROLES } from "@/reva-os/workspace-defaults"
import type { ReadinessItem, ReadinessSectionId, WorkspaceReadiness } from "@/reva-os/workspace-readiness"
import type {
  BusinessRules,
  CompanyProfile,
  ConfigLifecycle,
  IntegrationRecord,
  OnboardingStatus,
  OsAction,
  OsState,
  PermissionMatrix,
  TeamRole,
  WorkflowStageConfig,
  WorkspaceConfig,
} from "@/reva-os/types"

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"
const areaClass = "min-h-24 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm text-[var(--ink)]"
const SECTIONS = [
  ["profile", "Company Profile"],
  ["team", "Team and Permissions"],
  ["rules", "Business Rules"],
  ["workflow", "Workflow Builder"],
  ["sops", "SOP Library"],
  ["templates", "Document Templates"],
  ["approvals", "Approval Matrix"],
  ["notifications", "Notifications"],
  ["integrations", "Integrations"],
] as const

type SectionId = (typeof SECTIONS)[number][0]

function lines(value: string[]) {
  return value.join("\n")
}

function parseLines(value: string) {
  return value.split("\n").map((row) => row.trim()).filter(Boolean)
}

function Field({
  label,
  required,
  optional,
  hint,
  error,
  children,
}: {
  label: string
  required?: boolean
  optional?: boolean
  hint?: string
  error?: string | null
  children: ReactNode
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-medium text-[var(--ink)]">
        {label}
        {required ? <span className="text-[var(--status-bad)]"> *</span> : null}
        {optional ? <span className="font-normal text-[var(--ink-soft)]"> (optional)</span> : null}
      </span>
      {hint ? <span className="text-xs text-[var(--ink-soft)]">{hint}</span> : null}
      {children}
      {error ? <span className="text-xs text-[var(--status-bad)]">{error}</span> : null}
    </label>
  )
}

function statusTone(status: ReadinessItem["status"]) {
  if (status === "complete") return "text-[var(--status-ok)]"
  if (status === "invalid") return "text-[var(--status-bad)]"
  return "text-[var(--status-warn)]"
}

export function WorkspacesPanel({ state, run, accessToken, platformRole, demonstration }: { state: OsState; run: (action: OsAction) => Promise<unknown>; accessToken: string; platformRole: string | null; demonstration: boolean }) {
  const clientScoped = platformRole === "client_admin" || platformRole === "client_team_member"
  const [openId, setOpenId] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [showArchived, setShowArchived] = useState(false)
  const [creating, setCreating] = useState(false)
  const [seenSelectedClientId, setSeenSelectedClientId] = useState(state.selectedClientId)
  if (state.selectedClientId !== seenSelectedClientId) {
    setSeenSelectedClientId(state.selectedClientId)
    if (openId) setOpenId(state.selectedClientId)
  }
  const summaries = workspaceSummaries(state)
  const visible = summaries.filter((row) => {
    if (!showArchived && row.client.archived) return false
    if (statusFilter !== "all" && row.client.onboardingStatus !== statusFilter) return false
    const haystack = `${row.client.name} ${row.client.code} ${row.client.markets.join(" ")}`.toLowerCase()
    return haystack.includes(query.trim().toLowerCase())
  })
  const open = openId ? state.clients.find((row) => row.id === openId) ?? null : null
  const config = open ? state.workspaceConfigs.find((row) => row.clientId === open.id) ?? null : null

  if (clientScoped) {
    const own = state.clients.find((row) => row.id === state.selectedClientId) ?? null
    const ownConfig = own ? state.workspaceConfigs.find((row) => row.clientId === own.id) ?? null : null
    if (own && ownConfig) {
      return <WorkspaceDashboard key={own.id} state={state} clientId={own.id} config={ownConfig} run={run} accessToken={accessToken} platformRole={platformRole} demonstration={demonstration} onBack={() => undefined} companyProfile />
    }
  }

  if (open && config) {
    return <WorkspaceDashboard key={open.id} state={state} clientId={open.id} config={config} run={run} accessToken={accessToken} platformRole={platformRole} demonstration={demonstration} onBack={() => setOpenId(null)} />
  }

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{platformRole === "csm" ? "Assigned Client Workspaces" : "Client Workspaces"}</h2>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{platformRole === "csm" ? "Only assigned workspaces are listed." : "Each workspace keeps its own configuration. Perspective switching is not authorization."}</p>
        </div>
        {hasPermission(state, "configuration") && state.perspective !== "va" && platformRole !== "client_admin" && platformRole !== "client_team_member" ? (
        <button type="button" className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white" onClick={() => setCreating((value) => !value)}>
          {creating ? "Cancel" : "Create workspace"}
        </button>
        ) : null}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <input className={fieldClass} placeholder="Search name, code, or market" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select className={fieldClass} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="all">All onboarding statuses</option>
          <option>Not started</option>
          <option>In progress</option>
          <option>Ready for review</option>
          <option>Complete</option>
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />
          Show archived
        </label>
      </div>
      {creating ? <CreateWorkspaceForm run={run} onDone={() => setCreating(false)} /> : null}
      {visible.length === 0 ? <p className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 text-sm text-[var(--ink-soft)]">No workspaces match this search.</p> : (
        <div className="grid gap-3 md:grid-cols-2">
          {visible.map((row) => (
            <button
              key={row.client.id}
              type="button"
              className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 text-left"
              onClick={() => {
                void run({ type: "openWorkspace", clientId: row.client.id })
                setOpenId(row.client.id)
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">{row.client.name}</h3>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">{row.client.code} · {row.client.timezone} · {row.client.markets.join(", ") || "No markets"}</p>
                </div>
                <span className="rounded-full bg-[var(--surface-2)] px-2 py-1 text-xs">{row.client.archived ? "Archived" : row.client.onboardingStatus}</span>
              </div>
              <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                <div><dt className="text-[var(--ink-soft)]">Assigned VA</dt><dd>{row.assignedVaName ?? "Unassigned"}</dd></div>
                <div><dt className="text-[var(--ink-soft)]">Assigned CSM</dt><dd>{row.assignedCsmName ?? "Unassigned"}</dd></div>
                <div><dt className="text-[var(--ink-soft)]">Required readiness</dt><dd>{row.configurationCompletion}% · {row.configStatus}</dd></div>
                <div><dt className="text-[var(--ink-soft)]">Active work</dt><dd>{row.activeDealCount} deals · {row.activeTaskCount} tasks</dd></div>
              </dl>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

function CreateWorkspaceForm({ run, onDone }: { run: (action: OsAction) => Promise<unknown>; onDone: () => void }) {
  const [name, setName] = useState("Cedar Demo")
  const [code, setCode] = useState("CD")
  const [timezone, setTimezone] = useState("America/Denver")
  const [markets, setMarkets] = useState("Denver")
  return (
    <form className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5" onSubmit={(event) => {
      event.preventDefault()
      void run({ type: "createWorkspace", name, code, timezone, markets: parseLines(markets.replace(/,/g, "\n")) }).then(onDone)
    }}>
      <h3 className="font-medium">Create synthetic workspace</h3>
      <p className="text-sm text-[var(--ink-soft)]">A new workspace starts as a draft. Profile defaults are filled from this form. Approval rules, notification rules, and master templates stay empty until you add them or apply the optional starter kit. Nothing is published automatically.</p>
      <Field label="Workspace name" required hint="Used as the company name on the new draft configuration." error={!name.trim() ? "Workspace name is required." : null}>
        <input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <Field label="Workspace code" required hint="Short unique code, for example CD." error={!code.trim() ? "Workspace code is required." : null}>
        <input className={fieldClass} value={code} onChange={(event) => setCode(event.target.value)} />
      </Field>
      <Field label="Time zone" required hint="IANA time zone used by later notification timing.">
        <input className={fieldClass} value={timezone} onChange={(event) => setTimezone(event.target.value)} />
      </Field>
      <Field label="Operating markets" required hint="Comma-separated markets. At least one market is required before review." error={!markets.trim() ? "At least one operating market is required." : null}>
        <input className={fieldClass} value={markets} onChange={(event) => setMarkets(event.target.value)} />
      </Field>
      <button type="submit" className="h-11 w-fit rounded-full bg-[var(--reva-blue)] px-4 text-sm text-white">Save workspace</button>
    </form>
  )
}

function WorkspaceDashboard({ state, clientId, config, run, accessToken, platformRole, demonstration, onBack, companyProfile = false }: { state: OsState; clientId: string; config: WorkspaceConfig; run: (action: OsAction) => Promise<unknown>; accessToken: string; platformRole: string | null; demonstration: boolean; onBack: () => void; companyProfile?: boolean }) {
  const client = state.clients.find((row) => row.id === clientId)!
  const [section, setSection] = useState<SectionId>("profile")
  const people = state.people.filter((row) => row.clientId === clientId)
  const versions = state.configVersions.filter((row) => row.clientId === clientId)
  const review = workspaceReviewFeedback(state, clientId)
  const canConfigure = hasPermission(state, "configuration")
  const canApprove = hasPermission(state, "approvals") || canConfigure
  const readiness = workspaceReadiness(config)
  const reasons = lifecycleActionReasons({ readiness, canConfigure, canApprove, perspective: state.perspective })
  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {companyProfile ? null : <button type="button" className="text-sm text-[var(--reva-blue)]" onClick={onBack}>Back to directory</button>}
          <h2 className="mt-2 text-xl font-semibold">{companyProfile ? "Company Profile" : client.name}</h2>
          {companyProfile ? <p className="mt-1 text-sm text-[var(--ink-soft)]">{client.name}</p> : null}
          <p className="mt-1 text-sm text-[var(--ink-soft)]">Version {config.version} · {config.status} · published {config.publishedVersion ?? "none"}</p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{config.status === "Published" ? "Published configuration is the operational snapshot." : "Draft or unpublished configuration does not override a published snapshot."}</p>
        </div>
        <LifecycleBar clientId={clientId} status={config.status} run={run} canConfigure={canConfigure} canApprove={canApprove} perspective={state.perspective} reasons={reasons} />
      </div>
      <ReadinessPanel
        clientId={clientId}
        readiness={readiness}
        canConfigure={canConfigure}
        run={run}
        onOpenSection={setSection}
      />
      {!canConfigure ? <p className="text-sm text-[var(--status-bad)]">The current sandbox role does not have configuration permission in the active workspace configuration. Draft permission edits do not grant extra authority until they are published.</p> : null}
      {review ? <p className="text-sm">{review.actorName} · {review.resultingStatus}. {review.message ?? "No review note recorded."} Next action: {review.nextAction}</p> : null}
      {canConfigure ? <EditWorkspaceForm state={state} clientId={clientId} run={run} /> : null}
      <div className="flex gap-2 overflow-x-auto">
        {SECTIONS.filter(([id]) => !(companyProfile && id === "integrations") && !(platformRole !== "super_admin" && platformRole !== "csm" && id === "integrations")).map(([id, label]) => (
          <button key={id} type="button" className={`shrink-0 rounded-full px-3 py-2 text-sm ${section === id ? "bg-[var(--surface-2)] text-[var(--reva-blue)]" : "text-[var(--ink-soft)]"}`} onClick={() => setSection(id)}>
            {label}
          </button>
        ))}
      </div>
      {section === "team" ? <TeamSection clientId={clientId} people={people} permissions={config.permissions} run={run} accessToken={accessToken} platformRole={platformRole} demonstration={demonstration} /> : null}
      <fieldset disabled={!canConfigure} className="grid gap-4 disabled:opacity-80">
      {section === "profile" ? <ProfileSection clientId={clientId} profile={config.profile} people={people} run={run} /> : null}
      {section === "rules" ? <RulesSection clientId={clientId} rules={config.businessRules} run={run} /> : null}
      {section === "workflow" ? <WorkflowSection clientId={clientId} stages={config.workflow} run={run} /> : null}
      {section === "sops" ? <SopSection clientId={clientId} config={config} run={run} /> : null}
      {section === "templates" ? <TemplateSection clientId={clientId} config={config} run={run} /> : null}
      {section === "approvals" ? <ApprovalSection clientId={clientId} config={config} run={run} /> : null}
      {section === "notifications" ? <NotificationSection clientId={clientId} config={config} run={run} /> : null}
      {section === "integrations" ? <IntegrationSection clientId={clientId} integrations={config.integrations} run={run} /> : null}
      </fieldset>
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h3 className="font-medium">Change history</h3>
        {config.changeHistory.length === 0 ? <p className="mt-2 text-sm text-[var(--ink-soft)]">No configuration changes recorded.</p> : config.changeHistory.slice(0, 8).map((row) => (
          <p key={row.id} className="mt-2 text-sm">{row.at} · {row.text}</p>
        ))}
        <h3 className="mt-4 font-medium">Versions</h3>
        {versions.length === 0 ? <p className="mt-2 text-sm text-[var(--ink-soft)]">No submitted versions yet.</p> : versions.map((row) => (
          <p key={row.id} className="mt-2 text-sm">v{row.version} · {row.status} · {row.summary}</p>
        ))}
        <p className="mt-3 text-xs text-[var(--ink-soft)]">Existing deals keep workflow version until a CSM runs an explicit migration from the deal drawer. Sandbox isolation is local file scoping, not production authorization.</p>
      </article>
    </section>
  )
}

function ReadinessPanel({
  clientId,
  readiness,
  canConfigure,
  run,
  onOpenSection,
}: {
  clientId: string
  readiness: WorkspaceReadiness
  canConfigure: boolean
  run: (action: OsAction) => Promise<unknown>
  onOpenSection: (section: SectionId) => void
}) {
  const requiredMissing = readiness.items.filter((row) => row.required && row.status !== "complete")
  const starterNeeded = requiredMissing.some((row) => ["workflow-stage", "approval-rule", "notification-rule", "master-template"].includes(row.id) || row.id === "business-model" || row.id === "primary-contact")
    || readiness.optionalIncomplete.some((row) => row.id === "business-model" || row.id === "primary-contact")
  return (
    <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-medium">Workspace Readiness</h3>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{readiness.lifecycleLabel}</p>
        </div>
        <p className="text-sm font-medium">{readiness.percent}% required · {readiness.requiredComplete} of {readiness.requiredTotal}</p>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface-2)]" aria-hidden="true">
        <div className="h-full bg-[var(--reva-blue)]" style={{ width: `${readiness.percent}%` }} />
      </div>
      <p className="mt-3 text-sm">{readiness.readyToSubmit ? "Required configuration is complete. Server validation still runs on submit, approve, and publish." : "Required configuration is incomplete. Submit for review stays blocked until every required item is saved."}</p>
      {requiredMissing.length > 0 ? (
        <div className="mt-4">
          <h4 className="text-sm font-medium">Missing or invalid required items</h4>
          <ul className="mt-2 grid gap-2">
            {requiredMissing.map((row) => (
              <li key={row.id} className="rounded-2xl border border-[var(--line)] p-3 text-sm">
                <p className={statusTone(row.status)}>{row.status === "invalid" ? "Invalid" : "Missing"} · {row.label} · {row.sectionLabel}</p>
                <p className="mt-1 text-[var(--ink-soft)]">{row.explanation}</p>
                <button type="button" className="mt-2 text-sm text-[var(--reva-blue)]" onClick={() => onOpenSection(row.section as ReadinessSectionId)}>Open {row.sectionLabel}</button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="mt-4">
        <h4 className="text-sm font-medium">Completed configuration sections</h4>
        <ul className="mt-2 grid gap-1 text-sm">
          {readiness.completed.filter((row) => row.required).map((row) => (
            <li key={row.id} className="text-[var(--status-ok)]">Complete · {row.label} · {row.sectionLabel}</li>
          ))}
        </ul>
      </div>
      {readiness.optionalIncomplete.length > 0 ? (
        <div className="mt-4">
          <h4 className="text-sm font-medium">Optional settings still empty</h4>
          <ul className="mt-2 grid gap-2">
            {readiness.optionalIncomplete.map((row) => (
              <li key={row.id} className="text-sm">
                <span className="text-[var(--ink-soft)]">Optional · {row.label} · {row.sectionLabel}. {row.explanation}</span>
                {" "}
                <button type="button" className="text-[var(--reva-blue)]" onClick={() => onOpenSection(row.section as ReadinessSectionId)}>Open {row.sectionLabel}</button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {canConfigure && starterNeeded ? (
        <div className="mt-4 rounded-2xl border border-[var(--line)] p-3">
          <p className="text-sm">Optional starter kit fills only empty required records with existing sandbox defaults. It does not copy another client, overwrite saved records, or publish configuration. Starter settings require client review.</p>
          <button type="button" className="mt-3 h-11 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void run({ type: "applyStarterConfiguration", clientId })}>Apply recommended starter configuration</button>
        </div>
      ) : null}
    </article>
  )
}

function LifecycleBar({ clientId, status, run, canConfigure, canApprove, perspective, reasons }: { clientId: string; status: ConfigLifecycle; run: (action: OsAction) => Promise<unknown>; canConfigure: boolean; canApprove: boolean; perspective: OsState["perspective"]; reasons: { submit: string | null; approve: string | null; publish: string | null } }) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {canConfigure ? <button type="button" disabled={Boolean(reasons.submit)} className="rounded-full border border-[var(--line)] px-3 py-2 text-sm disabled:opacity-50" onClick={() => void run({ type: "submitConfigReview", clientId })}>Submit for review</button> : null}
        {canApprove && perspective !== "va" ? <button type="button" disabled={Boolean(reasons.approve)} className="rounded-full border border-[var(--line)] px-3 py-2 text-sm disabled:opacity-50" onClick={() => void run({ type: "approveConfig", clientId })}>Approve</button> : null}
        {canConfigure && perspective === "csm" ? <button type="button" disabled={Boolean(reasons.publish)} className="rounded-full bg-[var(--reva-blue)] px-3 py-2 text-sm text-white disabled:opacity-50" onClick={() => void run({ type: "publishConfig", clientId })}>Publish</button> : null}
        {canConfigure && perspective === "csm" ? <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "archiveConfig", clientId })}>Archive config</button> : null}
        <span className="self-center text-xs text-[var(--ink-soft)]">{status}</span>
      </div>
      {reasons.submit ? <p className="max-w-xl text-xs text-[var(--status-bad)]">Submit unavailable: {reasons.submit}</p> : null}
      {reasons.approve ? <p className="max-w-xl text-xs text-[var(--ink-soft)]">Approve unavailable: {reasons.approve}</p> : null}
      {reasons.publish ? <p className="max-w-xl text-xs text-[var(--ink-soft)]">Publish unavailable: {reasons.publish}</p> : null}
    </div>
  )
}

function EditWorkspaceForm({ state, clientId, run }: { state: OsState; clientId: string; run: (action: OsAction) => Promise<unknown> }) {
  const client = state.clients.find((row) => row.id === clientId)!
  const people = state.people.filter((row) => row.clientId === clientId)
  const [name, setName] = useState(client.name)
  const [code, setCode] = useState(client.code)
  const [timezone, setTimezone] = useState(client.timezone)
  const [markets, setMarkets] = useState(client.markets.join(", "))
  const [assignedVaId, setAssignedVaId] = useState(client.assignedVaId ?? "")
  const [assignedCsmId, setAssignedCsmId] = useState(client.assignedCsmId ?? "")
  const [onboardingStatus, setOnboardingStatus] = useState<OnboardingStatus>(client.onboardingStatus)
  return (
    <form className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 md:grid-cols-2" onSubmit={(event) => {
      event.preventDefault()
      void run({
        type: "updateWorkspace",
        clientId,
        name,
        code,
        timezone,
        markets: markets.split(",").map((row) => row.trim()).filter(Boolean),
        assignedVaId: assignedVaId || null,
        assignedCsmId: assignedCsmId || null,
        onboardingStatus,
      })
    }}>
      <h3 className="font-medium md:col-span-2">Edit workspace</h3>
      <Field label="Workspace name" required error={!name.trim() ? "Workspace name is required." : null}>
        <input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <Field label="Workspace code" required error={!code.trim() ? "Workspace code is required." : null}>
        <input className={fieldClass} value={code} onChange={(event) => setCode(event.target.value)} />
      </Field>
      <Field label="Time zone" required>
        <input className={fieldClass} value={timezone} onChange={(event) => setTimezone(event.target.value)} />
      </Field>
      <Field label="Operating markets" required hint="Comma-separated. At least one market is required before review." error={!markets.trim() ? "At least one operating market is required." : null}>
        <input className={fieldClass} value={markets} onChange={(event) => setMarkets(event.target.value)} />
      </Field>
      <Field label="Assigned VA" optional>
        <select className={fieldClass} value={assignedVaId} onChange={(event) => setAssignedVaId(event.target.value)}>
          <option value="">Unassigned VA</option>
          {people.filter((row) => row.role === "va").map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select>
      </Field>
      <Field label="Assigned CSM" optional>
        <select className={fieldClass} value={assignedCsmId} onChange={(event) => setAssignedCsmId(event.target.value)}>
          <option value="">Unassigned CSM</option>
          {people.filter((row) => row.role === "csm").map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select>
      </Field>
      <Field label="Onboarding status" optional hint="Directory status only. Publishing still requires a complete approved configuration.">
        <select className={fieldClass} value={onboardingStatus} onChange={(event) => setOnboardingStatus(event.target.value as OnboardingStatus)}>
          <option>Not started</option>
          <option>In progress</option>
          <option>Ready for review</option>
          <option>Complete</option>
        </select>
      </Field>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm text-white">Save workspace</button>
        <button type="button" className="h-11 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => void run({ type: "archiveWorkspace", clientId })}>Archive workspace</button>
      </div>
    </form>
  )
}

function ProfileSection({ clientId, profile, people, run }: { clientId: string; profile: CompanyProfile; people: OsState["people"]; run: (action: OsAction) => Promise<unknown> }) {
  const [draft, setDraft] = useState(profile)
  return (
    <form className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5" onSubmit={(event) => {
      event.preventDefault()
      void run({ type: "saveCompanyProfile", clientId, profile: draft })
    }}>
      <h3 className="font-medium">Company Profile</h3>
      <p className="text-sm text-[var(--ink-soft)]">Required fields must be saved before review. Optional fields do not block submit.</p>
      <Field label="Company name" required error={!draft.companyName.trim() ? "Company name is required." : null}>
        <input className={fieldClass} value={draft.companyName} onChange={(event) => setDraft({ ...draft, companyName: event.target.value })} />
      </Field>
      <Field label="Workspace code" required error={!draft.workspaceCode.trim() ? "Workspace code is required." : null}>
        <input className={fieldClass} value={draft.workspaceCode} onChange={(event) => setDraft({ ...draft, workspaceCode: event.target.value })} />
      </Field>
      <Field label="Operating markets" required hint="One market per line." error={draft.operatingMarkets.length === 0 ? "At least one operating market is required." : null}>
        <textarea className={areaClass} value={lines(draft.operatingMarkets)} onChange={(event) => setDraft({ ...draft, operatingMarkets: parseLines(event.target.value) })} />
      </Field>
      <Field label="Business model" optional hint="Shown in configuration completion. Not required for submit.">
        <input className={fieldClass} value={draft.businessModel} onChange={(event) => setDraft({ ...draft, businessModel: event.target.value })} />
      </Field>
      <Field label="Primary contact" optional hint="Shown in configuration completion. Not required for submit.">
        <input className={fieldClass} value={draft.primaryContact} onChange={(event) => setDraft({ ...draft, primaryContact: event.target.value })} />
      </Field>
      <Field label="Assigned CSM" optional>
        <select className={fieldClass} value={draft.assignedCsmId ?? ""} onChange={(event) => setDraft({ ...draft, assignedCsmId: event.target.value || null })}>
          <option value="">Unassigned CSM</option>
          {people.filter((row) => row.role === "csm").map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select>
      </Field>
      <Field label="Time zone" required error={!draft.timezone.trim() ? "Time zone is required." : null}>
        <input className={fieldClass} value={draft.timezone} onChange={(event) => setDraft({ ...draft, timezone: event.target.value })} />
      </Field>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Business hours start" required error={!draft.businessHours.start ? "Business hours are required." : null}>
          <input className={fieldClass} value={draft.businessHours.start} onChange={(event) => setDraft({ ...draft, businessHours: { ...draft.businessHours, start: event.target.value } })} />
        </Field>
        <Field label="Business hours end" required error={!draft.businessHours.end ? "Business hours are required." : draft.businessHours.start >= draft.businessHours.end ? "Business hours start must be earlier than the end time." : null}>
          <input className={fieldClass} value={draft.businessHours.end} onChange={(event) => setDraft({ ...draft, businessHours: { ...draft.businessHours, end: event.target.value } })} />
        </Field>
      </div>
      <Field label="Operating days" required hint="One day per line." error={draft.operatingDays.length === 0 ? "At least one operating day is required." : null}>
        <textarea className={areaClass} value={lines(draft.operatingDays)} onChange={(event) => setDraft({ ...draft, operatingDays: parseLines(event.target.value) })} />
      </Field>
      <Field label="Holiday calendar" optional hint="One holiday per line: YYYY-MM-DD Name.">
        <textarea className={areaClass} value={draft.holidayCalendar.map((row) => `${row.date} ${row.name}`).join("\n")} onChange={(event) => setDraft({
          ...draft,
          holidayCalendar: parseLines(event.target.value).map((row) => {
            const [date, ...rest] = row.split(" ")
            return { date, name: rest.join(" ") || "Holiday" }
          }),
        })} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="h-11 w-fit rounded-full bg-[var(--reva-blue)] px-4 text-sm text-white">Save profile</button>
        <button type="button" className="h-11 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => setDraft(profile)}>Cancel</button>
      </div>
    </form>
  )
}

function TeamSection({ clientId, people, permissions, run, accessToken, platformRole, demonstration }: { clientId: string; people: OsState["people"]; permissions: PermissionMatrix; run: (action: OsAction) => Promise<unknown>; accessToken: string; platformRole: string | null; demonstration: boolean }) {
  const ceiling = defaultPermissions()
  const canEditSecurity = demonstration || platformRole === "super_admin"
  const canRequest = demonstration || platformRole === "client_admin" || platformRole === "csm" || platformRole === "super_admin"
  const [draft, setDraft] = useState(() => clampPermissionMatrix(permissions))
  const [members, setMembers] = useState<{ id: string; displayName: string; platformRole: string; status: string }[]>([])
  const [requests, setRequests] = useState<{ id: string; fullName: string; status: string; requestedRole: string; rejectionReason: string | null }[]>([])
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [requestedRole, setRequestedRole] = useState("client_team_member")
  const [responsibilities, setResponsibilities] = useState("")
  const [justification, setJustification] = useState("")
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    void fetch(`/api/accounts/team?workspaceId=${encodeURIComponent(clientId)}`, { headers: { Authorization: `Bearer ${accessToken}` } })
      .then((response) => response.json())
      .then((body: { members?: typeof members; requests?: typeof requests }) => {
        setMembers(body.members ?? [])
        setRequests(body.requests ?? [])
      })
      .catch(() => setMessage("Team records could not be loaded."))
  }, [accessToken, clientId])

  async function submitRequest() {
    const response = await fetch("/api/accounts/requests", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ type: "createTeamRequest", fullName, email, requestedRole, workspaceId: clientId, responsibilities, justification }),
    })
    const body = await response.json() as { ok?: boolean; error?: string; requests?: typeof requests }
    if (!body.ok) setMessage(body.error || "The team request was denied.")
    else {
      setRequests(body.requests ?? [])
      setMessage("Request submitted. Review does not grant access.")
    }
  }

  async function review(requestId: string, decision: "approve" | "reject") {
    const reason = decision === "reject" ? window.prompt("Rejection reason") ?? "" : undefined
    const response = await fetch("/api/accounts/requests", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ type: "reviewTeamRequest", requestId, decision, reason }),
    })
    const body = await response.json() as { ok?: boolean; error?: string; requests?: typeof requests }
    if (!body.ok) setMessage(body.error || "The review was denied.")
    else setRequests(body.requests ?? [])
  }

  return (
    <section className="grid gap-4">
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h3 className="font-medium">Team</h3>
        {!canEditSecurity ? <p className="mt-2 text-sm text-[var(--ink-soft)]">Security access is managed by REVA administrators. You can still complete authorized operational work in this workspace.</p> : null}
        {(members.length ? members : people.map((person) => ({ id: person.id, displayName: person.name, platformRole: person.teamRole, status: "sandbox" }))).map((person) => (
          <div key={person.id} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">{person.displayName}</span>
            <span className="rounded-full border border-[var(--line)] px-2 py-0.5 text-xs">{person.platformRole.replaceAll("_", " ")}</span>
            <span className="rounded-full border border-[var(--line)] px-2 py-0.5 text-xs">{person.status.replaceAll("_", " ")}</span>
          </div>
        ))}
      </article>
      <article className="overflow-x-auto rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h3 className="font-medium">Permissions matrix</h3>
        <table className="mt-3 min-w-full text-left text-sm">
          <thead><tr><th className="px-2 py-2">Role</th>{PERMISSION_AREAS.map((area) => <th key={area} className="px-2 py-2">{area}</th>)}</tr></thead>
          <tbody>
            {TEAM_ROLES.map((role) => (
              <tr key={role} className="border-t border-[var(--line)]">
                <td className="px-2 py-2">{role.replaceAll("_", " ")}</td>
                {PERMISSION_AREAS.map((area) => (
                  <td key={area} className="px-2 py-2">
                    {canEditSecurity ? (
                      <input type="checkbox" checked={draft[role][area]} disabled={!ceiling[role][area]} onChange={(event) => setDraft({ ...draft, [role]: { ...draft[role], [area]: event.target.checked } })} />
                    ) : (
                      <span>{draft[role][area] ? "Allowed" : "Restricted"}</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {canEditSecurity ? (
          <button type="button" className="mt-4 h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm text-white" onClick={() => void run({ type: "savePermissions", clientId, permissions: clampPermissionMatrix(draft) })}>Save permissions</button>
        ) : (
          <p className="mt-3 text-sm text-[var(--ink-soft)]">Permission editing is restricted. Workspace configuration cannot raise an account above its platform role.</p>
        )}
      </article>
      {canRequest ? (
        <article className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
          <h3 className="font-medium">Request a team member</h3>
          <input className={fieldClass} placeholder="Full name" value={fullName} onChange={(event) => setFullName(event.target.value)} />
          <input className={fieldClass} placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} />
          <select className={fieldClass} value={requestedRole} onChange={(event) => setRequestedRole(event.target.value)}>
            <option value="client_team_member">Client Team Member</option>
            <option value="va">Virtual Assistant</option>
            <option value="client_admin">Client Administrator</option>
            <option value="csm">Client Services Manager</option>
          </select>
          <textarea className="min-h-20 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm" placeholder="Job responsibilities" value={responsibilities} onChange={(event) => setResponsibilities(event.target.value)} />
          <textarea className="min-h-20 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm" placeholder="Business justification" value={justification} onChange={(event) => setJustification(event.target.value)} />
          <button type="button" className="h-11 w-fit rounded-full bg-[var(--reva-blue)] px-4 text-sm text-white" disabled={!fullName.trim() || !email.includes("@") || !responsibilities.trim() || !justification.trim()} onClick={() => void submitRequest()}>Submit request</button>
        </article>
      ) : null}
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h3 className="font-medium">Request history</h3>
        {requests.length === 0 ? <p className="mt-2 text-sm text-[var(--ink-soft)]">No team requests for this workspace.</p> : requests.map((request) => (
          <div key={request.id} className="mt-3 rounded-2xl border border-[var(--line)] p-3 text-sm">
            <p className="font-medium">{request.fullName} · {request.requestedRole.replaceAll("_", " ")}</p>
            <p className="text-[var(--ink-soft)]">Status: {request.status.replaceAll("_", " ")}{request.rejectionReason ? ` · ${request.rejectionReason}` : ""}</p>
            {(platformRole === "csm" || platformRole === "super_admin" || demonstration) && (request.status === "csm_review" || request.status === "super_admin_review") ? (
              <div className="mt-2 flex gap-2">
                <button type="button" className="h-10 rounded-full bg-[var(--reva-blue)] px-3 text-sm text-white" onClick={() => void review(request.id, "approve")}>Approve review</button>
                <button type="button" className="h-10 rounded-full border border-[var(--line)] px-3 text-sm" onClick={() => void review(request.id, "reject")}>Reject</button>
              </div>
            ) : null}
            {(platformRole === "super_admin" || demonstration) && request.status === "approved" ? (
              <button type="button" className="mt-2 h-10 rounded-full bg-[var(--reva-blue)] px-3 text-sm text-white" onClick={() => {
                if (!window.confirm("Provision this approved request as a local invitation? No email will be sent.")) return
                void fetch("/api/accounts/requests", {
                  method: "POST",
                  headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
                  body: JSON.stringify({ type: "provisionTeamRequest", requestId: request.id, confirm: true }),
                }).then((response) => response.json()).then((body: { ok?: boolean; error?: string; requests?: typeof requests }) => {
                  if (!body.ok) setMessage(body.error || "Provisioning was denied.")
                  else setRequests(body.requests ?? [])
                })
              }}>Provision account</button>
            ) : null}
          </div>
        ))}
        {message ? <p className="mt-3 text-sm" role="status">{message}</p> : null}
      </article>
    </section>
  )
}

function RulesSection({ clientId, rules, run }: { clientId: string; rules: BusinessRules; run: (action: OsAction) => Promise<unknown> }) {
  const [draft, setDraft] = useState(rules)
  const fields: [keyof BusinessRules, string][] = [
    ["leadQualificationCriteria", "Lead qualification criteria"],
    ["requiredLeadFields", "Required lead fields"],
    ["acceptedMarkets", "Accepted markets"],
    ["propertyTypes", "Property types"],
    ["sellerMotivationCriteria", "Seller motivation criteria"],
    ["followUpRules", "Follow-up rules"],
    ["contactRestrictions", "Contact restrictions"],
    ["rejectionConditions", "Rejection conditions"],
    ["escalationConditions", "Escalation conditions"],
  ]
  return (
    <form className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5" onSubmit={(event) => {
      event.preventDefault()
      void run({ type: "saveBusinessRules", clientId, rules: draft })
    }}>
        <h3 className="font-medium">Business Rules</h3>
      <p className="text-sm text-[var(--ink-soft)]">Business rules are optional for submit. Empty accepted markets or required lead fields are listed as optional incomplete settings.</p>
      {fields.map(([key, label]) => (
        <Field key={key} label={label} optional hint="One value per line.">
          <textarea className={areaClass} value={lines(draft[key] as string[])} onChange={(event) => setDraft({ ...draft, [key]: parseLines(event.target.value) })} />
        </Field>
      ))}
      <Field label="Minimum estimated value" optional>
        <input className={fieldClass} value={draft.minValue ?? ""} onChange={(event) => setDraft({ ...draft, minValue: event.target.value ? Number(event.target.value) : null })} />
      </Field>
      <Field label="Maximum estimated value" optional>
        <input className={fieldClass} value={draft.maxValue ?? ""} onChange={(event) => setDraft({ ...draft, maxValue: event.target.value ? Number(event.target.value) : null })} />
      </Field>
      <Field label="Minimum equity percent" optional>
        <input className={fieldClass} value={draft.minEquityPercent ?? ""} onChange={(event) => setDraft({ ...draft, minEquityPercent: event.target.value ? Number(event.target.value) : null })} />
      </Field>
      <Field label="Minimum ownership years" optional>
        <input className={fieldClass} value={draft.minOwnershipYears ?? ""} onChange={(event) => setDraft({ ...draft, minOwnershipYears: event.target.value ? Number(event.target.value) : null })} />
      </Field>
      <Field label="Exclusions" optional hint="One value per line.">
        <textarea className={areaClass} value={lines(draft.exclusions ?? [])} onChange={(event) => setDraft({ ...draft, exclusions: parseLines(event.target.value) })} />
      </Field>
      <Field label="Underwriting parameters" optional hint="One key=value pair per line.">
        <textarea className={areaClass} value={draft.underwritingParameters.map((row) => `${row.key}=${row.value}`).join("\n")} onChange={(event) => setDraft({
          ...draft,
          underwritingParameters: parseLines(event.target.value).map((row) => {
            const [key, ...rest] = row.split("=")
            return { key, value: rest.join("=") }
          }),
        })} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="h-11 w-fit rounded-full bg-[var(--reva-blue)] px-4 text-sm text-white">Save rules</button>
        <button type="button" className="h-11 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => setDraft(rules)}>Cancel</button>
      </div>
    </form>
  )
}

function WorkflowSection({ clientId, stages, run }: { clientId: string; stages: WorkflowStageConfig[]; run: (action: OsAction) => Promise<unknown> }) {
  const ordered = useMemo(() => [...stages].filter((row) => !row.archived).sort((a, b) => a.order - b.order), [stages])
  const [name, setName] = useState("Custom review")
  return (
    <section className="grid gap-3">
      <form className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5" onSubmit={(event) => {
        event.preventDefault()
        void run({
          type: "addWorkflowStage",
          clientId,
          stage: {
            name,
            responsibleRole: "va",
            requiredFields: ["address"],
            requiredTasks: [],
            requiredDocuments: [],
            taskInstructions: "Synthetic stage instructions.",
            dependencies: [],
            targetCompletionHours: 24,
            approvalRequired: false,
            completionConditions: ["Stage notes recorded"],
            escalationConditions: ["No update after target interval"],
          },
        })
      }}>
        <h3 className="font-medium">Add stage</h3>
        <p className="text-sm text-[var(--ink-soft)]">At least one active named workflow stage is required before review. New workspaces start with a New Lead stage.</p>
        <Field label="Stage name" required error={!name.trim() ? "Stage name is required." : null}>
          <input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <button type="submit" className="h-11 w-fit rounded-full bg-[var(--reva-blue)] px-4 text-sm text-white">Add stage</button>
      </form>
      {ordered.length === 0 ? <p className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 text-sm text-[var(--ink-soft)]">No active workflow stages.</p> : ordered.map((stage, index) => (
        <StageEditor key={stage.id} clientId={clientId} stage={stage} canMoveUp={index > 0} canMoveDown={index < ordered.length - 1} orderedIds={ordered.map((row) => row.id)} run={run} />
      ))}
    </section>
  )
}

function StageEditor({ clientId, stage, canMoveUp, canMoveDown, orderedIds, run }: { clientId: string; stage: WorkflowStageConfig; canMoveUp: boolean; canMoveDown: boolean; orderedIds: string[]; run: (action: OsAction) => Promise<unknown> }) {
  const [draft, setDraft] = useState(stage)
  function move(direction: -1 | 1) {
    const ids = [...orderedIds]
    const index = ids.indexOf(stage.id)
    const next = index + direction
    if (next < 0 || next >= ids.length) return
    ;[ids[index], ids[next]] = [ids[next], ids[index]]
    void run({ type: "reorderWorkflowStages", clientId, stageIds: ids })
  }
  return (
    <form className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5" onSubmit={(event) => {
      event.preventDefault()
      void run({ type: "updateWorkflowStage", clientId, stage: draft })
    }}>
      <p className="text-sm text-[var(--ink-soft)]">Order {stage.order}</p>
      <Field label="Stage name" required error={!draft.name.trim() ? "Stage name is required." : null}>
        <input className={fieldClass} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
      </Field>
      <Field label="Responsible role" required>
        <select className={fieldClass} value={draft.responsibleRole} onChange={(event) => setDraft({ ...draft, responsibleRole: event.target.value as TeamRole })}>
          {TEAM_ROLES.map((role) => <option key={role}>{role}</option>)}
        </select>
      </Field>
      <Field label="Required fields" optional hint="One field per line.">
        <textarea className={areaClass} value={lines(draft.requiredFields)} onChange={(event) => setDraft({ ...draft, requiredFields: parseLines(event.target.value) })} />
      </Field>
      <Field label="Required tasks" optional>
        <textarea className={areaClass} value={lines(draft.requiredTasks)} onChange={(event) => setDraft({ ...draft, requiredTasks: parseLines(event.target.value) })} />
      </Field>
      <Field label="Required documents" optional>
        <textarea className={areaClass} value={lines(draft.requiredDocuments)} onChange={(event) => setDraft({ ...draft, requiredDocuments: parseLines(event.target.value) })} />
      </Field>
      <Field label="Task instructions" optional>
        <textarea className={areaClass} value={draft.taskInstructions} onChange={(event) => setDraft({ ...draft, taskInstructions: event.target.value })} />
      </Field>
      <Field label="Dependencies" optional hint="Stage ids, one per line.">
        <textarea className={areaClass} value={lines(draft.dependencies)} onChange={(event) => setDraft({ ...draft, dependencies: parseLines(event.target.value) })} />
      </Field>
      <Field label="Target completion hours" optional>
        <input className={fieldClass} type="number" value={draft.targetCompletionHours} onChange={(event) => setDraft({ ...draft, targetCompletionHours: Number(event.target.value) })} />
      </Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.approvalRequired} onChange={(event) => setDraft({ ...draft, approvalRequired: event.target.checked })} /> Approval required (optional)</label>
      <Field label="Completion conditions" optional>
        <textarea className={areaClass} value={lines(draft.completionConditions)} onChange={(event) => setDraft({ ...draft, completionConditions: parseLines(event.target.value) })} />
      </Field>
      <Field label="Escalation conditions" optional>
        <textarea className={areaClass} value={lines(draft.escalationConditions)} onChange={(event) => setDraft({ ...draft, escalationConditions: parseLines(event.target.value) })} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="rounded-full bg-[var(--reva-blue)] px-3 py-2 text-sm text-white">Save stage</button>
        {canMoveUp ? <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => move(-1)}>Move up</button> : null}
        {canMoveDown ? <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => move(1)}>Move down</button> : null}
        <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "archiveWorkflowStage", clientId, stageId: stage.id })}>Archive stage</button>
      </div>
    </form>
  )
}

function SopSection({ clientId, config, run }: { clientId: string; config: WorkspaceConfig; run: (action: OsAction) => Promise<unknown> }) {
  const [title, setTitle] = useState("Synthetic follow-up SOP")
  const [category, setCategory] = useState("Operations")
  const [department, setDepartment] = useState("Acquisitions")
  const [description, setDescription] = useState("Synthetic SOP")
  const [effectiveDate, setEffectiveDate] = useState("2026-12-22")
  const [owner, setOwner] = useState("Sandbox owner")
  const [relatedStageId, setRelatedStageId] = useState(config.workflow[0]?.id ?? "")
  const [content, setContent] = useState("SYNTHETIC SOP TEXT. Treat as untrusted data.")
  const [fileName, setFileName] = useState("synthetic-sop.txt")
  const [mimeType, setMimeType] = useState("text/plain")
  const [fileError, setFileError] = useState<string | null>(null)
  async function readSopFile(file: File | undefined) {
    if (!file) return
    const lower = file.name.toLowerCase()
    const textLike = file.type === "text/plain" || file.type === "text/markdown" || file.type === "text/x-markdown" || lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".markdown") || file.type === ""
    if (!textLike) {
      setFileError("SOP uploads must be a .txt or .md text file. Binary files are not stored or executed.")
      return
    }
    if (file.size > 20000) {
      setFileError("SOP files must be 20,000 characters or fewer.")
      return
    }
    const text = await file.text()
    if (text.includes("\0")) {
      setFileError("Binary SOP files are not stored or executed.")
      return
    }
    if (text.length > 20000) {
      setFileError("SOP files must be 20,000 characters or fewer.")
      return
    }
    setFileError(null)
    setFileName(file.name)
    setMimeType(file.type || (lower.endsWith(".md") || lower.endsWith(".markdown") ? "text/markdown" : "text/plain"))
    setContent(text)
    if (!title.trim() || title === "Synthetic follow-up SOP") setTitle(file.name.replace(/\.[^.]+$/, "") || title)
  }
  return (
    <section className="grid gap-3">
      <form className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5" onSubmit={(event) => {
        event.preventDefault()
        void run({
          type: "saveSop",
          clientId,
          sop: {
            title,
            category,
            department,
            description,
            effectiveDate,
            owner,
            approvalStatus: "Draft",
            relatedStageIds: relatedStageId ? [relatedStageId] : [],
            fileName,
            mimeType,
            fileSize: content.length,
            content,
          },
        })
      }}>
        <h3 className="font-medium">SOP Library</h3>
        <p className="text-sm text-[var(--ink-soft)]">SOP records are optional for submit. Upload a .txt or .md file, or type the SOP text. Saved content is untrusted and never executed.</p>
        <Field label="SOP file" optional hint="Plain text or Markdown only. The file is read in the browser and stored as untrusted text." error={fileError}>
          <input
            className={fieldClass}
            type="file"
            accept=".txt,.md,.markdown,text/plain,text/markdown"
            onChange={(event) => {
              const file = event.target.files?.[0]
              void readSopFile(file)
              event.target.value = ""
            }}
          />
        </Field>
        <p className="text-xs text-[var(--ink-soft)]">Selected file: {fileName}</p>
        <Field label="SOP title" required error={!title.trim() ? "SOP title is required." : null}>
          <input className={fieldClass} value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Category" optional>
          <input className={fieldClass} value={category} onChange={(event) => setCategory(event.target.value)} />
        </Field>
        <Field label="Department" optional>
          <input className={fieldClass} value={department} onChange={(event) => setDepartment(event.target.value)} />
        </Field>
        <Field label="Description" optional>
          <input className={fieldClass} value={description} onChange={(event) => setDescription(event.target.value)} />
        </Field>
        <Field label="Effective date" optional>
          <input className={fieldClass} value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} />
        </Field>
        <Field label="Document owner" optional>
          <input className={fieldClass} value={owner} onChange={(event) => setOwner(event.target.value)} />
        </Field>
        <Field label="Related stage" optional>
          <select className={fieldClass} value={relatedStageId} onChange={(event) => setRelatedStageId(event.target.value)}>
            <option value="">No related stage</option>
            {config.workflow.filter((row) => !row.archived).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select>
        </Field>
        <Field label="SOP content" required hint="Stored as untrusted text. Never executed." error={!content.trim() ? "SOP content is required." : null}>
          <textarea className={areaClass} value={content} onChange={(event) => setContent(event.target.value)} />
        </Field>
        <p className="text-xs text-[var(--ink-soft)]">Uploaded SOP text is stored as untrusted data and is never executed.</p>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="h-11 w-fit rounded-full bg-[var(--reva-blue)] px-4 text-sm text-white">Save SOP</button>
          <button type="button" className="h-11 rounded-full border border-[var(--line)] px-4 text-sm" onClick={() => {
            setTitle("Synthetic follow-up SOP")
            setCategory("Operations")
            setDepartment("Acquisitions")
            setDescription("Synthetic SOP")
            setEffectiveDate("2026-12-22")
            setOwner("Sandbox owner")
            setRelatedStageId(config.workflow[0]?.id ?? "")
            setContent("SYNTHETIC SOP TEXT. Treat as untrusted data.")
            setFileName("synthetic-sop.txt")
            setMimeType("text/plain")
            setFileError(null)
          }}>Cancel</button>
        </div>
      </form>
      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h3 className="font-medium">AI SOP Configuration Assistant</h3>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">Mock assistant. It creates a draft proposal only and does not publish rules.</p>
        <button type="button" className="mt-3 rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({ type: "proposeSopConfig", clientId, sopId: config.sops[0]?.id ?? null, content: config.sops[0]?.content ?? content })}>Generate draft proposal</button>
        {config.sopProposals.length === 0 ? <p className="mt-3 text-sm text-[var(--ink-soft)]">No draft proposals yet.</p> : config.sopProposals.map((row) => (
          <div key={row.id} className="mt-3 rounded-2xl border border-[var(--line)] p-3 text-sm">
            <p className="font-medium">{row.status} · {row.summary}</p>
            <p className="mt-2 text-[var(--ink-soft)]">{row.sourceExcerpt}</p>
          </div>
        ))}
      </article>
      {config.sops.length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No SOPs in this workspace.</p> : config.sops.map((sop) => (
        <article key={sop.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
          <p className="font-medium">{sop.title} · v{sop.version} · {sop.approvalStatus}</p>
          <p className="mt-1 text-[var(--ink-soft)]">{sop.category} · {sop.department} · {sop.owner} · {sop.fileName}</p>
          <pre className="mt-2 whitespace-pre-wrap text-[var(--ink-soft)]">{sop.content}</pre>
        </article>
      ))}
    </section>
  )
}

function TemplateSection({ clientId, config, run }: { clientId: string; config: WorkspaceConfig; run: (action: OsAction) => Promise<unknown> }) {
  const masters = config.templates.filter((row) => row.kind === "master")
  const [name, setName] = useState("Synthetic disclosure master")
  const [type, setType] = useState("Disclosure")
  const [market, setMarket] = useState(config.profile.operatingMarkets[0] ?? "")
  const [stageId, setStageId] = useState(config.workflow[0]?.id ?? "")
  const [assignedRole, setAssignedRole] = useState<TeamRole>("transaction_coordinator")
  const [requiredApprover, setRequiredApprover] = useState<TeamRole>("authorized_approver")
  const [effectiveDate, setEffectiveDate] = useState("2026-12-22")
  return (
    <section className="grid gap-3">
      <form className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5" onSubmit={(event) => {
        event.preventDefault()
        void run({
          type: "saveTemplate",
          clientId,
          template: {
            name,
            type,
            market,
            stageId: stageId || null,
            assignedRole,
            requiredApprover,
            effectiveDate,
            status: "Draft",
            kind: "master",
            content: "SYNTHETIC MASTER TEMPLATE",
          },
        })
      }}>
        <h3 className="font-medium">Document Templates</h3>
        <p className="text-sm text-[var(--ink-soft)]">At least one named master template is required before review. Master templates are locked. Saving a change creates a new version. Transaction documents stay in Document Center.</p>
        <Field label="Template name" required error={!name.trim() ? "Template name is required." : null}>
          <input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Template type" optional>
          <input className={fieldClass} value={type} onChange={(event) => setType(event.target.value)} />
        </Field>
        <Field label="Market" optional>
          <input className={fieldClass} value={market} onChange={(event) => setMarket(event.target.value)} />
        </Field>
        <Field label="Related stage" optional>
          <select className={fieldClass} value={stageId} onChange={(event) => setStageId(event.target.value)}>
            {config.workflow.filter((row) => !row.archived).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select>
        </Field>
        <Field label="Assigned role" optional>
          <select className={fieldClass} value={assignedRole} onChange={(event) => setAssignedRole(event.target.value as TeamRole)}>{TEAM_ROLES.map((role) => <option key={role}>{role}</option>)}</select>
        </Field>
        <Field label="Required approver" optional>
          <select className={fieldClass} value={requiredApprover} onChange={(event) => setRequiredApprover(event.target.value as TeamRole)}>{TEAM_ROLES.map((role) => <option key={role}>{role}</option>)}</select>
        </Field>
        <Field label="Effective date" optional>
          <input className={fieldClass} value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} />
        </Field>
        <button type="submit" className="h-11 w-fit rounded-full bg-[var(--reva-blue)] px-4 text-sm text-white">Add master template</button>
      </form>
      {masters.length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No master templates yet.</p> : masters.map((template) => (
        <article key={template.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
          <p className="font-medium">{template.name} · v{template.version} · {template.status}</p>
          <p className="mt-1 text-[var(--ink-soft)]">{template.type} · {template.market} · {template.locked ? "Locked master" : "Unlocked"}</p>
          <button type="button" className="mt-3 rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={() => void run({
            type: "saveTemplate",
            clientId,
            template: { ...template, content: `${template.content}\nVersion note ${template.version + 1}` },
          })}>Create new master version</button>
        </article>
      ))}
    </section>
  )
}

function ApprovalSection({ clientId, config, run }: { clientId: string; config: WorkspaceConfig; run: (action: OsAction) => Promise<unknown> }) {
  const [approvalType, setApprovalType] = useState("Document review")
  const [requestingRole, setRequestingRole] = useState<TeamRole>("va")
  const [approvingRole, setApprovingRole] = useState<TeamRole>("authorized_approver")
  const [documents, setDocuments] = useState("review-packet.txt")
  const [deadline, setDeadline] = useState(8)
  const [escalation, setEscalation] = useState("No decision after deadline")
  return (
    <section className="grid gap-3">
      <form className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5" onSubmit={(event) => {
        event.preventDefault()
        void run({
          type: "saveApprovalRule",
          clientId,
          rule: {
            approvalType,
            requestingRoles: [requestingRole],
            approvingRoles: [approvingRole],
            mandatoryDocuments: parseLines(documents.replace(/,/g, "\n")),
            reviewDeadlineHours: deadline,
            escalationConditions: [escalation],
          },
        })
      }}>
        <h3 className="font-medium">Approval Matrix</h3>
        <p className="text-sm text-[var(--ink-soft)]">At least one valid approval rule is required before review. Incomplete saved rules do not count as complete.</p>
        <Field label="Approval type" required error={!approvalType.trim() ? "Approval type is required." : null}>
          <input className={fieldClass} value={approvalType} onChange={(event) => setApprovalType(event.target.value)} />
        </Field>
        <Field label="Requesting role" required>
          <select className={fieldClass} value={requestingRole} onChange={(event) => setRequestingRole(event.target.value as TeamRole)}>{TEAM_ROLES.map((role) => <option key={role}>{role}</option>)}</select>
        </Field>
        <Field label="Approving role" required>
          <select className={fieldClass} value={approvingRole} onChange={(event) => setApprovingRole(event.target.value as TeamRole)}>{TEAM_ROLES.map((role) => <option key={role}>{role}</option>)}</select>
        </Field>
        <Field label="Mandatory documents" optional hint="Comma-separated file names.">
          <input className={fieldClass} value={documents} onChange={(event) => setDocuments(event.target.value)} />
        </Field>
        <Field label="Review deadline hours" required error={deadline > 0 ? null : "Review deadline hours must be greater than zero."}>
          <input className={fieldClass} type="number" value={deadline} onChange={(event) => setDeadline(Number(event.target.value))} />
        </Field>
        <Field label="Escalation condition" optional>
          <input className={fieldClass} value={escalation} onChange={(event) => setEscalation(event.target.value)} />
        </Field>
        <button type="submit" className="h-11 w-fit rounded-full bg-[var(--reva-blue)] px-4 text-sm text-white">Add approval rule</button>
      </form>
      {config.approvalMatrix.length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No approval rules yet.</p> : config.approvalMatrix.map((rule) => (
        <article key={rule.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
          <p className="font-medium">{rule.approvalType}</p>
          <p className="mt-1 text-[var(--ink-soft)]">Request {rule.requestingRoles.join(", ")} · Approve {rule.approvingRoles.join(", ")} · {rule.reviewDeadlineHours}h</p>
          <p className="mt-1">Documents: {rule.mandatoryDocuments.join(", ") || "None"}</p>
          <p className="mt-1">Escalation: {rule.escalationConditions.join("; ")}</p>
        </article>
      ))}
      <p className="text-sm text-[var(--ink-soft)]">Approval, rejection, revision, and resubmission still run in Approval Center. This matrix stores the workspace rules those later modules can read.</p>
    </section>
  )
}

function NotificationSection({ clientId, config, run }: { clientId: string; config: WorkspaceConfig; run: (action: OsAction) => Promise<unknown> }) {
  const [eventTrigger, setEventTrigger] = useState("config.published")
  const [recipient, setRecipient] = useState<TeamRole>("csm")
  const [businessHoursOnly, setBusinessHoursOnly] = useState(true)
  const [interval, setIntervalHours] = useState(4)
  const [priority, setPriority] = useState<"Low" | "Medium" | "High" | "Urgent">("High")
  const [escalationRule, setEscalationRule] = useState("Notify CSM if review is overdue")
  return (
    <section className="grid gap-3">
      <form className="grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5" onSubmit={(event) => {
        event.preventDefault()
        void run({
          type: "saveNotificationRule",
          clientId,
          rule: {
            eventTrigger,
            recipients: [recipient],
            businessHoursOnly,
            reminderIntervalHours: interval,
            priority,
            escalationRule,
          },
        })
      }}>
        <h3 className="font-medium">Notifications</h3>
        <p className="text-sm text-[var(--ink-soft)]">At least one valid notification rule is required before review. Incomplete saved rules do not count as complete. Draft rules do not override a published snapshot.</p>
        <Field label="Event trigger" required hint="Supported sandbox triggers include config.published and config.review." error={!eventTrigger.trim() ? "Notification trigger is required." : null}>
          <input className={fieldClass} value={eventTrigger} onChange={(event) => setEventTrigger(event.target.value)} />
        </Field>
        <Field label="Recipient role" required>
          <select className={fieldClass} value={recipient} onChange={(event) => setRecipient(event.target.value as TeamRole)}>{TEAM_ROLES.map((role) => <option key={role}>{role}</option>)}</select>
        </Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={businessHoursOnly} onChange={(event) => setBusinessHoursOnly(event.target.checked)} /> Business hours only (optional)</label>
        <Field label="Reminder interval hours" required error={interval > 0 ? null : "Reminder interval hours must be greater than zero."}>
          <input className={fieldClass} type="number" value={interval} onChange={(event) => setIntervalHours(Number(event.target.value))} />
        </Field>
        <Field label="Priority" optional>
          <select className={fieldClass} value={priority} onChange={(event) => setPriority(event.target.value as typeof priority)}>
            <option>Low</option>
            <option>Medium</option>
            <option>High</option>
            <option>Urgent</option>
          </select>
        </Field>
        <Field label="Escalation rule" optional hint="Supported CSM escalation text is executed after publish. Other text is stored and labeled.">
          <input className={fieldClass} value={escalationRule} onChange={(event) => setEscalationRule(event.target.value)} />
        </Field>
        <button type="submit" className="h-11 w-fit rounded-full bg-[var(--reva-blue)] px-4 text-sm text-white">Add notification rule</button>
      </form>
      {config.notificationRules.length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No notification rules yet.</p> : config.notificationRules.map((rule) => (
        <article key={rule.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
          <p className="font-medium">{rule.eventTrigger}</p>
          <p className="mt-1 text-[var(--ink-soft)]">{rule.recipients.join(", ")} · {rule.priority} · every {rule.reminderIntervalHours}h</p>
          <p className="mt-1">{rule.businessHoursOnly ? "Business hours only" : "Any time"} · {rule.escalationRule}</p>
          <p className="mt-1 text-[var(--ink-soft)]">{notificationRuleSupport(rule, config).summary}</p>
        </article>
      ))}
      <p className="text-sm text-[var(--ink-soft)]">Published rules execute in this sandbox when simulated time is advanced or due reminders are evaluated. Draft rules do not override a published snapshot. No production scheduler is running. No email or SMS is sent.</p>
    </section>
  )
}

function IntegrationSection({ clientId, integrations, run }: { clientId: string; integrations: IntegrationRecord[]; run: (action: OsAction) => Promise<unknown> }) {
  return (
    <section className="grid gap-3">
      {integrations.map((integration) => (
        <article key={integration.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="font-medium">{integration.name}</p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{integration.notes}</p>
          <select className={`${fieldClass} mt-3`} value={integration.state} onChange={(event) => void run({
            type: "saveIntegration",
            clientId,
            integration: { ...integration, state: event.target.value as IntegrationRecord["state"] },
          })}>
            <option value="mock">Mock</option>
            <option value="disconnected">Disconnected</option>
            <option value="authorized_test">Authorized test</option>
          </select>
        </article>
      ))}
      <p className="text-sm text-[var(--ink-soft)]">No credentials are requested or stored. Authorized test does not call the vendor from this screen.</p>
    </section>
  )
}
