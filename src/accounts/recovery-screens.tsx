import type { FormEvent, ReactNode } from "react"
import { PasswordFields } from "@/accounts/password-fields"
import { RECOVERY_GENERIC_MESSAGE } from "@/accounts/recovery"

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm font-normal text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-[var(--desk)] px-4 py-12 text-[var(--ink)]">
      <div className="w-full max-w-md rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-8">
        <p className="text-xs font-semibold tracking-[0.18em] text-[var(--reva-blue)]">REVA</p>
        <p className="mt-1 text-xs font-medium tracking-[0.16em] text-[var(--ink-soft)]">EFFICIENCY</p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">{title}</h1>
        {children}
      </div>
    </main>
  )
}

export function ForgotPasswordScreen({
  email,
  error,
  submitting,
  cooldownMs,
  linkNote,
  onEmail,
  onSubmit,
  onLocalTest,
  onBack,
}: {
  email: string
  error: string | null
  submitting: boolean
  cooldownMs: number
  linkNote: string | null
  onEmail: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onLocalTest?: () => void
  onBack: () => void
}) {
  return (
    <AuthCard title="Forgot password">
      <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">
        Enter the email for this account. The authentication provider sends recovery mail. This app and the Email Assistant do not send that message.
      </p>
      {linkNote ? <p className="mt-4 text-sm leading-relaxed" role="status">{linkNote}</p> : null}
      <form className="mt-8 grid gap-4" onSubmit={onSubmit}>
        <label className="grid gap-1.5 text-sm font-medium">
          Email
          <input type="email" autoComplete="username" required value={email} onChange={(event) => onEmail(event.target.value)} className={fieldClass} />
        </label>
        {error ? <p className="text-sm text-[var(--status-bad)]" role="alert">{error}</p> : null}
        <button type="submit" disabled={submitting || cooldownMs > 0} className="motion-spring mt-2 h-11 rounded-full bg-[var(--reva-blue)] text-sm font-medium text-white disabled:opacity-60">
          {submitting ? "Sending…" : cooldownMs > 0 ? `Wait ${Math.ceil(cooldownMs / 1000)}s` : "Send recovery link"}
        </button>
      </form>
      {onLocalTest ? (
        <div className="mt-6 rounded-2xl border border-[var(--line)] p-4">
          <p className="text-sm font-medium">Recovery simulation</p>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-soft)]">
            This simulation walks the recovery screens. It does not send email and does not change any password.
          </p>
          <button type="button" className="motion-spring mt-4 h-11 w-full rounded-full border border-[var(--line)] text-sm font-medium" onClick={onLocalTest} disabled={submitting}>
            Start recovery simulation
          </button>
        </div>
      ) : null}
      <button type="button" className="mt-4 text-sm text-[var(--reva-blue)]" onClick={onBack}>Back to sign in</button>
    </AuthCard>
  )
}

export function CheckInboxScreen({
  onBack,
  localLink,
  onOpenLocal,
}: {
  onBack: () => void
  localLink?: string | null
  onOpenLocal?: () => void
}) {
  return (
    <AuthCard title="Check your inbox">
      <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]" role="status">{RECOVERY_GENERIC_MESSAGE}</p>
      {localLink && onOpenLocal ? (
        <div className="mt-6 rounded-2xl border border-[var(--line)] p-4">
          <p className="text-sm font-medium">Simulation inbox</p>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-soft)]">
            Simulation only. No email was sent. Open the simulation link to continue.
          </p>
          <button type="button" className="motion-spring mt-4 h-11 w-full rounded-full bg-[var(--reva-blue)] text-sm font-medium text-white" onClick={onOpenLocal}>
            Open simulation link
          </button>
        </div>
      ) : null}
      <button type="button" className="motion-spring mt-6 h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white" onClick={onBack}>
        Back to sign in
      </button>
    </AuthCard>
  )
}

export function ResetPasswordScreen({
  password,
  confirmation,
  error,
  submitting,
  onPassword,
  onConfirmation,
  onSubmit,
  localTest = false,
}: {
  password: string
  confirmation: string
  error: string | null
  submitting: boolean
  onPassword: (value: string) => void
  onConfirmation: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  localTest?: boolean
}) {
  return (
    <AuthCard title="Reset password">
      <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">
        {localTest
          ? "This is a recovery simulation. Enter a policy-compliant password to finish the screens. No real password will be changed."
          : "Choose a new password for this recovery session. The private workspace stays closed until recovery is finished and you sign in again."}
      </p>
      <form className="mt-8 grid gap-4" onSubmit={onSubmit}>
        <PasswordFields password={password} confirmation={confirmation} onPassword={onPassword} onConfirmation={onConfirmation} />
        {error ? <p className="text-sm text-[var(--status-bad)]" role="alert">{error}</p> : null}
        <button type="submit" disabled={submitting} className="motion-spring mt-2 h-11 rounded-full bg-[var(--reva-blue)] text-sm font-medium text-white disabled:opacity-60">
          {submitting ? "Saving…" : localTest ? "Finish simulation" : "Update password"}
        </button>
      </form>
    </AuthCard>
  )
}

export function ExpiredLinkScreen({ expired, onRetry }: { expired: boolean; onRetry: () => void }) {
  return (
    <AuthCard title={expired ? "Recovery link expired" : "Recovery link invalid"}>
      <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">
        {expired
          ? "That recovery link has expired. Request a new one from the sign-in page."
          : "That recovery link is invalid or has already been used. Request a new one from the sign-in page."}
      </p>
      <button type="button" className="motion-spring mt-6 h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white" onClick={onRetry}>
        Request a new link
      </button>
    </AuthCard>
  )
}

export function ResetSuccessScreen({ onBack, localTest = false }: { onBack: () => void; localTest?: boolean }) {
  return (
    <AuthCard title={localTest ? "Recovery simulation complete" : "Password reset successful"}>
      <p className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">
        {localTest
          ? "The recovery simulation finished. No email was sent and no password was changed."
          : "Your password was updated. Sign in again with the new password. This app signs you out after recovery. It does not claim that every other signed-in session was ended."}
      </p>
      <button type="button" className="motion-spring mt-6 h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white" onClick={onBack}>
        Return to sign in
      </button>
    </AuthCard>
  )
}
