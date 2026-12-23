import { useEffect, useState, type FormEvent } from "react"
import type { Session } from "@supabase/supabase-js"
import { loadAccess, type PublicAccess } from "@/accounts/access-client"
import { PasswordFields } from "@/accounts/password-fields"
import { passwordConfirmationError } from "@/accounts/recovery"
import {
  AuthCard,
  CheckInboxScreen,
  ExpiredLinkScreen,
  ForgotPasswordScreen,
  ResetPasswordScreen,
  ResetSuccessScreen,
} from "@/accounts/recovery-screens"
import {
  captureRecoveryArrival,
  clearRecoveryArrival,
  completeLocalRecoveryTest,
  LOCAL_RECOVERY_FLAG,
  localRecoveryTestAllowed,
  looksLikeRecoveryEmail,
  readLocalRecoveryArrival,
  recoveryCooldownRemaining,
  recoveryProviderMessage,
  startLocalRecoveryTest,
  trustedRecoveryRedirect,
} from "@/accounts/recovery"
import { consumeAuthHashError } from "@/lib/auth-hash"
import { getSupabase, supabaseConfigError } from "@/lib/supabase"
import { Workspace } from "@/shell/workspace"

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm font-normal text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"
const RECOVERY_FLAG = "efficiency-recovery-pending"

function recoveryPending() {
  try {
    return sessionStorage.getItem(RECOVERY_FLAG) === "1"
  } catch {
    return false
  }
}

function setRecoveryPending(value: boolean) {
  try {
    if (value) sessionStorage.setItem(RECOVERY_FLAG, "1")
    else sessionStorage.removeItem(RECOVERY_FLAG)
  } catch {
    /* storage unavailable */
  }
}

function localRecoveryActive() {
  try {
    return sessionStorage.getItem(LOCAL_RECOVERY_FLAG) === "1"
  } catch {
    return false
  }
}

function setLocalRecoveryActive(value: boolean) {
  try {
    if (value) sessionStorage.setItem(LOCAL_RECOVERY_FLAG, "1")
    else sessionStorage.removeItem(LOCAL_RECOVERY_FLAG)
  } catch {
    /* storage unavailable */
  }
}

