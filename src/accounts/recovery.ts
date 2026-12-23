import { passwordPolicyError } from "./passwords.ts"

export const RECOVERY_GENERIC_MESSAGE =
  "If that email is registered, recovery instructions can be sent. Check the inbox for that address."
export const RECOVERY_COOLDOWN_MS = 60_000
export const TRUSTED_RECOVERY_ORIGINS = [
  "http://127.0.0.1:1234",
  "http://localhost:1234",
] as const

export type RecoveryArrival =
  | { kind: "none" }
  | { kind: "recovery" }
  | { kind: "invalid" }
  | { kind: "expired" }

export type MockRecoveryMail = {
  email: string
  redirectTo: string
  at: string
}

const mockInbox: MockRecoveryMail[] = []

export function looksLikeRecoveryEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

export function passwordConfirmationError(password: string, confirmation: string) {
  const policy = passwordPolicyError(password)
  if (policy) return policy
  if (password !== confirmation) return "The password confirmation does not match."
  return null
}

export function trustedRecoveryRedirect(origin: string) {
  const normalized = origin.replace(/\/$/, "")
  if (!TRUSTED_RECOVERY_ORIGINS.includes(normalized as (typeof TRUSTED_RECOVERY_ORIGINS)[number])) return null
  return `${normalized}/`
}

export function recoveryRedirectAllowed(redirectTo: string) {
  try {
    const url = new URL(redirectTo)
    return trustedRecoveryRedirect(url.origin) === `${url.origin}/` && (url.pathname === "/" || url.pathname === "")
  } catch {
    return false
  }
}

let cachedArrival: RecoveryArrival = { kind: "none" }

export function readRecoveryArrival(href: string): RecoveryArrival {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return { kind: "none" }
  }
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""))
  const error = `${hash.get("error_code") ?? ""} ${hash.get("error") ?? ""} ${url.searchParams.get("error_code") ?? ""} ${url.searchParams.get("error") ?? ""}`.toLowerCase()
  if (error.includes("otp_expired") || error.includes("expired")) return { kind: "expired" }
  if (hash.has("error") || hash.has("error_code") || url.searchParams.has("error") || url.searchParams.has("error_code")) {
    return { kind: "invalid" }
  }
  if (hash.get("type") === "recovery" || url.searchParams.get("type") === "recovery" || url.searchParams.has("code")) {
    return { kind: "recovery" }
  }
  return { kind: "none" }
}

export function captureRecoveryArrival(href: string): RecoveryArrival {
  const next = readRecoveryArrival(href)
  if (next.kind !== "none") cachedArrival = next
  return cachedArrival.kind !== "none" ? cachedArrival : next
}

export function clearRecoveryArrival() {
  cachedArrival = { kind: "none" }
}

export function recoveryProviderMessage(message: string | null | undefined) {
  const value = (message ?? "").toLowerCase()
  if (!value) return "Password recovery could not be started. Try again later."
  if (value.includes("rate") || value.includes("too many") || value.includes("429")) {
    return "Please wait before requesting another recovery email."
  }
  if (value.includes("expired") || value.includes("otp_expired")) {
    return "That recovery link has expired. Request a new one."
  }
  if (value.includes("invalid") || value.includes("already") || value.includes("used")) {
    return "That recovery link is invalid or has already been used."
  }
  return "Password recovery could not be started. Try again later."
}

export function recoveryCooldownRemaining(lastRequestedAt: number | null, now = Date.now()) {
  if (!lastRequestedAt) return 0
  return Math.max(0, RECOVERY_COOLDOWN_MS - (now - lastRequestedAt))
}

export const LOCAL_RECOVERY_QUERY = "localRecovery"
export const LOCAL_RECOVERY_FLAG = "efficiency-local-recovery-test"

export function localRecoveryTestAllowed(origin: string) {
  return trustedRecoveryRedirect(origin) !== null
}

export function localRecoveryLink(origin: string) {
  const redirectTo = trustedRecoveryRedirect(origin)
  if (!redirectTo) return null
  return `${redirectTo}?${LOCAL_RECOVERY_QUERY}=1`
}

export function readLocalRecoveryArrival(href: string) {
  try {
    return new URL(href).searchParams.get(LOCAL_RECOVERY_QUERY) === "1"
  } catch {
    return false
  }
}

export function sendMockRecoveryEmail(email: string, redirectTo: string) {
  if (!looksLikeRecoveryEmail(email)) return { ok: false as const, error: "Enter a valid email address." }
  if (!recoveryRedirectAllowed(redirectTo)) return { ok: false as const, error: "That recovery redirect is not allowed." }
  mockInbox.push({ email: email.trim().toLowerCase(), redirectTo, at: new Date().toISOString() })
  return { ok: true as const, message: RECOVERY_GENERIC_MESSAGE }
}

export function startLocalRecoveryTest(email: string, origin: string) {
  if (!localRecoveryTestAllowed(origin)) return { ok: false as const, error: "Local recovery testing is only available on the local Efficiency address." }
  const redirectTo = trustedRecoveryRedirect(origin)
  const link = localRecoveryLink(origin)
  if (!redirectTo || !link) return { ok: false as const, error: "Local recovery testing is only available on the local Efficiency address." }
  const sent = sendMockRecoveryEmail(email, redirectTo)
  if (!sent.ok) return sent
  return { ok: true as const, message: sent.message, link }
}

export function completeLocalRecoveryTest(password: string, confirmation: string) {
  return passwordConfirmationError(password, confirmation)
}

export const LOCAL_RECOVERY_PASSWORD_DENIED =
  "Password changes require a verified recovery session or a signed-in Super Admin in Test Accounts. A typed email is not authorization."

export function rejectLocalRecoveryPasswordRequest() {
  return {
    ok: false as const,
    status: 401,
    error: LOCAL_RECOVERY_PASSWORD_DENIED,
  }
}

export function readMockRecoveryInbox() {
  return [...mockInbox]
}

export function clearMockRecoveryInbox() {
  mockInbox.length = 0
}

export function authenticationMethodsFromAmr(amr: unknown) {
  if (!Array.isArray(amr)) return []
  return amr.flatMap((entry) => {
    if (typeof entry === "string" && entry.trim()) return [entry.trim().toLowerCase()]
    if (entry && typeof entry === "object" && "method" in entry && typeof entry.method === "string" && entry.method.trim()) {
      return [entry.method.trim().toLowerCase()]
    }
    return []
  })
}

export function isRecoveryAuthentication(methods: string[]) {
  const normalized = methods.map((method) => method.toLowerCase())
  if (normalized.includes("password")) return false
  return normalized.some((method) => method === "recovery" || method === "otp" || method === "magiclink")
}

export function recoverySessionDeniedMessage() {
  return "Finish password recovery before opening private Efficiency data."
}

export function recoveryDoesNotChangeAccount<T extends { id: string; authUserId: string | null; platformRole: string; workspaceIds: string[]; status: string }>(before: T, after: T) {
  return before.id === after.id
    && before.authUserId === after.authUserId
    && before.platformRole === after.platformRole
    && before.status === after.status
    && before.workspaceIds.join(",") === after.workspaceIds.join(",")
}
