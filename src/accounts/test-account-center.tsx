import { useState } from "react"
import { Button } from "@/components/ui/button"
import type { AccountProfile } from "@/accounts/types"
import { ROLE_LABELS, STATUS_LABELS, linkingLabel } from "@/accounts/roles"
import { isPermanentTestAccountId } from "@/accounts/test-accounts"

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--reva-blue)]"

type Provisioning = { mode: string; liveAvailable: boolean; reason: string }

export function TestAccountCenter({
  accessToken,
  accounts,
  provisioning,
  onUpdated,
}: {
  accessToken: string
  accounts: AccountProfile[]
  provisioning: Provisioning | null
  onUpdated: () => void
}) {
  const tests = accounts.filter((row) => isPermanentTestAccountId(row.id))
  const [selectedId, setSelectedId] = useState(tests[0]?.id ?? "")
  const [manualPassword, setManualPassword] = useState("")
  const [shownPassword, setShownPassword] = useState<string | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const selected = tests.find((row) => row.id === selectedId) ?? tests[0] ?? null
  const liveAvailable = Boolean(provisioning?.liveAvailable)

  async function run(type: string, extra?: Record<string, unknown>) {
    if (!selected) return
    if (!window.confirm(`Confirm ${type} for ${selected.displayName}?`)) return
    setError(null)
    setNotice(null)
    const response = await fetch("/api/accounts/test-action", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ type, accountId: selected.id, confirm: true, password: extra?.password }),
    })
    const body = await response.json() as { ok?: boolean; error?: string; temporaryPassword?: string }
    if (!body.ok) {
      setError(body.error || "The test account action was denied.")
      return
    }
    setShownPassword(body.temporaryPassword ?? null)
    setRevealed(false)
    setManualPassword("")
    onUpdated()
  }

  async function runAccountAction(type: "suspendAccount" | "reactivateAccount") {
    if (!selected) return
    const label = type === "suspendAccount" ? "suspend" : "reactivate"
    if (!window.confirm(`Confirm ${label} for ${selected.displayName}?`)) return
    setError(null)
    setNotice(null)
    const response = await fetch("/api/accounts/action", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ type, accountId: selected.id }),
    })
    const body = await response.json() as { ok?: boolean; error?: string }
    if (!body.ok) {
      setError(body.error || "The account action was denied.")
      return
    }
    setNotice(type === "suspendAccount" ? "Account suspended." : "Account reactivated.")
    onUpdated()
  }

  async function copyEmail() {
    if (!selected) return
    try {
      await navigator.clipboard.writeText(selected.email)
      setNotice("Login email copied.")
      setError(null)
    } catch {
      setError("The login email could not be copied.")
    }
  }

  return (
    <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
      <h2 className="text-xl font-semibold">Test Accounts</h2>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">
        {provisioning?.reason ?? "Actual Auth provisioning is unavailable. Local actions use a mocked provider."}
      </p>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">
        Designated test passwords can be changed only here by a signed-in Super Admin after a recent sign-in and confirmation. Recovery simulation does not change them.
      </p>
      <div className="mt-4 grid gap-3">
        {tests.map((account) => (
          <button
            key={account.id}
            type="button"
            className={`rounded-2xl border px-4 py-3 text-left hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-[var(--reva-blue)] ${selected?.id === account.id ? "border-[var(--reva-blue)] bg-[var(--surface-2)]" : "border-[var(--line)]"}`}
            onClick={() => setSelectedId(account.id)}
          >
            <span className="block font-medium">{account.displayName}</span>
            <span className="block text-sm text-[var(--ink-soft)]">{account.email}</span>
            <span className="mt-1 block text-sm">{ROLE_LABELS[account.platformRole]} · {STATUS_LABELS[account.status]} · {linkingLabel(account.authUserId)} · Password {account.passwordSetupStatus ?? "not_set"}</span>
            <span className="block text-sm text-[var(--ink-soft)]">Workspaces: {account.workspaceIds.join(", ")} · Last login: {account.lastLoginAt ?? "Not verified"}</span>
          </button>
        ))}
      </div>
      {selected ? (
        <div className="mt-4 grid gap-3">
          <p className="text-sm">Selected test account: {selected.displayName}. Use a real Auth login. Mock passwords cannot sign in.</p>
          {!liveAvailable ? <p className="text-sm text-[var(--ink)]">Set up login and password buttons stay disabled until the server-side Auth credential is configured. No real account will be created before that.</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="lg" disabled={!liveAvailable} onClick={() => void run("setupTestLogin")}>Set up login</Button>
            <Button type="button" size="lg" variant="outline" disabled={!liveAvailable || !selected.authUserId} onClick={() => void run("resetTemporaryPassword")}>Reset test password</Button>
            <Button type="button" size="lg" variant="outline" onClick={() => void copyEmail()}>Copy login email</Button>
            {selected.status === "suspended" ? (
              <Button type="button" size="lg" variant="secondary" onClick={() => void runAccountAction("reactivateAccount")}>Reactivate</Button>
            ) : (
              <Button type="button" size="lg" variant="destructive" onClick={() => void runAccountAction("suspendAccount")}>Suspend</Button>
            )}
          </div>
          <label className="grid gap-1 text-sm">
            Assign a test password
            <input className={fieldClass} type="password" value={manualPassword} onChange={(event) => setManualPassword(event.target.value)} />
          </label>
          <Button type="button" size="lg" variant="outline" disabled={!liveAvailable || !selected.authUserId || manualPassword.length < 12} onClick={() => void run("assignTemporaryPassword", { password: manualPassword })}>Assign test password</Button>
          {shownPassword ? (
            <div className="rounded-2xl border border-[var(--line)] p-3">
              <p className="text-sm">New test password. It is shown once and is not stored.</p>
              <p className="mt-2 font-mono text-sm">{revealed ? shownPassword : "••••••••••••••••"}</p>
              <Button type="button" className="mt-2" variant="outline" onClick={() => setRevealed((value) => !value)}>{revealed ? "Hide password" : "Show password"}</Button>
            </div>
          ) : null}
          {notice ? <p className="text-sm" role="status">{notice}</p> : null}
          {error ? <p className="text-sm text-red-400" role="alert">{error}</p> : null}
        </div>
      ) : null}
    </article>
  )
}