export default function App() {
  const configError = supabaseConfigError()
  const supabase = getSupabase()
  const arrival = typeof window === "undefined" ? { kind: "none" as const } : captureRecoveryArrival(window.location.href)
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [recovery, setRecovery] = useState(false)
  const [recoverySent, setRecoverySent] = useState(false)
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [needsPasswordUpdate, setNeedsPasswordUpdate] = useState(() => arrival.kind === "recovery" || recoveryPending() || (typeof window !== "undefined" && localRecoveryActive() && readLocalRecoveryArrival(window.location.href)))
  const [recoveryDone, setRecoveryDone] = useState(false)
  const [linkProblem, setLinkProblem] = useState<"invalid" | "expired" | null>(arrival.kind === "invalid" || arrival.kind === "expired" ? arrival.kind : null)
  const [lastRecoveryAt, setLastRecoveryAt] = useState<number | null>(null)
  const [cooldownMs, setCooldownMs] = useState(0)
  const [linkNote, setLinkNote] = useState<string | null>(() => consumeAuthHashError())
  const [access, setAccess] = useState<PublicAccess | null>(null)
  const [accessError, setAccessError] = useState<string | null>(null)
  const [accessReady, setAccessReady] = useState(false)
  const [localRecovery, setLocalRecovery] = useState(() => typeof window !== "undefined" && localRecoveryActive() && readLocalRecoveryArrival(window.location.href))
  const [localRecoveryLink, setLocalRecoveryLink] = useState<string | null>(null)
  const localTestAvailable = typeof window !== "undefined" && localRecoveryTestAllowed(window.location.origin)

  useEffect(() => {
    const apply = () => {
      const next = captureRecoveryArrival(window.location.href)
      const note = consumeAuthHashError()
      if (note) setLinkNote(note)
      if (next.kind === "recovery") {
        setNeedsPasswordUpdate(true)
        setRecoveryPending(true)
      }
      if (next.kind === "invalid" || next.kind === "expired") setLinkProblem(next.kind)
    }
    apply()
    window.addEventListener("hashchange", apply)
    return () => window.removeEventListener("hashchange", apply)
  }, [])

  useEffect(() => {
    if (!lastRecoveryAt) return
    const tick = () => setCooldownMs(recoveryCooldownRemaining(lastRecoveryAt))
    tick()
    const timer = window.setInterval(tick, 500)
    return () => window.clearInterval(timer)
  }, [lastRecoveryAt])

  useEffect(() => {
    if (!supabase) return
    let active = true
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, next) => {
      if (!active) return
      setSession(next)
      setReady(true)
      if (event === "PASSWORD_RECOVERY") {
        setNeedsPasswordUpdate(true)
        setRecoveryPending(true)
      }
      if (!next) {
        setAccess(null)
        setAccessReady(false)
      }
    })
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) setError("The existing session could not be restored. Sign in again.")
      setSession(data.session)
      setReady(true)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [supabase])

  useEffect(() => {
    if (!ready || recoveryDone || session?.user || localRecovery) return
    if (needsPasswordUpdate || recoveryPending()) setLinkProblem((current) => current ?? "invalid")
  }, [ready, session?.user, needsPasswordUpdate, recoveryDone, localRecovery])

  useEffect(() => {
    if (!session?.access_token || needsPasswordUpdate || recoveryDone) return
    let active = true
    setAccessReady(false)
    void loadAccess(session.access_token).then((result) => {
      if (!active) return
      setAccess(result.access)
      setAccessError(result.ok ? null : result.error || "Access could not be resolved.")
      setAccessReady(true)
    }).catch(() => {
      if (!active) return
      setAccessError("Access could not be resolved.")
      setAccessReady(true)
    })
    return () => {
      active = false
    }
  }, [session?.access_token, needsPasswordUpdate, recoveryDone])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setSubmitting(true)
    setError(null)
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (signInError) setError("Sign-in failed. Check the email and password, or ask an administrator for help.")
    setSubmitting(false)
  }

  async function onRecover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setSubmitting(true)
    setError(null)
    if (!looksLikeRecoveryEmail(email)) {
      setError("Enter a valid email address.")
      setSubmitting(false)
      return
    }
    const redirectTo = trustedRecoveryRedirect(window.location.origin)
    if (!redirectTo) {
      setError("Password recovery is only available from the local Efficiency address.")
      setSubmitting(false)
      return
    }
    if (recoveryCooldownRemaining(lastRecoveryAt) > 0) {
      setError("Please wait before requesting another recovery email.")
      setSubmitting(false)
      return
    }
    const recorded = await fetch("/api/accounts/recovery-request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ redirectTo }),
    }).catch(() => null)
    if (recorded && (recorded.status === 429 || recorded.status === 403)) {
      const body = await recorded.json().catch(() => ({ error: "" })) as { error?: string }
      setError(body.error || "Please wait before requesting another recovery email.")
      setLastRecoveryAt(Date.now())
      setSubmitting(false)
      return
    }
    const { error: recoverError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo })
    setLastRecoveryAt(Date.now())
    if (recoverError) setError(recoveryProviderMessage(recoverError.message))
    else setRecoverySent(true)
    setSubmitting(false)
  }

  function onLocalRecoveryTest() {
    setError(null)
    const started = startLocalRecoveryTest(email, window.location.origin)
    if (!started.ok) {
      setError(started.error)
      return
    }
    setLocalRecoveryLink(started.link)
    setRecoverySent(true)
  }

  function openLocalRecoveryLink() {
    if (!localRecoveryLink) return
    setLocalRecoveryActive(true)
    setLocalRecovery(true)
    setNeedsPasswordUpdate(true)
    setRecoverySent(false)
    setError(null)
    window.history.replaceState(null, "", localRecoveryLink)
  }

  async function onUpdatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (localRecovery) {
      const policy = completeLocalRecoveryTest(newPassword, confirmPassword)
      if (policy) {
        setError(policy)
        return
      }
      setLocalRecoveryActive(false)
      setLocalRecovery(false)
      setNeedsPasswordUpdate(false)
      setNewPassword("")
      setConfirmPassword("")
      setError(null)
      setRecoveryDone(true)
      window.history.replaceState(null, "", `${window.location.origin}/`)
      return
    }
    if (!supabase) return
    const policy = passwordConfirmationError(newPassword, confirmPassword)
    if (policy) {
      setError(policy)
      return
    }
    setSubmitting(true)
    setError(null)
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
    if (updateError) {
      setError(recoveryProviderMessage(updateError.message) === "Password recovery could not be started. Try again later."
        ? "The password could not be updated."
        : recoveryProviderMessage(updateError.message))
      setSubmitting(false)
      return
    }
    if (session?.access_token) {
      await fetch("/api/accounts/recovery-completed", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
      }).catch(() => undefined)
    }
    setRecoveryPending(false)
    setNeedsPasswordUpdate(false)
    setNewPassword("")
    setConfirmPassword("")
    setRecoveryDone(true)
    await supabase.auth.signOut()
    setSession(null)
    setSubmitting(false)
  }

  async function onLogout() {
    if (!supabase) return
    setError(null)
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) setError("Sign-out failed.")
    setPassword("")
    setAccess(null)
    setRecoveryPending(false)
  }

  if (linkProblem) {
    return <ExpiredLinkScreen expired={linkProblem === "expired"} onRetry={() => { clearRecoveryArrival(); setLinkProblem(null); setNeedsPasswordUpdate(false); setRecoveryPending(false); setRecovery(true); setRecoverySent(false) }} />
  }

  if (recoveryDone) {
    return <ResetSuccessScreen localTest={Boolean(localRecoveryLink)} onBack={() => { setRecoveryDone(false); setRecovery(false); setRecoverySent(false); setLocalRecoveryLink(null); setLocalRecovery(false); setLocalRecoveryActive(false); setError(null) }} />
  }

  if (typeof window !== "undefined" && readLocalRecoveryArrival(window.location.href) && !localRecoveryActive()) {
    return <ExpiredLinkScreen expired={false} onRetry={() => { setLocalRecovery(false); setNeedsPasswordUpdate(false); setRecovery(true); setRecoverySent(false); window.history.replaceState(null, "", `${window.location.origin}/`) }} />
  }

  if (localRecovery && needsPasswordUpdate) {
    if (!localRecoveryActive()) {
      return <ExpiredLinkScreen expired={false} onRetry={() => { setLocalRecovery(false); setNeedsPasswordUpdate(false); setRecovery(true); setRecoverySent(false) }} />
    }
    return (
      <ResetPasswordScreen
        password={newPassword}
        confirmation={confirmPassword}
        error={error}
        submitting={submitting}
        localTest
        onPassword={setNewPassword}
        onConfirmation={setConfirmPassword}
        onSubmit={(event) => void onUpdatePassword(event)}
      />
    )
  }

  if (session?.user && needsPasswordUpdate) {
    return (
      <ResetPasswordScreen
        password={newPassword}
        confirmation={confirmPassword}
        error={error}
        submitting={submitting}
        onPassword={setNewPassword}
        onConfirmation={setConfirmPassword}
        onSubmit={(event) => void onUpdatePassword(event)}
      />
    )
  }

  if (session?.user) {
    if (!accessReady) {
      return (
        <AuthCard title="Checking access">
          <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">Resolving the signed-in account and workspace assignments.</p>
        </AuthCard>
      )
    }
    if (access?.passwordChangeRequired) {
      return (
        <AuthCard title="Change your temporary password">
          <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">This account must choose a new password before Efficiency OS can open. The temporary password is not stored by this app.</p>
          <form className="mt-8 grid gap-4" onSubmit={(event) => {
            event.preventDefault()
            if (!supabase || !session?.access_token) return
            const policy = passwordConfirmationError(newPassword, confirmPassword)
            if (policy) {
              setError(policy)
              return
            }
            setSubmitting(true)
            setError(null)
            void supabase.auth.updateUser({ password: newPassword }).then(async ({ error: updateError }) => {
              if (updateError) {
                setError("The password could not be updated.")
                setSubmitting(false)
                return
              }
              const response = await fetch("/api/accounts/password-changed", {
                method: "POST",
                headers: { Authorization: `Bearer ${session.access_token}` },
              })
              const body = await response.json() as { ok?: boolean; error?: string }
              if (!body.ok) setError(body.error || "The password change could not be verified.")
              else {
                setNeedsPasswordUpdate(false)
                setNewPassword("")
                setConfirmPassword("")
                const refreshed = await loadAccess(session.access_token)
                setAccess(refreshed.access)
              }
              setSubmitting(false)
            })
          }}>
            <PasswordFields password={newPassword} confirmation={confirmPassword} onPassword={setNewPassword} onConfirmation={setConfirmPassword} />
            {error ? <p className="text-sm text-[var(--status-bad)]" role="alert">{error}</p> : null}
            <button type="submit" disabled={submitting} className="motion-spring mt-2 h-11 rounded-full bg-[var(--reva-blue)] text-sm font-medium text-white disabled:opacity-60">
              {submitting ? "Saving…" : "Save new password"}
            </button>
          </form>
        </AuthCard>
      )
    }
    if (!access || access.mode === "denied") {
      return (
        <AuthCard title="Access denied">
          <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">{accessError || access?.reason || "This account cannot open Efficiency OS."}</p>
          <button type="button" className="motion-spring mt-6 h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white" onClick={() => void onLogout()}>
            Sign out
          </button>
        </AuthCard>
      )
    }
    if (access.mode === "account" && access.products.real_estate_os && Array.isArray(access.allowedClientIds) && access.allowedClientIds.length === 0 && !access.products.command_center) {
      return (
        <AuthCard title="No workspace assigned">
          <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">This account is active, but no client workspace is assigned yet.</p>
          <button type="button" className="motion-spring mt-6 h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white" onClick={() => void onLogout()}>
            Sign out
          </button>
        </AuthCard>
      )
    }
    return (
      <Workspace
        email={session.user.email ?? "Signed-in account"}
        accessToken={session.access_token}
        access={access}
        onLogout={() => void onLogout()}
      />
    )
  }

  if (recoverySent) {
    return (
      <CheckInboxScreen
        localLink={localRecoveryLink}
        onOpenLocal={localRecoveryLink ? openLocalRecoveryLink : undefined}
        onBack={() => { setRecovery(false); setRecoverySent(false); setError(null); setLocalRecoveryLink(null) }}
      />
    )
  }
  if (recovery) {
    return (
      <ForgotPasswordScreen
        email={email}
        error={error}
        submitting={submitting}
        cooldownMs={cooldownMs}
        linkNote={linkNote}
        onEmail={setEmail}
        onSubmit={(event) => void onRecover(event)}
        onLocalTest={localTestAvailable ? onLocalRecoveryTest : undefined}
        onBack={() => { setRecovery(false); setRecoverySent(false); setError(null) }}
      />
    )
  }

  return (
    <AuthCard title={configError ? "Sign-in is not configured" : !ready ? "Checking sign-in" : "Sign in"}>
      {configError ? (
        <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">{configError}</p>
      ) : !ready ? (
        <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">Looking for an existing session.</p>
      ) : (
        <>
          <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">
            Use the email and password an administrator created in Supabase. There is no public sign-up, and this app does not send email.
          </p>
          {linkNote ? <p className="mt-4 text-sm leading-relaxed" role="status">{linkNote}</p> : null}
          <form className="mt-8 grid gap-4" onSubmit={(event) => void onSubmit(event)}>
            <label className="grid gap-1.5 text-sm font-medium">
              Email
              <input type="email" name="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} className={fieldClass} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Password
              <input type="password" name="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className={fieldClass} />
            </label>
            {error ? <p className="text-sm text-[var(--status-bad)]" role="alert">{error}</p> : null}
            <button type="submit" disabled={submitting} className="motion-spring mt-2 h-11 rounded-full bg-[var(--reva-blue)] text-sm font-medium text-white disabled:opacity-60">
              {submitting ? "Signing in…" : "Sign in"}
            </button>
          </form>
          <button type="button" className="mt-4 text-sm text-[var(--reva-blue)]" onClick={() => { setRecovery(true); setError(null) }}>
            Forgot password
          </button>
        </>
      )}
    </AuthCard>
  )
}
