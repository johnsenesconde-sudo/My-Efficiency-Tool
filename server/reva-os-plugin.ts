import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"
import { isolateRecord, scoped } from "../src/reva-os/engine.ts"
import { mismatchedWorkspaceAction } from "../src/reva-os/permissions.ts"
import type { OsAction } from "../src/reva-os/types.ts"
import { loadOsState, mutateOsState } from "./reva-os-store.ts"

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

async function requireUser(req: IncomingMessage, env: EnvMap) {
  const header = req.headers.authorization
  if (!header?.startsWith("Bearer ")) return null
  const url = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return null
  const response = await fetch(`${url.replace(/\/$/, "")}/auth/v1/user`, {
    headers: { Authorization: header, apikey: key },
  })
  if (!response.ok) return null
  const user = (await response.json()) as { id?: string }
  return user.id ?? null
}

async function handle(req: IncomingMessage, res: ServerResponse, env: EnvMap) {
  const url = req.url?.split("?")[0] ?? ""
  if (!url.startsWith("/api/reva-os/")) return false
  const userId = await requireUser(req, env)
  if (!userId) {
    json(res, 401, { ok: false, error: "Sign in is required." })
    return true
  }

  if (url === "/api/reva-os/state" && req.method === "GET") {
    const state = loadOsState()
    json(res, 200, { ok: true, state, scoped: scoped(state) })
    return true
  }

  if (url === "/api/reva-os/isolate" && req.method === "POST") {
    const body = JSON.parse(await readBody(req) || "{}") as { clientId?: string; recordClientId?: string }
    const allowed = isolateRecord(loadOsState(), String(body.clientId ?? ""), String(body.recordClientId ?? ""))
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
    if (mismatchedWorkspaceAction(current.selectedClientId, action)) {
      json(res, 403, { ok: false, error: "Cross-client workspace access rejected.", state: current, scoped: scoped(current) })
      return true
    }
    const result = mutateOsState(action)
    if (result.error) {
      json(res, result.error === "Cross-client workspace access rejected." ? 403 : 400, { ok: false, error: result.error, validation: result.validation ?? null, state: loadOsState(), scoped: scoped(loadOsState()) })
      return true
    }
    json(res, 200, { ok: true, state: result.state, scoped: scoped(result.state), scenario: result.scenario ?? null, validation: result.validation ?? null })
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
