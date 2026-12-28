import { useEffect, useMemo, useState } from "react"
import { ChevronRight, Link2, Plus, Shield, UserRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import type { AccountAction, AccountAuditEvent, AccountProfile, InvitationRecord, PersonMappingReport, PlatformRole, ProductPermission, WorkspaceAssignment } from "@/accounts/types"
import { PERMISSION_LABELS, PLATFORM_ROLES, PRODUCT_PERMISSIONS, ROLE_LABELS, STATUS_LABELS, linkingLabel, roleProductCeiling } from "@/accounts/roles"
import { SuperAdminSetup } from "@/accounts/super-admin-setup"
import { TestAccountCenter } from "@/accounts/test-account-center"
import type { TeamMemberRequest } from "@/accounts/types"

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--reva-blue)]"

type WorkspaceOption = { id: string; name: string }
type VerifiedIdentity = { authUserId: string; email: string | null }

type DirectoryPayload = {
  ok: boolean
  error?: string
  simulation?: boolean
  bootstrapComplete?: boolean
  verifiedIdentity?: VerifiedIdentity
  workspaces?: WorkspaceOption[]
  authUserDirectory?: { available: boolean; reason: string }
  accounts?: AccountProfile[]
  assignments?: WorkspaceAssignment[]
  mappingReports?: PersonMappingReport[]
  workspacePeople?: { id: string; clientId: string; name: string; role: string; teamRole: string }[]
  invitations?: InvitationRecord[]
  teamRequests?: TeamMemberRequest[]
  provisioning?: { mode: string; liveAvailable: boolean; reason: string }
  audit?: AccountAuditEvent[]
}

async function accountApi(path: string, token: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
  })
  return await response.json() as DirectoryPayload
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "A"
}

function workspaceName(workspaces: WorkspaceOption[], id: string) {
  return workspaces.find((row) => row.id === id)?.name ?? id
}

