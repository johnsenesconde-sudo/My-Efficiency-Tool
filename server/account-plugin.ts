import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"
import { publicAccess, resolveAccess } from "../src/accounts/authorize.ts"
import { publicAccount, publicTeamMember, recordOwnPasswordChange, recordRecoveryCompleted, recordRecoveryDenied, recordRecoveryRequested, searchAccounts, visibleTeamRequests } from "../src/accounts/engine.ts"
import { recoveryRedirectAllowed, recoverySessionDeniedMessage, rejectLocalRecoveryPasswordRequest } from "../src/accounts/recovery.ts"
import { isRecentAuthentication, temporaryExpiry } from "../src/accounts/passwords.ts"
import type { AccountAction } from "../src/accounts/types.ts"
import { assignProviderPassword, provisionTestLogin, provisioningStatus, revokeProviderAccess } from "./auth-provisioning.ts"
import { isPermanentTestAccountId, isProtectedSuperAdminAccount } from "../src/accounts/test-accounts.ts"
import { bootstrapSecretMatches, listSandboxWorkspaces, loadAccountDirectory, loadBootstrapSecret, mutateAccountDirectory, saveAccountDirectory } from "./account-store.ts"
import { reportPersonMappings } from "../src/accounts/person-mapping.ts"
import { loadOsState, OsStoreLoadError } from "./reva-os-store.ts"
import { requireAuthUser } from "./auth.ts"

const AUTH_DIRECTORY_BLOCKED = "Auth user lookup is blocked. A server-side privileged credential is not configured, so this screen cannot list other Auth users."

type EnvMap = Record<string, string>
const MAX_BODY_BYTES = 100_000

function json(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.end(JSON.stringify(body))
}

function readBody(req: IncomingMessage) {
  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on("data", (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error("body_too_large"))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")))
    req.on("error", reject)
  })
}

function withRecentAuth(access: ReturnType<typeof resolveAccess>, lastSignInAt: string | null) {
  return { ...access, recentAuth: isRecentAuthentication(lastSignInAt) }
}

function directoryPayload(directory: ReturnType<typeof loadAccountDirectory>, user: { id: string; email: string | null }, env: EnvMap) {
  return {
    ok: true,
    simulation: !directory.bootstrapComplete,
    bootstrapComplete: directory.bootstrapComplete,
    verifiedIdentity: { authUserId: user.id, email: user.email },
    workspaces: listSandboxWorkspaces(),
    authUserDirectory: { available: false, reason: AUTH_DIRECTORY_BLOCKED },
    provisioning: provisioningStatus(env),
    accounts: searchAccounts(directory, ""),
    assignments: directory.assignments,
    invitations: directory.invitations,
    teamRequests: directory.teamRequests ?? [],
    personMappings: directory.personMappings ?? [],
    mappingReports: reportPersonMappings(directory, loadOsState().people, loadOsState().clients),
    workspacePeople: loadOsState().people.map((person) => ({ id: person.id, clientId: person.clientId, name: person.name, role: person.role, teamRole: person.teamRole })),
    audit: directory.audit.slice(0, 100),
  }
}

const recoveryRequestLog = new Map<string, number[]>()

function recoveryClientKey(req: IncomingMessage) {
  return String(req.socket.remoteAddress ?? "local")
}

function recoveryRateLimited(req: IncomingMessage) {
  const key = recoveryClientKey(req)
  const now = Date.now()
  const recent = (recoveryRequestLog.get(key) ?? []).filter((stamp) => now - stamp < 15 * 60 * 1000)
  if (recent.length >= 5) {
    recoveryRequestLog.set(key, recent)
    return true
  }
  recent.push(now)
  recoveryRequestLog.set(key, recent)
  return false
}

