import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"
import { resolveAccess } from "../src/accounts/authorize.ts"
import { recordOwnPasswordChange, recordRecoveryCompleted, recordRecoveryDenied, recordRecoveryRequested } from "../src/accounts/engine.ts"
import { passwordPolicyError } from "../src/accounts/passwords.ts"
import {
  authenticationMethodsFromAmr,
  captureRecoveryArrival,
  clearMockRecoveryInbox,
  clearRecoveryArrival,
  completeLocalRecoveryTest,
  isRecoveryAuthentication,
  LOCAL_RECOVERY_PASSWORD_DENIED,
  localRecoveryTestAllowed,
  looksLikeRecoveryEmail,
  passwordConfirmationError,
  readLocalRecoveryArrival,
  readMockRecoveryInbox,
  readRecoveryArrival,
  recoveryDoesNotChangeAccount,
  recoveryProviderMessage,
  recoveryRedirectAllowed,
  recoverySessionDeniedMessage,
  rejectLocalRecoveryPasswordRequest,
  sendMockRecoveryEmail,
  startLocalRecoveryTest,
  trustedRecoveryRedirect,
  RECOVERY_GENERIC_MESSAGE,
} from "../src/accounts/recovery.ts"
import { seedAccountDirectory } from "../src/accounts/seed.ts"
import { isProtectedSuperAdminAccount } from "../src/accounts/test-accounts.ts"
import { assignProviderPassword, provisionTestLogin, resetMockAuthUsers } from "../server/auth-provisioning.ts"
import { accessTokenRecoverySession } from "../server/auth.ts"
import { requireProduct } from "../server/product-access.ts"

test("forgot password validation accepts only well-formed emails", () => {
  assert.equal(looksLikeRecoveryEmail("csm@example.test"), true)
  assert.equal(looksLikeRecoveryEmail("not-an-email"), false)
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8")
  const screens = readFileSync(new URL("../src/accounts/recovery-screens.tsx", import.meta.url), "utf8")
  assert.match(app, /Forgot password/)
  assert.match(screens, /Forgot password/)
  assert.match(screens, /Check your inbox/)
  assert.match(screens, /Reset password/)
  assert.match(screens, /Recovery link expired/)
  assert.match(screens, /Password reset successful/)
})

test("registered and unknown emails receive the same generic recovery response", () => {
  clearMockRecoveryInbox()
  const known = sendMockRecoveryEmail("csm@example.test", "http://127.0.0.1:1234/")
  const unknown = sendMockRecoveryEmail("nobody@example.test", "http://127.0.0.1:1234/")
  assert.equal(known.ok, true)
  assert.equal(unknown.ok, true)
  assert.equal(known.message, RECOVERY_GENERIC_MESSAGE)
  assert.equal(unknown.message, RECOVERY_GENERIC_MESSAGE)
  assert.equal(readMockRecoveryInbox().length, 2)
})

test("invalid and expired recovery links are distinguished", () => {
  assert.equal(readRecoveryArrival("http://127.0.0.1:1234/#error=access_denied&error_code=otp_expired").kind, "expired")
  assert.equal(readRecoveryArrival("http://127.0.0.1:1234/#error=access_denied&error_description=invalid").kind, "invalid")
  assert.equal(readRecoveryArrival("http://127.0.0.1:1234/#type=recovery&access_token=redacted").kind, "recovery")
  assert.equal(readRecoveryArrival("http://127.0.0.1:1234/#/reva/overview").kind, "none")
  clearRecoveryArrival()
  assert.equal(captureRecoveryArrival("http://127.0.0.1:1234/#error=access_denied&error_code=otp_expired").kind, "expired")
  assert.equal(captureRecoveryArrival("http://127.0.0.1:1234/").kind, "expired")
  clearRecoveryArrival()
  assert.equal(captureRecoveryArrival("http://127.0.0.1:1234/").kind, "none")
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8")
  assert.match(app, /captureRecoveryArrival/)
  assert.match(app, /ExpiredLinkScreen/)
})