export function AccountAdministration({ accessToken }: { accessToken: string }) {
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("")
  const [role, setRole] = useState("")
  const [accounts, setAccounts] = useState<AccountProfile[]>([])
  const [assignments, setAssignments] = useState<WorkspaceAssignment[]>([])
  const [mappingReports, setMappingReports] = useState<PersonMappingReport[]>([])
  const [workspacePeople, setWorkspacePeople] = useState<{ id: string; clientId: string; name: string; role: string; teamRole: string }[]>([])
  const [audit, setAudit] = useState<AccountAuditEvent[]>([])
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [bootstrapComplete, setBootstrapComplete] = useState(false)
  const [identity, setIdentity] = useState<VerifiedIdentity | null>(null)
  const [directoryBlocked, setDirectoryBlocked] = useState("Auth user lookup is blocked.")
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteName, setInviteName] = useState("")
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteRole, setInviteRole] = useState<PlatformRole>("client_team_member")
  const [inviteWorkspaces, setInviteWorkspaces] = useState<string[]>(["purchrock"])
  const [draftRole, setDraftRole] = useState<PlatformRole>("client_team_member")
  const [draftWorkspaces, setDraftWorkspaces] = useState<string[]>([])
  const [workspaceQuery, setWorkspaceQuery] = useState("")
  const [linkConfirm, setLinkConfirm] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [teamRequests, setTeamRequests] = useState<TeamMemberRequest[]>([])
  const [provisioning, setProvisioning] = useState<{ mode: string; liveAvailable: boolean; reason: string } | null>(null)

  async function reload() {
    const params = new URLSearchParams()
    if (query) params.set("q", query)
    if (status) params.set("status", status)
    if (role) params.set("role", role)
    const body = await accountApi(`/api/accounts/directory?${params.toString()}`, accessToken)
    if (!body.ok) throw new Error(body.error || "Unable to load accounts.")
    setAccounts(body.accounts ?? [])
    setAssignments(body.assignments ?? [])
    setMappingReports(body.mappingReports ?? [])
    setWorkspacePeople(body.workspacePeople ?? [])
    setAudit(body.audit ?? [])
    setWorkspaces(body.workspaces ?? [])
    setBootstrapComplete(Boolean(body.bootstrapComplete))
    setIdentity(body.verifiedIdentity ?? null)
    setDirectoryBlocked(body.authUserDirectory?.reason || "Auth user lookup is blocked.")
    setTeamRequests(body.teamRequests ?? [])
    setProvisioning(body.provisioning ?? null)
  }

  useEffect(() => {
    setLoading(true)
    void reload().catch((err: unknown) => setError(err instanceof Error ? err.message : "Unable to load accounts.")).finally(() => setLoading(false))
  }, [accessToken, query, status, role])

  const selected = useMemo(() => accounts.find((row) => row.id === selectedId) ?? null, [accounts, selectedId])

  useEffect(() => {
    if (!selected) return
    setDraftRole(selected.platformRole)
    setDraftWorkspaces(selected.workspaceIds)
    setLinkConfirm(false)
    setDirty(false)
    setWorkspaceQuery("")
  }, [selected?.id])

  async function run(action: AccountAction, success: string) {
    setSaving(true)
    setError(null)
    setNotice(null)
    const body = await accountApi("/api/accounts/action", accessToken, { method: "POST", body: JSON.stringify(action) })
    setSaving(false)
    if (!body.ok) {
      setError(body.error || "The account action was denied.")
      return false
    }
    setAccounts(body.accounts ?? [])
    setAssignments(body.assignments ?? [])
    setMappingReports(body.mappingReports ?? mappingReports)
    setWorkspacePeople(body.workspacePeople ?? workspacePeople)
    setAudit(body.audit ?? [])
    setWorkspaces(body.workspaces ?? workspaces)
    setBootstrapComplete(Boolean(body.bootstrapComplete))
    setNotice(success)
    setDirty(false)
    return true
  }

  function selectAccount(id: string) {
    setSelectedId(id)
    if (window.matchMedia("(max-width: 1023px)").matches) setMobileOpen(true)
  }

  const stats = {
    total: accounts.length,
    linked: accounts.filter((row) => row.authUserId).length,
    pending: accounts.filter((row) => row.status === "invitation_pending").length,
    suspended: accounts.filter((row) => row.status === "suspended").length,
  }

  const detail = selected ? (
    <AccountDetail
      account={selected}
      workspaces={workspaces}
      assignments={assignments}
      mappingReports={mappingReports.filter((row) => row.accountId === selected.id)}
      workspacePeople={workspacePeople}
      onMapPerson={(workspaceId, personId) => void run({ type: "mapAccountPerson", accountId: selected.id, workspaceId, personId }, "Account mapped to the selected workspace person.")}
      audit={audit}
      identity={identity}
      directoryBlocked={directoryBlocked}
      draftRole={draftRole}
      draftWorkspaces={draftWorkspaces}
      workspaceQuery={workspaceQuery}
      dirty={dirty}
      saving={saving}
      linkConfirm={linkConfirm}
      onDraftRole={(value) => { setDraftRole(value); setDirty(true) }}
      onDraftWorkspaces={(value) => { setDraftWorkspaces(value); setDirty(true) }}
      onWorkspaceQuery={setWorkspaceQuery}
      onLinkConfirm={setLinkConfirm}
      onSave={() => void run({ type: "assignPlatformRole", accountId: selected.id, platformRole: draftRole }, "Role saved.").then((ok) => {
        if (ok) void run({ type: "assignWorkspaces", accountId: selected.id, workspaceIds: draftWorkspaces }, "Workspace access saved.")
      })}
      onOverride={(permission, granted) => void run({ type: "setPermissionOverride", accountId: selected.id, permission, granted }, "Permission setting saved.")}
      onLink={() => void run({ type: "linkAuthenticatedAccount", accountId: selected.id, confirm: true, source: "current_session" }, "Authenticated account linked.")}
      onSuspend={() => {
        if (window.confirm(`Suspend ${selected.displayName}? This account will be denied on the next access check.`)) {
          void run({ type: "suspendAccount", accountId: selected.id }, "Account suspended.")
        }
      }}
      onReactivate={() => void run({ type: "reactivateAccount", accountId: selected.id }, "Account reactivated.")}
      onActivate={() => void run({ type: "simulateActivate", accountId: selected.id }, "Sandbox invitation activated. No live Auth user was created.")}
    />
  ) : (
    <div className="rounded-3xl border border-dashed border-[var(--line)] p-6 text-sm text-[var(--ink-soft)]">
      Select an account from the directory to review profile, access, linking, and history.
    </div>
  )

  return (
    <section className="grid gap-4">
      <SuperAdminSetup
        accessToken={accessToken}
        bootstrapComplete={bootstrapComplete}
        identity={identity}
        onCompleted={() => void reload()}
      />

      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Account Administration</h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--ink-soft)]">
              {bootstrapComplete
                ? "Account administration. Identity is the verified authenticated user id, not the email address."
                : "Sandbox simulation. Invitations stay local. No email is sent, no password is stored, and Super Admin bootstrap is not complete."}
            </p>
          </div>
          <Button type="button" size="lg" onClick={() => setInviteOpen((value) => !value)}>
            <Plus />
            Add user
          </Button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Accounts" value={String(stats.total)} />
          <Stat label="Linked" value={String(stats.linked)} />
          <Stat label="Invitation pending" value={String(stats.pending)} />
          <Stat label="Suspended" value={String(stats.suspended)} />
        </div>

        {identity ? (
          <p className="mt-4 rounded-2xl border border-[var(--line)] bg-[var(--desk)] px-4 py-3 text-sm">
            Current verified identity: <span className="font-medium">{identity.email ?? "Signed-in user"}</span>
            <span className="mt-1 block text-[var(--ink-soft)]">Authenticated user id: {identity.authUserId}</span>
          </p>
        ) : null}

        {error ? <p className="mt-3 text-sm text-red-400" role="alert">{error}</p> : null}
        {notice ? <p className="mt-3 text-sm text-[var(--ink)]" role="status">{notice}</p> : null}
        {loading ? <p className="mt-3 text-sm text-[var(--ink-soft)]">Loading accounts…</p> : null}

        <div className="mt-4 grid gap-2 md:grid-cols-3">
          <label className="grid gap-1 text-sm">
            Search accounts
            <input className={fieldClass} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, email, or role" />
          </label>
          <label className="grid gap-1 text-sm">
            Status
            <select className={fieldClass} value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="invitation_pending">Invitation pending</option>
              <option value="suspended">Suspended</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Role
            <select className={fieldClass} value={role} onChange={(event) => setRole(event.target.value)}>
              <option value="">All roles</option>
              {PLATFORM_ROLES.map((item) => <option key={item} value={item}>{ROLE_LABELS[item]}</option>)}
            </select>
          </label>
        </div>

        {inviteOpen ? (
          <div className="mt-4 grid gap-3 rounded-2xl border border-[var(--line)] p-4">
            <h3 className="text-sm font-medium">Add user</h3>
            <p className="text-sm text-[var(--ink-soft)]">This records a local invitation. It does not send email or create a password.</p>
            <input className={fieldClass} placeholder="Display name" value={inviteName} onChange={(event) => setInviteName(event.target.value)} />
            <input className={fieldClass} placeholder="Email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} />
            <select className={fieldClass} value={inviteRole} onChange={(event) => setInviteRole(event.target.value as PlatformRole)}>
              {PLATFORM_ROLES.map((item) => <option key={item} value={item}>{ROLE_LABELS[item]}</option>)}
            </select>
            <WorkspacePicker workspaces={workspaces} selected={inviteWorkspaces} query="" onQuery={() => undefined} onChange={setInviteWorkspaces} />
            <Button
              type="button"
              size="lg"
              disabled={saving || !inviteName.trim() || !inviteEmail.includes("@")}
              onClick={() => void run({
                type: "inviteAccount",
                email: inviteEmail,
                displayName: inviteName,
                platformRole: inviteRole,
                workspaceIds: inviteWorkspaces,
              }, "Invitation recorded locally. No email was sent.").then((ok) => { if (ok) setInviteOpen(false) })}
            >
              Save invitation
            </Button>
          </div>
        ) : null}

        <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="overflow-hidden rounded-2xl border border-[var(--line)]">
            <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_8rem_7rem_2rem] gap-3 border-b border-[var(--line)] bg-[var(--desk)] px-4 py-3 text-xs font-medium text-[var(--ink-soft)] md:grid">
              <span>Account</span>
              <span>Role and workspaces</span>
              <span>Status</span>
              <span>Linking</span>
              <span className="sr-only">Open</span>
            </div>
            <ul>
              {accounts.map((account) => {
                const selectedRow = selectedId === account.id
                return (
                  <li key={account.id}>
                    <button
                      type="button"
                      className={`grid w-full gap-2 border-b border-[var(--line)] px-4 py-3 text-left transition-colors hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--reva-blue)] md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_8rem_7rem_2rem] md:items-center ${selectedRow ? "bg-[var(--surface-2)]" : "bg-[var(--surface)]"}`}
                      onClick={() => selectAccount(account.id)}
                    >
                      <span className="flex items-center gap-3">
                        <span className="flex size-10 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--desk)] text-xs font-semibold">{initials(account.displayName)}</span>
                        <span>
                          <span className="block font-medium">{account.displayName}</span>
                          <span className="block text-sm text-[var(--ink-soft)]">{account.email}</span>
                          <span className="mt-1 inline-flex rounded-full border border-[var(--line)] px-2 py-0.5 text-xs text-[var(--ink-soft)]">
                            {account.id === "owner-super-admin" ? "Administrator account" : account.id.startsWith("sim-") ? "Synthetic test account" : "Provisioned account"}
                          </span>
                        </span>
                      </span>
                      <span className="text-sm">
                        <span className="block">{ROLE_LABELS[account.platformRole]}</span>
                        <span className="block text-[var(--ink-soft)]">{account.workspaceIds.map((id) => workspaceName(workspaces, id)).join(", ") || "No workspaces"}</span>
                      </span>
                      <span className="text-sm">{STATUS_LABELS[account.status]}</span>
                      <span className="text-sm">{linkingLabel(account.authUserId)}</span>
                      <ChevronRight className="hidden size-4 text-[var(--ink-soft)] md:block" />
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
          <div className="hidden lg:block">{detail}</div>
        </div>
      </article>

      <TestAccountCenter accessToken={accessToken} accounts={accounts} provisioning={provisioning} onUpdated={() => void reload()} />

      <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-lg font-semibold">Team member requests</h2>
        {teamRequests.length === 0 ? <p className="mt-2 text-sm text-[var(--ink-soft)]">No team requests yet.</p> : teamRequests.map((request) => (
          <div key={request.id} className="mt-3 rounded-2xl border border-[var(--line)] p-3 text-sm">
            <p className="font-medium">{request.fullName} · {ROLE_LABELS[request.requestedRole]} · {request.workspaceId}</p>
            <p className="text-[var(--ink-soft)]">Status: {request.status.replaceAll("_", " ")}{request.rejectionReason ? ` · ${request.rejectionReason}` : ""}</p>
            {request.status === "super_admin_review" ? (
              <div className="mt-2 flex gap-2">
                <Button type="button" size="lg" onClick={() => void accountApi("/api/accounts/requests", accessToken, { method: "POST", body: JSON.stringify({ type: "reviewTeamRequest", requestId: request.id, decision: "approve" }) }).then(() => reload())}>Approve security permissions</Button>
                <Button type="button" size="lg" variant="outline" onClick={() => {
                  const reason = window.prompt("Rejection reason") ?? ""
                  void accountApi("/api/accounts/requests", accessToken, { method: "POST", body: JSON.stringify({ type: "reviewTeamRequest", requestId: request.id, decision: "reject", reason }) }).then(() => reload())
                }}>Reject</Button>
              </div>
            ) : null}
            {request.status === "approved" ? (
              <Button type="button" className="mt-2" size="lg" onClick={() => {
                if (!window.confirm("Provision this approved request as a local invitation? No email will be sent.")) return
                void accountApi("/api/accounts/requests", accessToken, { method: "POST", body: JSON.stringify({ type: "provisionTeamRequest", requestId: request.id, confirm: true }) }).then(() => reload())
              }}>Provision account</Button>
            ) : null}
          </div>
        ))}
      </article>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{selected?.displayName ?? "Account details"}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-6">{detail}</div>
        </SheetContent>
      </Sheet>
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--desk)] px-4 py-3">
      <p className="text-xs text-[var(--ink-soft)]">{label}</p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
    </div>
  )
}

