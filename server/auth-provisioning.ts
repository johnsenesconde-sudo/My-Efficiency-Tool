import { generateTemporaryPassword, passwordPolicyError } from "../src/accounts/passwords.ts"

type EnvMap = Record<string, string>

export type ProvisioningStatus = {
  mode: "mock" | "live"
  liveAvailable: boolean
  reason: string
  target: "none" | "sandbox" | "live-project"
}

export type ProvisionResult =
  | { ok: true; authUserId: string; temporaryPassword: string }
  | { ok: false; error: string }

const mockUsers = new Map<string, { email: string; disabled: boolean }>()

export function provisioningTargetUrl(env: EnvMap) {
  const status = provisioningStatus(env)
  if (status.target === "sandbox") return env.SUPABASE_TEST_URL?.trim() ?? ""
  if (status.target === "live-project") return env.VITE_SUPABASE_URL?.trim() ?? ""
  return ""
}

export function provisioningStatus(env: EnvMap): ProvisioningStatus {
  const testUrl = env.SUPABASE_TEST_URL?.trim() ?? ""
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? ""
  const approved = env.ACCOUNT_PROVISIONING_APPROVED?.trim() === "true"
  const liveProjectApproved = env.ACCOUNT_LIVE_PROJECT_TEST_ACCOUNTS_APPROVED?.trim() === "true"
  const liveProject = env.VITE_SUPABASE_URL?.trim() ?? ""
  if (!serviceKey) {
    return {
      mode: "mock",
      liveAvailable: false,
      target: "none",
      reason: "Actual Auth provisioning is unavailable. A server-side privileged credential is not configured. Local actions use a mocked provider and do not create a real login.",
    }
  }
  if (!approved) {
    return {
      mode: "mock",
      liveAvailable: false,
      target: "none",
      reason: "Actual Auth provisioning is blocked until the owner approves the target project and accounts.",
    }
  }
  if (testUrl && liveProject && testUrl !== liveProject) {
    return {
      mode: "live",
      liveAvailable: true,
      target: "sandbox",
      reason: "Live Auth provisioning is configured for the approved sandbox project.",
    }
  }
  if (liveProjectApproved && liveProject) {
    return {
      mode: "live",
      liveAvailable: true,
      target: "live-project",
      reason: "Live Auth provisioning is approved for the three designated test accounts only. The Super Admin identity will not be changed.",
    }
  }
  return {
    mode: "mock",
    liveAvailable: false,
    target: "none",
    reason: "Actual Auth provisioning is unavailable. A separate Supabase sandbox project is required unless the owner approves the live project for the three designated test accounts.",
  }
}

export function resetMockAuthUsers() {
  mockUsers.clear()
}

export async function provisionTestLogin(
  env: EnvMap,
  input: { email: string; password?: string; fail?: boolean },
): Promise<ProvisionResult> {
  if (input.fail) return { ok: false, error: "The authentication provider rejected provisioning." }
  const password = input.password?.trim() || generateTemporaryPassword()
  const policy = passwordPolicyError(password)
  if (policy) return { ok: false, error: policy }
  const status = provisioningStatus(env)
  if (status.mode === "live") {
    return provisionLiveUser(env, input.email, password)
  }
  const email = input.email.trim().toLowerCase()
  if ([...mockUsers.values()].some((row) => row.email === email && !row.disabled)) {
    return { ok: false, error: "That test login already exists in the mocked provider." }
  }
  const authUserId = `mock-auth-${email.replace(/[^a-z0-9]+/g, "-")}`
  mockUsers.set(authUserId, { email, disabled: false })
  return { ok: true, authUserId, temporaryPassword: password }
}

export async function assignProviderPassword(
  env: EnvMap,
  input: { authUserId: string; password?: string; fail?: boolean },
): Promise<ProvisionResult> {
  if (input.fail) return { ok: false, error: "The authentication provider rejected the password update." }
  const password = input.password?.trim() || generateTemporaryPassword()
  const policy = passwordPolicyError(password)
  if (policy) return { ok: false, error: policy }
  const status = provisioningStatus(env)
  if (status.mode === "live") {
    return updateLivePassword(env, input.authUserId, password)
  }
  const existing = mockUsers.get(input.authUserId)
  if (!existing || existing.disabled) return { ok: false, error: "The mocked Auth user is missing or revoked." }
  return { ok: true, authUserId: input.authUserId, temporaryPassword: password }
}

export async function revokeProviderAccess(env: EnvMap, authUserId: string) {
  const status = provisioningStatus(env)
  if (status.mode === "live") {
    return revokeLiveUser(env, authUserId)
  }
  const existing = mockUsers.get(authUserId)
  if (existing) existing.disabled = true
  return { ok: true as const }
}

function adminHeaders(env: EnvMap) {
  return {
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    apikey: env.SUPABASE_SERVICE_ROLE_KEY!,
    "Content-Type": "application/json",
  }
}

async function provisionLiveUser(env: EnvMap, email: string, password: string): Promise<ProvisionResult> {
  const target = provisioningTargetUrl(env)
  if (!target) return { ok: false, error: "The approved Auth project URL is missing." }
  const response = await fetch(`${target.replace(/\/$/, "")}/auth/v1/admin/users`, {
    method: "POST",
    headers: adminHeaders(env),
    body: JSON.stringify({ email, password, email_confirm: true }),
  })
  if (!response.ok) return { ok: false, error: "The authentication provider rejected provisioning." }
  const body = await response.json() as { id?: string }
  if (!body.id) return { ok: false, error: "The authentication provider did not return a verified user id." }
  return { ok: true, authUserId: body.id, temporaryPassword: password }
}

async function updateLivePassword(env: EnvMap, authUserId: string, password: string): Promise<ProvisionResult> {
  const target = provisioningTargetUrl(env)
  if (!target) return { ok: false, error: "The approved Auth project URL is missing." }
  const response = await fetch(`${target.replace(/\/$/, "")}/auth/v1/admin/users/${authUserId}`, {
    method: "PUT",
    headers: adminHeaders(env),
    body: JSON.stringify({ password }),
  })
  if (!response.ok) return { ok: false, error: "The authentication provider rejected the password update." }
  return { ok: true, authUserId, temporaryPassword: password }
}

async function revokeLiveUser(env: EnvMap, authUserId: string) {
  const target = provisioningTargetUrl(env)
  if (!target) return { ok: false as const, error: "The approved Auth project URL is missing." }
  const response = await fetch(`${target.replace(/\/$/, "")}/auth/v1/admin/users/${authUserId}`, {
    method: "PUT",
    headers: adminHeaders(env),
    body: JSON.stringify({ ban_duration: "876000h" }),
  })
  if (!response.ok) return { ok: false as const, error: "The authentication provider rejected revocation." }
  return { ok: true as const }
}