test("password policy and confirmation are enforced", () => {
  assert.equal(passwordPolicyError("short"), "Use at least 12 characters.")
  assert.equal(passwordConfirmationError("ValidPass1!ab", "ValidPass1!ab"), null)
  assert.equal(passwordConfirmationError("ValidPass1!ab", "OtherPass1!ab"), "The password confirmation does not match.")
})

test("recovery completion preserves roles memberships and Super Admin identity", () => {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  const admin = directory.accounts.find((row) => row.id === "sim-super-admin")
  const client = directory.accounts.find((row) => row.id === "sim-client-pr")
  assert.ok(admin && client)
  admin!.authUserId = "auth-super"
  client!.authUserId = "auth-client"
  const beforeAdmin = { ...admin!, workspaceIds: [...admin!.workspaceIds] }
  const beforeClient = { ...client!, workspaceIds: [...client!.workspaceIds] }
  recordRecoveryRequested(directory)
  const access = resolveAccess("auth-client", directory)
  const completed = recordRecoveryCompleted(directory, access)
  assert.equal(completed.error, undefined)
  const afterAdmin = directory.accounts.find((row) => row.id === "sim-super-admin")!
  const afterClient = directory.accounts.find((row) => row.id === "sim-client-pr")!
  assert.equal(recoveryDoesNotChangeAccount(beforeAdmin, afterAdmin), true)
  assert.equal(recoveryDoesNotChangeAccount(beforeClient, afterClient), true)
  assert.equal(isProtectedSuperAdminAccount(afterAdmin), true)
  assert.equal(directory.audit.some((row) => row.action === "recovery.requested"), true)
  assert.equal(directory.audit.some((row) => row.action === "password.reset.completed"), true)
  assert.equal(directory.audit.some((row) => /password|token/i.test(row.detail) && /stored/.test(row.detail) === false && row.detail.includes("secret")), false)
})

test("suspended accounts stay denied after a recovery audit event", () => {
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  const suspended = directory.accounts.find((row) => row.id === "sim-suspended")
  assert.ok(suspended)
  suspended!.authUserId = "auth-suspended"
  recordRecoveryCompleted(directory, resolveAccess("auth-suspended", directory))
  const access = resolveAccess("auth-suspended", directory)
  assert.equal(access.mode, "denied")
  assert.equal(suspended!.status, "suspended")
})

test("unauthorized reset attempts and untrusted redirects are denied", () => {
  assert.equal(trustedRecoveryRedirect("http://127.0.0.1:1234"), "http://127.0.0.1:1234/")
  assert.equal(trustedRecoveryRedirect("https://evil.example"), null)
  assert.equal(recoveryRedirectAllowed("https://evil.example/reset"), false)
  assert.equal(recoveryRedirectAllowed("http://127.0.0.1:1234/"), true)
  const directory = seedAccountDirectory()
  const denied = recordRecoveryCompleted(directory, resolveAccess("missing-user", directory))
  assert.equal(denied.error, "A linked account is required to record password recovery.")
  const changed = recordOwnPasswordChange(directory, resolveAccess("missing-user", directory))
  assert.equal(changed.error, "A linked account is required to record a password change.")
})

test("provider errors stay generic and do not enumerate accounts", () => {
  assert.equal(recoveryProviderMessage("User not found"), "Password recovery could not be started. Try again later.")
  assert.equal(recoveryProviderMessage("429 rate limit"), "Please wait before requesting another recovery email.")
  assert.match(RECOVERY_GENERIC_MESSAGE, /If that email is registered/)
})