async function handle(req: IncomingMessage, res: ServerResponse, env: EnvMap) {
  const url = req.url?.split("?")[0] ?? ""
  if (!url.startsWith("/api/accounts/")) return false

  if (url === "/api/accounts/recovery-request" && req.method === "POST") {
    let raw: { redirectTo?: string } = {}
    try {
      raw = JSON.parse((await readBody(req)) || "{}") as { redirectTo?: string }
    } catch {
      json(res, 400, { ok: false, error: "That recovery request could not be read." })
      return true
    }
    const directory = loadAccountDirectory()
    if (recoveryRateLimited(req)) {
      recordRecoveryDenied(directory, "Password recovery was denied because too many requests were submitted. No email address or token was stored.")
      saveAccountDirectory(directory)
      json(res, 429, { ok: false, error: "Please wait before requesting another recovery email." })
      return true
    }
    if (!recoveryRedirectAllowed(String(raw.redirectTo ?? ""))) {
      recordRecoveryDenied(directory, "Password recovery was denied because the redirect URL was not trusted. No email address or token was stored.")
      saveAccountDirectory(directory)
      json(res, 403, { ok: false, error: "That recovery redirect is not allowed." })
      return true
    }
    recordRecoveryRequested(directory)
    saveAccountDirectory(directory)
    json(res, 200, { ok: true, message: "If that email is registered, recovery instructions can be sent. Check the inbox for that address." })
    return true
  }

  if (url === "/api/accounts/local-recovery-password" && req.method === "POST") {
    await readBody(req).catch(() => "")
    const denied = rejectLocalRecoveryPasswordRequest()
    if (!recoveryRateLimited(req)) {
      const directory = loadAccountDirectory()
      recordRecoveryDenied(directory, "Unauthenticated local recovery password change was denied. No email address, password, or token was stored. No Auth user was changed.")
      saveAccountDirectory(directory)
    }
    json(res, denied.status, { ok: false, error: denied.error })
    return true
  }

  const user = await requireAuthUser(req, env)
  if (!user) {
    json(res, 401, { ok: false, error: "Sign in is required." })
    return true
  }

  const directory = loadAccountDirectory()
  const access = withRecentAuth(resolveAccess(user.id, directory), user.lastSignInAt)

  if (user.recoverySession && url !== "/api/accounts/recovery-completed") {
    json(res, 403, { ok: false, error: recoverySessionDeniedMessage() })
    return true
  }

  if (url === "/api/accounts/me" && req.method === "GET") {
    json(res, access.mode === "denied" ? 403 : 200, {
      ok: access.mode !== "denied",
      error: access.reason,
      access: publicAccess(access),
      authUserId: user.id,
    })
    return true
  }

  if (url === "/api/accounts/recovery-completed" && req.method === "POST") {
    const recorded = recordRecoveryCompleted(directory, access)
    if (recorded.error) {
      json(res, 403, { ok: false, error: recorded.error })
      return true
    }
    saveAccountDirectory(recorded.directory)
    json(res, 200, { ok: true })
    return true
  }

  if (access.mode === "denied") {
    json(res, 403, { ok: false, error: access.reason || "Access denied.", access: publicAccess(access) })
    return true
  }

  if (access.passwordChangeRequired && url !== "/api/accounts/password-changed" && url !== "/api/accounts/recovery-completed") {
    json(res, 403, { ok: false, error: "Change the temporary password before continuing.", access: publicAccess(access) })
    return true
  }

  if (url === "/api/accounts/password-changed" && req.method === "POST") {
    if (access.passwordChangeRequired) {
      const result = mutateAccountDirectory({ type: "completePasswordChange" }, access)
      if (result.error) {
        json(res, 403, { ok: false, error: result.error })
        return true
      }
      json(res, 200, { ok: true, access: publicAccess(resolveAccess(user.id, result.directory)) })
      return true
    }
    const directory = loadAccountDirectory()
    const recorded = recordOwnPasswordChange(directory, access)
    if (recorded.error) {
      json(res, 403, { ok: false, error: recorded.error })
      return true
    }
    saveAccountDirectory(recorded.directory)
    json(res, 200, { ok: true, access: publicAccess(resolveAccess(user.id, recorded.directory)) })
    return true
  }

  if (url === "/api/accounts/profile" && req.method === "GET") {
    json(res, 200, {
      ok: true,
      profile: access.account ? publicAccount(access.account) : null,
      access: publicAccess(access),
    })
    return true
  }

  if (url === "/api/accounts/profile" && req.method === "POST") {
    const raw = JSON.parse((await readBody(req)) || "{}") as Record<string, unknown>
    if ("platformRole" in raw || "workspaceIds" in raw || "status" in raw || "authUserId" in raw || "permissionOverrides" in raw) {
      json(res, 403, { ok: false, error: "Profile updates cannot change security-sensitive fields." })
      return true
    }
    const result = mutateAccountDirectory({
      type: "updateOwnProfile",
      displayName: String(raw.displayName ?? ""),
      timezone: String(raw.timezone ?? ""),
      workingHours: String(raw.workingHours ?? ""),
      notificationPreferences: String(raw.notificationPreferences ?? ""),
    }, access)
    if (result.error) {
      json(res, 403, { ok: false, error: result.error })
      return true
    }
    json(res, 200, { ok: true, profile: result.directory.accounts.find((row) => row.id === access.account?.id) ?? null })
    return true
  }

  if (url === "/api/accounts/team" && req.method === "GET") {
    const workspaceId = new URL(req.url ?? "", "http://127.0.0.1").searchParams.get("workspaceId") ?? ""
    if (access.allowedClientIds !== "all-sandbox" && !access.allowedClientIds.includes(workspaceId) && !access.demonstration) {
      json(res, 403, { ok: false, error: "Unauthorized workspace identifier." })
      return true
    }
    const members = directory.accounts
      .filter((row) => row.workspaceIds.includes(workspaceId))
      .map((row) => access.products.account_admin ? publicAccount(row) : publicTeamMember(row))
    json(res, 200, {
      ok: true,
      members,
      requests: visibleTeamRequests(directory, access).filter((row) => row.workspaceId === workspaceId),
      canEditSecurity: access.products.account_admin,
    })
    return true
  }

  if (url === "/api/accounts/requests" && req.method === "GET") {
    json(res, 200, { ok: true, requests: visibleTeamRequests(directory, access) })
    return true
  }

  if (url === "/api/accounts/requests" && req.method === "POST") {
    const raw = JSON.parse((await readBody(req)) || "{}") as AccountAction
    if (!raw || typeof raw !== "object" || !("type" in raw)) {
      json(res, 400, { ok: false, error: "A team request action is required." })
      return true
    }
    if (!["createTeamRequest", "reviewTeamRequest", "provisionTeamRequest"].includes(raw.type)) {
      json(res, 403, { ok: false, error: "That action is not a team request operation." })
      return true
    }
    const result = mutateAccountDirectory(raw, access)
    if (result.error) {
      json(res, 403, { ok: false, error: result.error })
      return true
    }
    json(res, 200, { ok: true, requests: visibleTeamRequests(result.directory, access) })
    return true
  }

  if (url === "/api/accounts/setup" && req.method === "GET") {
    if (!access.products.account_admin) {
      json(res, 403, { ok: false, error: "Only an authorized operator can open Super Admin setup." })
      return true
    }
    loadBootstrapSecret(env.ACCOUNT_BOOTSTRAP_TOKEN)
    json(res, 200, {
      ok: true,
      bootstrapComplete: directory.bootstrapComplete,
      demonstration: access.demonstration,
      verifiedIdentity: { authUserId: user.id, email: user.email },
      proposedAccount: {
        id: "owner-super-admin",
        displayName: "First Super Admin",
        platformRole: "super_admin",
        products: ["command_center", "email_assistant", "real_estate_os", "account_admin", "integrations"],
      },
      authUserDirectory: { available: false, reason: AUTH_DIRECTORY_BLOCKED },
      setupTokenLocation: env.ACCOUNT_BOOTSTRAP_TOKEN?.trim()
        ? "ACCOUNT_BOOTSTRAP_TOKEN in the local server environment"
        : ".data/account-bootstrap.token",
    })
    return true
  }

  if (url === "/api/accounts/directory" && req.method === "GET") {
    if (!access.products.account_admin) {
      json(res, 403, { ok: false, error: "Only a Super Admin can open the account directory." })
      return true
    }
    const query = new URL(req.url ?? "", "http://127.0.0.1").searchParams
    json(res, 200, {
      ...directoryPayload(directory, user, env),
      accounts: searchAccounts(directory, query.get("q") ?? "", query.get("status") ?? undefined, query.get("role") ?? undefined),
    })
    return true
  }

  if (url === "/api/accounts/test-action" && req.method === "POST") {
    if (!access.products.account_admin) {
      json(res, 403, { ok: false, error: "Only a Super Admin can manage test accounts." })
      return true
    }
    if (!access.recentAuth) {
      json(res, 403, { ok: false, error: "Sign in again before changing test-account credentials." })
      return true
    }
    const raw = JSON.parse((await readBody(req)) || "{}") as {
      type?: string
      accountId?: string
      confirm?: boolean
      password?: string
      expiresInHours?: number
    }
    const account = directory.accounts.find((row) => row.id === raw.accountId)
    if (!account) {
      json(res, 403, { ok: false, error: "Unknown account." })
      return true
    }
    if (isProtectedSuperAdminAccount(account)) {
      json(res, 403, { ok: false, error: "The Super Admin account cannot be used as a test account." })
      return true
    }
    if (!isPermanentTestAccountId(account.id)) {
      json(res, 403, { ok: false, error: "Live test-account actions are limited to the three designated test accounts." })
      return true
    }
    if (!raw.confirm) {
      json(res, 403, { ok: false, error: "Confirm the target test account before continuing." })
      return true
    }
    const permanent = true
    const expiresAt = temporaryExpiry(Number(raw.expiresInHours) > 0 ? Number(raw.expiresInHours) : 24)
    const provisioning = provisioningStatus(env)
    if (!provisioning.liveAvailable && raw.type !== "revokeTemporaryAccess") {
      json(res, 403, {
        ok: false,
        error: "Actual Auth provisioning is unavailable. No login was created, and no temporary password can be used on the Sign in screen.",
      })
      return true
    }
    if (raw.type === "setupTestLogin") {
      if (account.authUserId) {
        json(res, 403, { ok: false, error: "That test account is already linked." })
        return true
      }
      const provisioned = await provisionTestLogin(env, { email: account.email, password: raw.password })
      if (!provisioned.ok) {
        json(res, 403, { ok: false, error: provisioned.error })
        return true
      }
      const recorded = mutateAccountDirectory({
        type: "recordTestProvisioning",
        accountId: account.id,
        authUserId: provisioned.authUserId,
        expiresAt,
        confirm: true,
        permanent,
      }, access)
      if (recorded.error) {
        json(res, 403, { ok: false, error: recorded.error })
        return true
      }
      json(res, 200, {
        ...directoryPayload(recorded.directory, user, env),
        temporaryPassword: provisioned.temporaryPassword,
        passwordShownOnce: true,
      })
      return true
    }
    if (raw.type === "assignTemporaryPassword" || raw.type === "resetTemporaryPassword" || raw.type === "generateTemporaryPassword") {
      if (!account.authUserId) {
        json(res, 403, { ok: false, error: "Set up the test login before assigning a temporary password." })
        return true
      }
      const assigned = await assignProviderPassword(env, {
        authUserId: account.authUserId,
        password: raw.type === "assignTemporaryPassword" ? raw.password : undefined,
      })
      if (!assigned.ok) {
        json(res, 403, { ok: false, error: assigned.error })
        return true
      }
      const recorded = mutateAccountDirectory({
        type: "recordTemporaryAccess",
        accountId: account.id,
        expiresAt,
        confirm: true,
        permanent,
      }, access)
      if (recorded.error) {
        json(res, 403, { ok: false, error: recorded.error })
        return true
      }
      json(res, 200, {
        ...directoryPayload(recorded.directory, user, env),
        temporaryPassword: assigned.temporaryPassword,
        passwordShownOnce: true,
      })
      return true
    }
    if (raw.type === "revokeTemporaryAccess") {
      if (account.authUserId) await revokeProviderAccess(env, account.authUserId)
      const recorded = mutateAccountDirectory({ type: "revokeTemporaryAccess", accountId: account.id, confirm: true }, access)
      if (recorded.error) {
        json(res, 403, { ok: false, error: recorded.error })
        return true
      }
      json(res, 200, directoryPayload(recorded.directory, user, env))
      return true
    }
    json(res, 400, { ok: false, error: "Unknown test account action." })
    return true
  }

  if (url === "/api/accounts/action" && req.method === "POST") {
    if (!access.products.account_admin) {
      json(res, 403, { ok: false, error: "Only a Super Admin can manage accounts." })
      return true
    }
    const raw = JSON.parse((await readBody(req)) || "{}") as AccountAction & { setupToken?: string }
    if (!raw || typeof raw !== "object" || !("type" in raw)) {
      json(res, 400, { ok: false, error: "An account action is required." })
      return true
    }
    if (raw.type === "bindAuthUser") {
      json(res, 403, { ok: false, error: "A typed user id is not proof of identity. Link the current verified sign-in instead." })
      return true
    }
    let action: AccountAction = raw
    if (raw.type === "completeBootstrap") {
      if (!bootstrapSecretMatches(String(raw.setupToken ?? ""), env.ACCOUNT_BOOTSTRAP_TOKEN)) {
        json(res, 403, { ok: false, error: "The owner setup token is missing or incorrect." })
        return true
      }
      action = {
        type: "completeBootstrap",
        confirm: Boolean(raw.confirm),
        displayName: String(raw.displayName ?? "First Super Admin"),
        verifiedEmail: user.email,
      }
    }
    if (raw.type === "linkAuthenticatedAccount") {
      action = {
        type: "linkAuthenticatedAccount",
        accountId: String(raw.accountId ?? ""),
        confirm: Boolean(raw.confirm),
        source: "current_session",
      }
    }
    const result = mutateAccountDirectory(action, access)
    if (result.error) {
      json(res, 403, { ok: false, error: result.error })
      return true
    }
    json(res, 200, directoryPayload(result.directory, user, env))
    return true
  }

  json(res, 404, { ok: false, error: "Unknown account endpoint." })
  return true
}

export function accountPlugin(env: EnvMap): Plugin {
  const attach = (middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void }) => {
    middlewares.use((req, res, next) => {
      void handle(req, res, env).then((handled) => {
        if (!handled) next()
      }).catch((error) => json(res, 500, { ok: false, error: error instanceof OsStoreLoadError ? error.message : "The account backend failed." }))
    })
  }
  return {
    name: "account-backend",
    configureServer(server) { attach(server.middlewares) },
    configurePreviewServer(server) { attach(server.middlewares) },
  }
}
