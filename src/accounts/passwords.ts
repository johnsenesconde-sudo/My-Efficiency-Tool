const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ"
const LOWER = "abcdefghijkmnopqrstuvwxyz"
const DIGITS = "23456789"
const SYMBOLS = "!@#$%^&*()-_=+"
const ALL = `${UPPER}${LOWER}${DIGITS}${SYMBOLS}`

export const PASSWORD_MIN_LENGTH = 12
export const TEMPORARY_PASSWORD_HOURS = 24
export const RECENT_AUTH_MINUTES = 15

export function passwordPolicyError(password: string) {
  if (password.length < PASSWORD_MIN_LENGTH) return "Use at least 12 characters."
  if (!/[A-Z]/.test(password)) return "Include an uppercase letter."
  if (!/[a-z]/.test(password)) return "Include a lowercase letter."
  if (!/[0-9]/.test(password)) return "Include a number."
  if (!/[^A-Za-z0-9]/.test(password)) return "Include a symbol."
  return null
}

function randomIndex(max: number) {
  const bytes = new Uint32Array(1)
  crypto.getRandomValues(bytes)
  return bytes[0]! % max
}

function pick(alphabet: string) {
  return alphabet[randomIndex(alphabet.length)]!
}

export function generateTemporaryPassword() {
  const chars = [pick(UPPER), pick(LOWER), pick(DIGITS), pick(SYMBOLS)]
  while (chars.length < 16) chars.push(pick(ALL))
  for (let index = chars.length - 1; index > 0; index -= 1) {
    const swap = randomIndex(index + 1)
    const current = chars[index]!
    chars[index] = chars[swap]!
    chars[swap] = current
  }
  return chars.join("")
}

export function temporaryExpiry(hours = TEMPORARY_PASSWORD_HOURS, from = Date.now()) {
  return new Date(from + hours * 60 * 60 * 1000).toISOString()
}

export function isRecentAuthentication(lastSignInAt: string | null | undefined, now = Date.now()) {
  if (!lastSignInAt) return false
  const stamped = Date.parse(lastSignInAt)
  if (Number.isNaN(stamped)) return false
  return now - stamped <= RECENT_AUTH_MINUTES * 60 * 1000
}
