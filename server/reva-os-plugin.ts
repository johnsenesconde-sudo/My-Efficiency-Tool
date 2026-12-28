import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"
import { authorizeOsAction, clientAllowed, prepareAccountOsState, projectOsState, publicAccess, resolveAccess } from "../src/accounts/authorize.ts"
import { teamRequestNotifications } from "../src/accounts/request-notifications.ts"
import { applyAction, isolateRecord, scoped } from "../src/reva-os/engine.ts"
import { mismatchedWorkspaceAction } from "../src/reva-os/permissions.ts"
import type { OsAction } from "../src/reva-os/types.ts"
import { loadAccountDirectory, saveAccountDirectory } from "./account-store.ts"
import { recoverySessionDeniedMessage } from "../src/accounts/recovery.ts"
import { requireAuthUser } from "./auth.ts"
import { loadOsState, mutateOsState, saveOsState } from "./reva-os-store.ts"

type EnvMap = Record<string, string>
const MAX_BODY_BYTES = 200_000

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

function projectedPayload(access: ReturnType<typeof resolveAccess>, state = loadOsState()) {
  const directory = loadAccountDirectory()
  const projected = projectOsState(state, access, directory)
  const notices = teamRequestNotifications(directory, access)
  const merged = { ...projected, notifications: [...notices, ...projected.notifications] }
  return { state: merged, scoped: scoped(merged), access: publicAccess(access) }
}

async function handle(req: IncomingMessage, res: ServerResponse, env: EnvMap) {
  const url = req.url?.split("?")[0] ?? ""
  if (!url.startsWith("/api/reva-os/")) return false
  const user = await requireAuthUser(req, env)
  if (!user) {
    json(res, 401, { ok: false, error: "Sign in is required." })
    return true
  }
  if (user.recoverySession) {
    json(res, 403, { ok: false, error: recoverySessionDeniedMessage() })
    return true
  }

  const access = resolveAccess(user.id, loadAccountDirectory())
  if (access.mode === "denied") {
    json(res, 403, { ok: false, error: access.reason || "Access denied.", access: publicAccess(access) })
    return true
  }
  if (access.passwordChangeRequired) {
    json(res, 403, { ok: false, error: "Change the temporary password before continuing.", access: publicAccess(access) })
    return true
  }
  if (!access.products.real_estate_os) {
    json(res, 403, { ok: false, error: "This account cannot open Real Estate OS.", access: publicAccess(access) })
    return true
  }

  if (url === "/api/reva-os/state" && req.method === "GET") {
    json(res, 200, { ok: true, ...projectedPayload(access) })
    return true
  }

  if (url === "/api/reva-os/isolate" && req.method === "POST") {
    const body = JSON.parse(await readBody(req) || "{}") as { clientId?: string; recordClientId?: string }
    const clientId = String(body.clientId ?? "")
    const recordClientId = String(body.recordClientId ?? "")
    const allowed = clientAllowed(access, clientId) && clientAllowed(access, recordClientId) && isolateRecord(loadOsState(), clientId, recordClientId)
    json(res, allowed ? 200 : 403, { ok: allowed, error: allowed ? null : "Cross-client access rejected." })
    return true
  }

  if (url === "/api/reva-os/action" && req.method === "POST") {
    const action = JSON.parse(await readBody(req) || "{}") as OsAction
    if (!action || typeof action !== "object" || !("type" in action)) {
      json(res, 400, { ok: false, error: "A sandbox action is required." })
      return true
    }
    const current = loadOsState()
    const directory = loadAccountDirectory()
    const authError = authorizeOsAction(current, action, access, directory)
    if (authError) {
      json(res, 403, { ok: false, error: authError, ...projectedPayload(access, current) })
      return true
    }
    if (access.demonstration && mismatchedWorkspaceAction(current.selectedClientId, action)) {
      json(res, 403, { ok: false, error: "Cross-client workspace access rejected.", ...projectedPayload(access, current) })
      return true
    }

    if (access.mode === "account") {
      const prepared = prepareAccountOsState(current, access, directory)
      if ((action.type === "setClient" || action.type === "openWorkspace") && access.account) {
        const target = directory.accounts.find((row) => row.id === access.account?.id)
        if (target) {
          target.preferences.selectedClientId = action.clientId
          target.updatedAt = new Date().toISOString()
          saveAccountDirectory(directory)
        }
        json(res, 200, { ok: true, ...projectedPayload({ ...access, account: target ?? access.account }, { ...prepared, selectedClientId: action.clientId }) })
        return true
      }
      if (mismatchedWorkspaceAction(prepared.selectedClientId, action)) {
        json(res, 403, { ok: false, error: "Cross-client workspace access rejected.", ...projectedPayload(access, current) })
        return true
      }
      const result = applyAction(prepared, action)
      if (result.error) {
        json(res, result.error === "Cross-client workspace access rejected." ? 403 : 400, {
          ok: false,
          error: result.error,
          validation: result.validation ?? null,
          ...projectedPayload(access, current),
        })
        return true
      }
      saveOsState({
        ...result.state,
        selectedClientId: current.selectedClientId,
        perspective: current.perspective,
        accessAccountId: undefined,
        actingPersonId: undefined,
        identityMappingStatus: undefined,
        identityMappingReason: undefined,
        identityMappingCandidates: undefined,
        accessPlatformRole: undefined,
      })
      json(res, 200, {
        ok: true,
        ...projectedPayload(access, {
          ...result.state,
          selectedClientId: prepared.selectedClientId,
          perspective: access.osPerspective ?? result.state.perspective,
        }),
        scenario: result.scenario ?? null,
        validation: result.validation ?? null,
      })
      return true
    }

    const result = mutateOsState(action)
    if (result.error) {
      json(res, result.error === "Cross-client workspace access rejected." ? 403 : 400, { ok: false, error: result.error, validation: result.validation ?? null, ...projectedPayload(access, loadOsState()) })
      return true
    }
    json(res, 200, { ok: true, ...projectedPayload(access, result.state), scenario: result.scenario ?? null, validation: result.validation ?? null })
    return true
  }

  json(res, 404, { ok: false, error: "Unknown Real Estate OS endpoint." })
  return true
}

export function revaOsPlugin(env: EnvMap): Plugin {
  const attach = (middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void }) => {
    middlewares.use((req, res, next) => {
      void handle(req, res, env).then((handled) => {
        if (!handled) next()
      }).catch(() => json(res, 500, { ok: false, error: "The Real Estate OS backend failed." }))
    })
  }
  return {
    name: "reva-os-backend",
    configureServer(server) { attach(server.middlewares) },
    configurePreviewServer(server) { attach(server.middlewares) },
  }
}
