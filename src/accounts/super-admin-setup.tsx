import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"

type VerifiedIdentity = { authUserId: string; email: string | null }

type SetupPayload = {
  ok: boolean
  error?: string
  bootstrapComplete?: boolean
  verifiedIdentity?: VerifiedIdentity
  proposedAccount?: { displayName: string; platformRole: string; products: string[] }
  setupTokenLocation?: string
  authUserDirectory?: { available: boolean; reason: string }
}

export function SuperAdminSetup({
  accessToken,
  bootstrapComplete,
  identity,
  onCompleted,
}: {
  accessToken: string
  bootstrapComplete: boolean
  identity: VerifiedIdentity | null
  onCompleted: () => void
}) {
  const [setup, setSetup] = useState<SetupPayload | null>(null)
  const [token, setToken] = useState("")
  const [displayName, setDisplayName] = useState("First Super Admin")
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (bootstrapComplete) return
    void fetch("/api/accounts/setup", { headers: { Authorization: `Bearer ${accessToken}` } })
      .then((response) => response.json() as Promise<SetupPayload>)
      .then(setSetup)
      .catch(() => setError("Super Admin setup could not be loaded."))
  }, [accessToken, bootstrapComplete])

  if (bootstrapComplete) return null

  async function activate() {
    setSaving(true)
    setError(null)
    const response = await fetch("/api/accounts/action", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "completeBootstrap",
        confirm,
        displayName,
        setupToken: token,
      }),
    })
    const body = await response.json() as { ok?: boolean; error?: string }
    setSaving(false)
    if (!body.ok) {
      setError(body.error || "Super Admin setup was denied.")
      return
    }
    onCompleted()
  }

  return (
    <article className="rounded-3xl border border-[var(--reva-blue)] bg-[var(--surface)] p-5">
      <p className="text-xs font-semibold tracking-[0.16em] text-[var(--reva-blue)]">SETUP REQUIRED</p>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight">First Super Admin setup</h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--ink-soft)]">
        Signing in is not enough to become Super Admin. This one-time setup uses the verified session and a local owner token. Do not activate it until the owner approves the exact steps.
      </p>
      <ol className="mt-4 grid gap-3 text-sm">
        <li className="rounded-2xl border border-[var(--line)] p-3">
          <p className="font-medium">1. Current authenticated identity</p>
          <p className="mt-1 text-[var(--ink-soft)]">{identity?.email ?? setup?.verifiedIdentity?.email ?? "Signed-in user"}</p>
          <p className="text-[var(--ink-soft)]">Authenticated user id: {identity?.authUserId ?? setup?.verifiedIdentity?.authUserId ?? "Unavailable"}</p>
        </li>
        <li className="rounded-2xl border border-[var(--line)] p-3">
          <p className="font-medium">2. Verification of the intended administrator</p>
          <p className="mt-1 text-[var(--ink-soft)]">The server uses the verified Auth user id from the current session. An email address alone is not accepted.</p>
        </li>
        <li className="rounded-2xl border border-[var(--line)] p-3">
          <p className="font-medium">3. Proposed Super Admin account</p>
          <label className="mt-2 grid gap-1">
            Display name
            <input className="h-11 rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
          </label>
        </li>
        <li className="rounded-2xl border border-[var(--line)] p-3">
          <p className="font-medium">4. Intended administrative permissions</p>
          <p className="mt-1 text-[var(--ink-soft)]">Command Center, Email Assistant, Real Estate OS, Account Administration, and Integrations.</p>
        </li>
        <li className="rounded-2xl border border-[var(--line)] p-3">
          <p className="font-medium">5. Confirmation and recovery</p>
          <p className="mt-1 text-[var(--ink-soft)]">
            Enter the owner setup token from {setup?.setupTokenLocation ?? ".data/account-bootstrap.token"}. After activation, unmapped users are denied. Rollback is to restore the account-directory backup and set bootstrapComplete back to false.
          </p>
          <label className="mt-2 grid gap-1">
            Owner setup token
            <input className="h-11 rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3" type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} />
          </label>
          {!token.trim() ? <p className="mt-1 text-sm text-[var(--ink-soft)]">The owner setup token is required.</p> : null}
          <label className="mt-3 flex items-start gap-2">
            <input type="checkbox" checked={confirm} onChange={(event) => setConfirm(event.target.checked)} />
            I confirm this verified identity should become the first Super Admin.
          </label>
        </li>
      </ol>
      {setup?.authUserDirectory?.reason ? <p className="mt-3 text-sm text-[var(--ink-soft)]">{setup.authUserDirectory.reason}</p> : null}
      {error ? <p className="mt-3 text-sm text-red-400" role="alert">{error}</p> : null}
      <Button type="button" size="lg" className="mt-4" disabled={saving || !confirm || !token.trim()} onClick={() => void activate()}>
        {saving ? "Saving…" : "Activate first Super Admin"}
      </Button>
    </article>
  )
}
