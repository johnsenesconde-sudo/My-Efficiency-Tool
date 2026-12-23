import { useState } from "react"
import { passwordPolicyError } from "@/accounts/passwords"

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm font-normal text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

export function PasswordFields({
  password,
  confirmation,
  onPassword,
  onConfirmation,
  passwordLabel = "New password",
  confirmationLabel = "Confirm password",
}: {
  password: string
  confirmation: string
  onPassword: (value: string) => void
  onConfirmation: (value: string) => void
  passwordLabel?: string
  confirmationLabel?: string
}) {
  const [visible, setVisible] = useState(false)
  const policy = password ? passwordPolicyError(password) : "Use at least 12 characters, with uppercase, lowercase, a number, and a symbol."
  const mismatch = confirmation && password !== confirmation ? "The password confirmation does not match." : null
  return (
    <div className="grid gap-3">
      <label className="grid gap-1.5 text-sm font-medium">
        {passwordLabel}
        <input
          type={visible ? "text" : "password"}
          autoComplete="new-password"
          required
          value={password}
          onChange={(event) => onPassword(event.target.value)}
          className={fieldClass}
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        {confirmationLabel}
        <input
          type={visible ? "text" : "password"}
          autoComplete="new-password"
          required
          value={confirmation}
          onChange={(event) => onConfirmation(event.target.value)}
          className={fieldClass}
        />
      </label>
      <button type="button" className="w-fit text-sm text-[var(--reva-blue)]" onClick={() => setVisible((value) => !value)}>
        {visible ? "Hide password" : "Show password"}
      </button>
      <ul className="grid gap-1 text-xs text-[var(--ink-soft)]">
        <li className={password.length >= 12 ? "text-[var(--status-ok)]" : ""}>At least 12 characters</li>
        <li className={/[A-Z]/.test(password) ? "text-[var(--status-ok)]" : ""}>Uppercase letter</li>
        <li className={/[a-z]/.test(password) ? "text-[var(--status-ok)]" : ""}>Lowercase letter</li>
        <li className={/[0-9]/.test(password) ? "text-[var(--status-ok)]" : ""}>Number</li>
        <li className={/[^A-Za-z0-9]/.test(password) ? "text-[var(--status-ok)]" : ""}>Symbol</li>
      </ul>
      {policy && password ? <p className="text-sm text-[var(--status-bad)]" role="alert">{policy}</p> : null}
      {mismatch ? <p className="text-sm text-[var(--status-bad)]" role="alert">{mismatch}</p> : null}
    </div>
  )
}