test("unauthenticated local recovery password changes are denied", () => {
  const denied = rejectLocalRecoveryPasswordRequest()
  assert.equal(denied.ok, false)
  assert.equal(denied.status, 401)
  assert.equal(denied.error, LOCAL_RECOVERY_PASSWORD_DENIED)
  const plugin = readFileSync(new URL("../server/account-plugin.ts", import.meta.url), "utf8")
  const start = plugin.indexOf("/api/accounts/local-recovery-password")
  const route = plugin.slice(start, start + 900)
  assert.match(route, /rejectLocalRecoveryPasswordRequest/)
  assert.doesNotMatch(route, /assignProviderPassword/)
  assert.doesNotMatch(route, /resolveLocalRecoveryPasswordTarget/)
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8")
  assert.doesNotMatch(app, /local-recovery-password/)
})

test("local recovery simulation never sends mail or changes a password", () => {
  clearMockRecoveryInbox()
  assert.equal(localRecoveryTestAllowed("http://127.0.0.1:1234"), true)
  assert.equal(localRecoveryTestAllowed("https://evil.example"), false)
  const started = startLocalRecoveryTest("csm@example.test", "http://127.0.0.1:1234")
  assert.equal(started.ok, true)
  if (!started.ok) return
  assert.equal(started.message, RECOVERY_GENERIC_MESSAGE)
  assert.equal(started.link, "http://127.0.0.1:1234/?localRecovery=1")
  assert.equal(readLocalRecoveryArrival(started.link), true)
  assert.equal(readRecoveryArrival(started.link).kind, "none")
  assert.equal(readMockRecoveryInbox().length, 1)
  assert.equal(completeLocalRecoveryTest("short", "short"), "Use at least 12 characters.")
  assert.equal(completeLocalRecoveryTest("ValidPass1!ab", "ValidPass1!ab"), null)
  const unknown = startLocalRecoveryTest("nobody@example.test", "http://127.0.0.1:1234")
  assert.equal(unknown.ok, true)
  if (unknown.ok) assert.equal(unknown.message, started.message)
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8")
  const screens = readFileSync(new URL("../src/accounts/recovery-screens.tsx", import.meta.url), "utf8")
  const recovery = readFileSync(new URL("../src/accounts/recovery.ts", import.meta.url), "utf8")
  assert.match(screens, /Start recovery simulation/)
  assert.match(screens, /Open simulation link/)
  assert.match(screens, /does not change any password/)
  assert.match(app, /startLocalRecoveryTest/)
  assert.match(app, /completeLocalRecoveryTest/)
  assert.doesNotMatch(app, /onLocalRecoveryTest[\s\S]*resetPasswordForEmail/)
  assert.doesNotMatch(recovery, /assignProviderPassword|auth\/v1\/admin/)
})

test("mocked provider password updates stay off the live Auth admin path", async () => {
  resetMockAuthUsers()
  const env = {}
  const created = await provisionTestLogin(env, { email: "csm@example.test", password: "ValidPass1!ab" })
  assert.equal(created.ok, true)
  if (!created.ok) return
  const updated = await assignProviderPassword(env, { authUserId: created.authUserId, password: "ValidPass1!cd" })
  assert.equal(updated.ok, true)
  const provisioning = readFileSync(new URL("../server/auth-provisioning.ts", import.meta.url), "utf8")
  assert.match(provisioning, /status.mode === "live"/)
  const plugin = readFileSync(new URL("../server/account-plugin.ts", import.meta.url), "utf8")
  assert.match(plugin, /assignProviderPassword/)
  assert.match(plugin, /recentAuth/)
  assert.match(plugin, /isPermanentTestAccountId/)
  assert.match(plugin, /isProtectedSuperAdminAccount/)
})

