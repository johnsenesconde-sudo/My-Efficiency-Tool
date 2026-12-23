import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import type { PublicAccess } from "@/accounts/access-client"
import { PasswordFields } from "@/accounts/password-fields"
import { passwordConfirmationError } from "@/accounts/recovery"
import { ROLE_LABELS } from "@/accounts/roles"
import { getSupabase } from "@/lib/supabase"

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--reva-blue)]"

export function MyProfile({ accessToken, access }: { accessToken: string; access: PublicAccess }) {
  const [displayName, setDisplayName] = useState(access.account?.displayName ?? "")
  const [timezone, setTimezone] = useState(access.account?.timezone ?? "America/New_York")
  const [workingHours, setWorkingHours] = useState(access.account?.workingHours ?? "")
  const [notificationPreferences, setNotificationPreferences] = useState(access.account?.notificationPreferences ?? "")
  const [currentPassword, setCurrentPassword] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [showCurrent, setShowCurrent] = useState(false)

  useEffect(() => {
    setDisplayName(access.account?.displayName ?? "")
    setTimezone(access.account?.timezone ?? "America/New_York")
    setWorkingHours(access.account?.workingHours ?? "")
    setNotificationPreferences(access.account?.notificationPreferences ?? "")
  }, [access.account?.displayName, access.account?.timezone, access.account?.workingHours, access.account?.notificationPreferences])

  async function saveProfile() {
    setSaving(true)
    setError(null)
    const response = await fetch("/api/accounts/profile", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ displayName, timezone, workingHours, notificationPreferences }),
    })
    const body = await response.json() as { ok?: boolean; error?: string }
    setSaving(false)
    if (!body.ok) setError(body.error || "The profile could not be saved.")
    else setNotice("Profile saved. Security settings were not changed.")
  }

  async function changePassword() {
    const supabase = getSupabase()
    if (!supabase) return
    const policy = passwordConfirmationError(password, confirmPassword)
    if (policy) {
      setError(policy)
      return
    }
    if (!access.account?.email || !currentPassword) {
      setError("Enter the current password before choosing a new one.")
      return
    }
    setSaving(true)
    setError(null)
    const { error: reauthError } = await supabase.auth.signInWithPassword({
      email: access.account.email,
      password: currentPassword,
    })
    if (reauthError) {
      setSaving(false)
      setError("The current password could not be verified.")
      return
    }
    const { error: updateError } = await supabase.auth.updateUser({ password })
    if (updateError) {
      setSaving(false)
      setError("The password could not be updated.")
      return
    }
    const response = await fetch("/api/accounts/password-changed", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const body = await response.json() as { ok?: boolean; error?: string }
    setSaving(false)
    setCurrentPassword("")
    setPassword("")
    setConfirmPassword("")
    if (!body.ok) setError(body.error || "The password change could not be verified.")
    else setNotice("Password updated through the authentication provider.")
  }

  return (
    <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
      <h2 className="text-lg font-semibold">My Profile</h2>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">You can edit personal details. Role, workspaces, and security settings stay read-only.</p>
      <div className="mt-4 grid gap-3">
        <label className="grid gap-1 text-sm">Display name<input className={fieldClass} value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label>
        <label className="grid gap-1 text-sm">Timezone<input className={fieldClass} value={timezone} onChange={(event) => setTimezone(event.target.value)} /></label>
        <label className="grid gap-1 text-sm">Working hours<input className={fieldClass} value={workingHours} onChange={(event) => setWorkingHours(event.target.value)} placeholder="Example: 9:00-17:00" /></label>
        <label className="grid gap-1 text-sm">Notification preferences<input className={fieldClass} value={notificationPreferences} onChange={(event) => setNotificationPreferences(event.target.value)} placeholder="Example: in-app only" /></label>
        <p className="text-sm">Platform role: {access.platformRole ? ROLE_LABELS[access.platformRole] : "Demonstration operator"}</p>
        <p className="text-sm">Authorized workspaces: {Array.isArray(access.allowedClientIds) ? access.allowedClientIds.join(", ") || "None" : "All sandbox workspaces"}</p>
        <p className="text-sm text-[var(--ink-soft)]">Assigned team connections are managed by REVA administrators.</p>
        <Button type="button" size="lg" disabled={saving || !displayName.trim()} onClick={() => void saveProfile()}>Save profile</Button>
      </div>
      <div className="mt-5 grid gap-3">
        <h3 className="text-sm font-medium">Change password</h3>
        <p className="text-sm text-[var(--ink-soft)]">This signed-in change is separate from Forgot password. It updates only this account.</p>
        <label className="grid gap-1 text-sm">Current password<input className={fieldClass} type={showCurrent ? "text" : "password"} autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
        <button type="button" className="w-fit text-sm text-[var(--reva-blue)]" onClick={() => setShowCurrent((value) => !value)}>{showCurrent ? "Hide current password" : "Show current password"}</button>
        <PasswordFields password={password} confirmation={confirmPassword} onPassword={setPassword} onConfirmation={setConfirmPassword} />
        <Button type="button" variant="outline" size="lg" disabled={saving || Boolean(passwordConfirmationError(password, confirmPassword)) || !currentPassword} onClick={() => void changePassword()}>Update password</Button>
      </div>
      {error ? <p className="mt-3 text-sm text-red-400" role="alert">{error}</p> : null}
      {notice ? <p className="mt-3 text-sm" role="status">{notice}</p> : null}
    </article>
  )
}
