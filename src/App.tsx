import { useEffect, useState, type FormEvent } from "react"
import type { Session } from "@supabase/supabase-js"
import { consumeAuthHashError } from "@/lib/auth-hash"
import { getSupabase, supabaseConfigError } from "@/lib/supabase"
import { Workspace } from "@/shell/workspace"

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm font-normal text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

export default function App() {
  const configError = supabaseConfigError()
  const supabase = getSupabase()
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [linkNote, setLinkNote] = useState<string | null>(() => consumeAuthHashError())

  useEffect(() => {
    const apply = () => {
      const note = consumeAuthHashError()
      if (note) setLinkNote(note)
    }
    apply()
    window.addEventListener("hashchange", apply)
    return () => window.removeEventListener("hashchange", apply)
  }, [])

  useEffect(() => {
    if (!supabase) return
    let active = true
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!active) return
      setSession(next)
      setReady(true)
    })
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) setError(sessionError.message)
      setSession(data.session)
      setReady(true)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [supabase])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setSubmitting(true)
    setError(null)
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (signInError) setError(signInError.message)
    setSubmitting(false)
  }

  async function onLogout() {
    if (!supabase) return
    setError(null)
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) setError(signOutError.message)
    setPassword("")
  }

  if (session?.user) {
    return (
      <Workspace
        email={session.user.email ?? "Signed-in account"}
        accessToken={session.access_token}
        onLogout={() => void onLogout()}
      />
    )
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-[var(--desk)] px-4 py-12 text-[var(--ink)]">
      <div className="w-full max-w-md rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-8">
        <p className="text-xs font-semibold tracking-[0.18em] text-[var(--reva-blue)]">REVA</p>
        <p className="mt-1 text-xs font-medium tracking-[0.16em] text-[var(--ink-soft)]">EFFICIENCY</p>
        {configError ? (
          <>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight">Sign-in is not configured</h1>
            <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">{configError}</p>
          </>
        ) : !ready ? (
          <>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight">Checking sign-in</h1>
            <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">
              Looking for an existing session.
            </p>
          </>
        ) : (
          <>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight">Sign in</h1>
            <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">
              Use the email and password an administrator created in Supabase. There is no public
              sign-up, and this app does not send email.
            </p>
            {linkNote ? (
              <p className="mt-4 text-sm leading-relaxed" role="status">
                {linkNote}
              </p>
            ) : null}
            <form className="mt-8 grid gap-4" onSubmit={(event) => void onSubmit(event)}>
              <label className="grid gap-1.5 text-sm font-medium">
                Email
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Password
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className={fieldClass}
                />
              </label>
              {error ? (
                <p className="text-sm text-red-400" role="alert">
                  {error}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={submitting}
                className="motion-spring mt-2 h-11 rounded-full bg-[var(--reva-blue)] text-sm font-medium text-white disabled:opacity-60"
              >
                {submitting ? "Signing in…" : "Sign in"}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  )
}