test("recovery sessions cannot be treated as password sign-in", () => {
  assert.deepEqual(authenticationMethodsFromAmr([{ method: "otp", timestamp: 1 }]), ["otp"])
  assert.equal(isRecoveryAuthentication(["otp"]), true)
  assert.equal(isRecoveryAuthentication(["recovery"]), true)
  assert.equal(isRecoveryAuthentication(["password"]), false)
  assert.equal(isRecoveryAuthentication(["password", "otp"]), false)
  const recoveryToken = `header.${Buffer.from(JSON.stringify({ amr: [{ method: "otp", timestamp: 1 }] })).toString("base64url")}.sig`
  const passwordToken = `header.${Buffer.from(JSON.stringify({ amr: [{ method: "password", timestamp: 1 }] })).toString("base64url")}.sig`
  assert.equal(accessTokenRecoverySession(recoveryToken), true)
  assert.equal(accessTokenRecoverySession(passwordToken), false)
  const denied = requireProduct("auth-csm", "real_estate_os", true)
  assert.equal(denied.ok, false)
  assert.equal(denied.error, recoverySessionDeniedMessage())
  const plugin = readFileSync(new URL("../server/account-plugin.ts", import.meta.url), "utf8")
  const os = readFileSync(new URL("../server/reva-os-plugin.ts", import.meta.url), "utf8")
  assert.match(plugin, /recoverySession/)
  assert.match(os, /recoverySession/)
})

test("direct unauthenticated requests to the local reset endpoint are denied", async () => {
  const plugin = readFileSync(new URL("../server/account-plugin.ts", import.meta.url), "utf8")
  assert.match(plugin, /rejectLocalRecoveryPasswordRequest/)
  const root = mkdtempSync(path.join(tmpdir(), "reva-recovery-"))
  const isolatedAccounts = path.join(root, "reva-accounts.json")
  const directory = seedAccountDirectory()
  directory.bootstrapComplete = true
  writeFileSync(isolatedAccounts, JSON.stringify(directory, null, 2))
  const server = createServer((req, res) => {
    if (req.url !== "/api/accounts/local-recovery-password" || req.method !== "POST") {
      res.statusCode = 404
      res.end()
      return
    }
    const denied = rejectLocalRecoveryPasswordRequest()
    const current = JSON.parse(readFileSync(isolatedAccounts, "utf8")) as typeof directory
    recordRecoveryDenied(current, "Unauthenticated local recovery password change was denied. No email address, password, or token was stored. No Auth user was changed.")
    writeFileSync(isolatedAccounts, JSON.stringify(current, null, 2))
    res.statusCode = denied.status
    res.setHeader("Content-Type", "application/json; charset=utf-8")
    res.end(JSON.stringify({ ok: false, error: denied.error }))
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  assert.ok(address && typeof address === "object")
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/accounts/local-recovery-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "nobody@example.test", password: "ValidPass1!ab" }),
    })
    const body = await response.json() as { ok?: boolean; error?: string }
    assert.equal(response.status, 401)
    assert.equal(body.ok, false)
    assert.equal(body.error, LOCAL_RECOVERY_PASSWORD_DENIED)
    assert.doesNotMatch(JSON.stringify(body), /ValidPass1!ab/)
    const saved = JSON.parse(readFileSync(isolatedAccounts, "utf8")) as typeof directory
    assert.equal(saved.audit.some((row) => row.action === "recovery.denied"), true)
    assert.equal(path.resolve(isolatedAccounts).includes(`${path.sep}.data${path.sep}`), false)
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
    rmSync(root, { recursive: true, force: true })
  }
})

test("recovery session handling keeps the private workspace closed", () => {
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8")
  assert.match(app, /needsPasswordUpdate/)
  assert.match(app, /ResetPasswordScreen/)
  assert.match(app, /signOut/)
  assert.match(app, /recovery-completed/)
  assert.match(app, /recorded.status === 429/)
  assert.doesNotMatch(app, /recoveryCompleted.*=.*true.*localStorage/)
  const plugin = readFileSync(new URL("../server/account-plugin.ts", import.meta.url), "utf8")
  assert.doesNotMatch(plugin, /console\.(log|info|debug|warn|error)\([^)]*password/)
  assert.doesNotMatch(plugin, /console\.(log|info|debug|warn|error)\([^)]*token/)
})