function WorkspacePicker({
  workspaces,
  selected,
  query,
  onQuery,
  onChange,
}: {
  workspaces: WorkspaceOption[]
  selected: string[]
  query: string
  onQuery: (value: string) => void
  onChange: (value: string[]) => void
}) {
  const visible = workspaces.filter((row) => `${row.name} ${row.id}`.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <div className="grid gap-2">
      <input className={fieldClass} value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Search workspaces" />
      <div className="grid gap-2">
        {visible.map((workspace) => {
          const checked = selected.includes(workspace.id)
          return (
            <label key={workspace.id} className="flex min-h-11 items-center gap-3 rounded-xl border border-[var(--line)] px-3 text-sm hover:bg-[var(--surface-2)]">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onChange(checked ? selected.filter((id) => id !== workspace.id) : [...selected, workspace.id])}
              />
              <span>{workspace.name}</span>
              <span className="text-[var(--ink-soft)]">{workspace.id}</span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

function AccountDetail({
  account,
  workspaces,
  assignments,
  mappingReports,
  workspacePeople,
  onMapPerson,
  audit,
  identity,
  directoryBlocked,
  draftRole,
  draftWorkspaces,
  workspaceQuery,
  dirty,
  saving,
  linkConfirm,
  onDraftRole,
  onDraftWorkspaces,
  onWorkspaceQuery,
  onLinkConfirm,
  onSave,
  onOverride,
  onLink,
  onSuspend,
  onReactivate,
  onActivate,
}: {
  account: AccountProfile
  workspaces: WorkspaceOption[]
  assignments: WorkspaceAssignment[]
  mappingReports: PersonMappingReport[]
  workspacePeople: { id: string; clientId: string; name: string; role: string; teamRole: string }[]
  onMapPerson: (workspaceId: string, personId: string) => void
  audit: AccountAuditEvent[]
  identity: VerifiedIdentity | null
  directoryBlocked: string
  draftRole: PlatformRole
  draftWorkspaces: string[]
  workspaceQuery: string
  dirty: boolean
  saving: boolean
  linkConfirm: boolean
  onDraftRole: (role: PlatformRole) => void
  onDraftWorkspaces: (ids: string[]) => void
  onWorkspaceQuery: (value: string) => void
  onLinkConfirm: (value: boolean) => void
  onSave: () => void
  onOverride: (permission: ProductPermission, granted: boolean | null) => void
  onLink: () => void
  onSuspend: () => void
  onReactivate: () => void
  onActivate: () => void
}) {
  const ceiling = roleProductCeiling(draftRole)
  const linkingCurrentOperator = Boolean(identity && account.platformRole !== "super_admin")
  return (
    <div className="grid gap-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
      <section className="grid gap-2">
        <h3 className="flex items-center gap-2 text-sm font-medium"><UserRound className="size-4" /> Profile</h3>
        <p className="text-lg font-semibold">{account.displayName}</p>
        <p className="text-sm text-[var(--ink-soft)]">{account.email}</p>
        <p className="text-sm">Account id: {account.id}</p>
        <p className="text-sm">{account.id.startsWith("sim-") ? "Synthetic sandbox account" : "Authenticated account record"}</p>
        <p className="text-sm">Status: {STATUS_LABELS[account.status]}</p>
      </section>

      <section className="grid gap-2">
        <h3 className="text-sm font-medium">Roles and permissions</h3>
        <label className="grid gap-1 text-sm">
          Platform role
          <select className={fieldClass} value={draftRole} onChange={(event) => onDraftRole(event.target.value as PlatformRole)}>
            {PLATFORM_ROLES.map((item) => <option key={item} value={item}>{ROLE_LABELS[item]}</option>)}
          </select>
        </label>
        {PRODUCT_PERMISSIONS.map((permission) => {
          const allowed = ceiling[permission]
          const current = account.permissionOverrides[permission]
          return (
            <label key={permission} className="grid gap-1 text-sm">
              {PERMISSION_LABELS[permission]}
              <select
                className={fieldClass}
                value={current === true ? "grant" : current === false ? "deny" : "default"}
                disabled={!allowed && current !== false}
                onChange={(event) => {
                  const value = event.target.value
                  onOverride(permission, value === "grant" ? true : value === "deny" ? false : null)
                }}
              >
                <option value="default">{allowed ? "Allowed by role" : "Restricted by role ceiling"}</option>
                <option value="grant" disabled={!allowed}>Grant within ceiling</option>
                <option value="deny">Revoke</option>
              </select>
              {!allowed ? <span className="text-xs text-[var(--ink-soft)]">This role cannot receive {PERMISSION_LABELS[permission]}.</span> : null}
            </label>
          )
        })}
      </section>

      <section className="grid gap-2">
        <h3 className="text-sm font-medium">Workspace access</h3>
        <WorkspacePicker workspaces={workspaces} selected={draftWorkspaces} query={workspaceQuery} onQuery={onWorkspaceQuery} onChange={onDraftWorkspaces} />
        {assignments.filter((row) => draftWorkspaces.includes(row.workspaceId)).map((row) => (
          <p key={row.workspaceId} className="text-sm text-[var(--ink-soft)]">
            {workspaceName(workspaces, row.workspaceId)} staff: CSM {row.csmAccountIds.join(", ") || "none"} · VA {row.vaAccountIds.join(", ") || "none"}
          </p>
        ))}
      </section>

      <section className="grid gap-2">
        <h3 className="text-sm font-medium">Workspace person mapping</h3>
        <p className="text-sm text-[var(--ink-soft)]">Authenticated accounts act as a specific workspace person. Ambiguous legacy matches are reported and are not guessed.</p>
        {mappingReports.length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No workspace mapping is available for this account.</p> : mappingReports.map((report) => {
          const person = workspacePeople.find((row) => row.id === report.personId)
          return (
            <div key={`${report.accountId}:${report.workspaceId}`} className="rounded-2xl border border-[var(--line)] p-3 text-sm">
              <p className="font-medium">{workspaceName(workspaces, report.workspaceId)}</p>
              <p>Status: {report.status}{person ? ` · ${person.name}` : ""}</p>
              {report.reason ? <p className="text-[var(--ink-soft)]">{report.reason}</p> : null}
              {report.status !== "mapped" ? (
                <label className="mt-2 grid gap-1">
                  Map to workspace person
                  <select
                    className={fieldClass}
                    defaultValue=""
                    onChange={(event) => {
                      if (event.target.value) onMapPerson(report.workspaceId, event.target.value)
                    }}
                  >
                    <option value="">Select a person</option>
                    {workspacePeople.filter((row) => report.candidatePersonIds.includes(row.id)).map((row) => (
                      <option key={row.id} value={row.id}>{row.name} · {row.id}</option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
          )
        })}
      </section>

      <section className="grid gap-2">
        <h3 className="flex items-center gap-2 text-sm font-medium"><Link2 className="size-4" /> Authentication and security</h3>
        <p className="text-sm">Linking status: {linkingLabel(account.authUserId)}</p>
        <p className="text-sm leading-relaxed text-[var(--ink-soft)]">
          An authenticated account is a person who signed in through Supabase Auth. The stable Auth user id is the identity key. An email address is not proof of administrative authority.
        </p>
        <p className="text-sm text-[var(--ink-soft)]">{directoryBlocked}</p>
        {identity ? <p className="text-sm">Current verified identity: {identity.authUserId}</p> : null}
        {account.authUserId ? <p className="text-sm">Linked authenticated user id: {account.authUserId}</p> : null}
        {!account.authUserId ? (
          <div className="grid gap-2 rounded-2xl border border-[var(--line)] p-3">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={linkConfirm} onChange={(event) => onLinkConfirm(event.target.checked)} />
              Link the current verified sign-in to this account.
            </label>
            {linkingCurrentOperator ? (
              <p className="text-sm text-[var(--ink)]">Warning: linking your current sign-in to a non-Super Admin account will change your access immediately and can remove Account Administration.</p>
            ) : null}
            <Button type="button" variant="outline" size="lg" disabled={saving || !linkConfirm || !identity} onClick={onLink}>
              <Shield />
              Link authenticated account
            </Button>
          </div>
        ) : null}
      </section>

      <section className="grid gap-2">
        <h3 className="text-sm font-medium">Activity history</h3>
        <ul className="grid gap-2">
          {audit.filter((event) => event.targetAccountId === account.id || event.actorAccountId === account.id).slice(0, 8).map((event) => (
            <li key={event.id} className="text-sm text-[var(--ink-soft)]">{event.at} · {event.action} · {event.outcome} · {event.detail}</li>
          ))}
        </ul>
      </section>

      {dirty ? <p className="text-sm">Unsaved role or workspace changes.</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="lg" disabled={saving || !dirty} onClick={onSave}>Save changes</Button>
        {account.status === "invitation_pending" ? <Button type="button" variant="outline" size="lg" onClick={onActivate}>Simulate activation</Button> : null}
        {account.status === "suspended" ? (
          <Button type="button" variant="secondary" size="lg" onClick={onReactivate}>Reactivate account</Button>
        ) : (
          <Button type="button" variant="destructive" size="lg" onClick={onSuspend}>Suspend account</Button>
        )}
      </div>
    </div>
  )
}
