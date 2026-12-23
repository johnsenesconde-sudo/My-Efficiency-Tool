import type { IncomingMessage } from "node:http"
import { authenticationMethodsFromAmr, isRecoveryAuthentication } from "../src/accounts/recovery.ts"

type EnvMap = Record<string, string>

export function accessTokenRecoverySession(token: string) {
  const payload = token.split(".")[1]
  if (!payload) return false
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { amr?: unknown }
    return isRecoveryAuthentication(authenticationMethodsFromAmr(parsed.amr))
  } catch {
    return false
  }
}

export async function requireAuthUser(req: IncomingMessage, env: EnvMap) {
  const header = req.headers.authorization
  if (!header?.startsWith("Bearer ")) return null
  const token = header.slice("Bearer ".length).trim()
  const url = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key || !token) return null
  const response = await fetch(`${url.replace(/\/$/, "")}/auth/v1/user`, {
    headers: { Authorization: header, apikey: key },
  })
  if (!response.ok) return null
  const user = (await response.json()) as { id?: string; email?: string; last_sign_in_at?: string }
  if (!user.id) return null
  return {
    id: user.id,
    email: user.email ?? null,
    lastSignInAt: user.last_sign_in_at ?? null,
    recoverySession: accessTokenRecoverySession(token),
  }
}
