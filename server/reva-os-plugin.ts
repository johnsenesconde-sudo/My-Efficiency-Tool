import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"
import { canAccessPage, navigationContextFromAccess } from "../src/accounts/navigation.ts"
import { authorizeOsAction, clientAllowed, prepareAccountOsState, projectOsState, publicAccess, resolveAccess } from "../src/accounts/authorize.ts"
import { teamRequestNotifications } from "../src/accounts/request-notifications.ts"
import { analyzeDocumentWithExtraction, applyAction, isolateRecord, scoped } from "../src/reva-os/engine.ts"
import { mismatchedWorkspaceAction } from "../src/reva-os/permissions.ts"
import type { OsAction, OsState } from "../src/reva-os/types.ts"
import { loadAccountDirectory, saveAccountDirectory } from "./account-store.ts"
import { recoverySessionDeniedMessage } from "../src/accounts/recovery.ts"
import { requireAuthUser } from "./auth.ts"
import { loadOsState, mutateOsState, OsStoreLoadError, saveOsState } from "./reva-os-store.ts"
import { parseCsv } from "../src/reva-os/lead-enrichment-core.ts"
import { defaultFieldMapping, previewPropertyDataset, sanitizeDatasetFileName } from "../src/reva-os/lead-generation-v2.ts"
import { documentFileAccess, createStorageId } from "../src/reva-os/document-center.ts"
import { validateDocumentBytes } from "../src/reva-os/document-storage.ts"
import { readXlsxSheets } from "./xlsx-read.ts"
import { decodeUploadBytes, deleteDocumentFile, readDocumentFile, writeDocumentFile } from "./document-store.ts"
import { extractDocumentText } from "./document-extract.ts"

type EnvMap = Record<string, string>
const MAX_BODY_BYTES = 2_000_000

function json(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.end(JSON.stringify(body))
}

function readBody(req: IncomingMessage, maxBytes = MAX_BODY_BYTES) {
  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on("data", (chunk: Buffer) => {
      size += chunk.length
      if (size > maxBytes) {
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

function queryParam(req: IncomingMessage, name: string) {
  const raw = req.url ?? ""
  const query = raw.includes("?") ? raw.slice(raw.indexOf("?") + 1) : ""
  return new URLSearchParams(query).get(name)
}

function actingState(access: ReturnType<typeof resolveAccess>, current = loadOsState()) {
  if (access.mode !== "account") return current
  return prepareAccountOsState(current, access, loadAccountDirectory())
}

function persistAccountState(access: ReturnType<typeof resolveAccess>, current: OsState, next: OsState) {
  if (access.mode !== "account") {
    saveOsState(next)
    return
  }
  saveOsState({
    ...next,
    selectedClientId: current.selectedClientId,
    perspective: current.perspective,
    accessAccountId: undefined,
    actingPersonId: undefined,
    identityMappingStatus: undefined,
    identityMappingReason: undefined,
    identityMappingCandidates: undefined,
    accessPlatformRole: undefined,
  })
}

function hasDocumentsPage(access: ReturnType<typeof resolveAccess>, state: OsState) {
  const projected = projectOsState(state, access, loadAccountDirectory())
  return canAccessPage(navigationContextFromAccess({
    demonstration: access.demonstration,
    platformRole: access.platformRole,
    products: access.products,
    osPerspective: projected.perspective,
  }, projected), "documents")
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

  if (url === "/api/reva-os/dataset-preview" && req.method === "POST") {
    const body = JSON.parse(await readBody(req) || "{}") as { fileName?: string; contentBase64?: string; csvText?: string; sourceId?: string; fieldMapping?: Record<string, string> }
    const fileName = sanitizeDatasetFileName(String(body.fileName ?? "dataset.csv"))
    try {
      let rows: Record<string, string>[] | undefined
      let csvText = typeof body.csvText === "string" ? body.csvText : undefined
      if (body.contentBase64) {
        const buffer = Buffer.from(body.contentBase64, "base64")
        if (buffer.length > 2_000_000) throw new Error("The file exceeds 2 MB.")
        if (fileName.toLowerCase().endsWith(".xlsx")) {
          const sheets = readXlsxSheets(buffer)
          const first = sheets[0]
          if (!first) throw new Error("The workbook has no worksheets.")
          rows = first.rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value == null ? "" : String(value)])))
        } else if (fileName.toLowerCase().endsWith(".csv") || fileName.toLowerCase().endsWith(".txt")) {
          csvText = buffer.toString("utf8")
        } else {
          throw new Error("Upload a CSV or XLSX property dataset.")
        }
      }
      if (!csvText && !rows) throw new Error("A CSV or XLSX dataset is required.")
      if (csvText && !rows) {
        const parsed = parseCsv(csvText)
        rows = parsed.records.map((record) => Object.fromEntries(Object.entries(record.fields).map(([key, value]) => [key, String(value ?? "")])))
      }
      const state = loadOsState()
      const sourceId = String(body.sourceId ?? `${state.selectedClientId}-src-csv`)
      const preview = previewPropertyDataset({
        state,
        clientId: state.selectedClientId,
        sourceId,
        fileName,
        rows,
        fieldMapping: body.fieldMapping,
      })
      json(res, 200, { ok: true, preview, headers: preview.headers, suggestedMapping: defaultFieldMapping(preview.headers), rows })
    } catch (error) {
      json(res, 400, { ok: false, error: error instanceof Error ? error.message : "The dataset preview failed." })
    }
    return true
  }

  if (url === "/api/reva-os/documents/upload" && req.method === "POST") {
    const body = JSON.parse(await readBody(req, 12_000_000) || "{}") as {
      dealId?: string
      category?: string
      fileName?: string
      mimeType?: string
      contentBase64?: string
      documentId?: string
      clientId?: string
    }
    const current = loadOsState()
    const directory = loadAccountDirectory()
    if (body.clientId && body.clientId !== current.selectedClientId && access.mode !== "account") {
      json(res, 403, { ok: false, error: "Cross-client workspace access rejected.", ...projectedPayload(access, current) })
      return true
    }
    if (access.mode === "account" && body.clientId && !clientAllowed(access, body.clientId)) {
      json(res, 403, { ok: false, error: "Unauthorized workspace identifier.", ...projectedPayload(access, current) })
      return true
    }
    const prepared = actingState(access, current)
    if (body.clientId && body.clientId !== prepared.selectedClientId) {
      json(res, 403, { ok: false, error: "Cross-client workspace access rejected.", ...projectedPayload(access, current) })
      return true
    }
    try {
      const bytes = decodeUploadBytes(String(body.contentBase64 ?? ""))
      const validated = validateDocumentBytes({
        fileName: String(body.fileName ?? ""),
        mimeType: String(body.mimeType ?? ""),
        bytes,
      })
      if ("error" in validated) {
        json(res, 400, { ok: false, error: validated.error, ...projectedPayload(access, current) })
        return true
      }
      const storageId = createStorageId()
      writeDocumentFile(prepared.selectedClientId, storageId, bytes)
      const action: OsAction = body.documentId
        ? {
          type: "uploadDocumentVersion",
          documentId: String(body.documentId),
          fileName: validated.fileName,
          storageId,
          mimeType: validated.mimeType,
          sizeBytes: validated.sizeBytes,
          fileKind: validated.kind,
        }
        : {
          type: "registerDocumentFile",
          dealId: String(body.dealId ?? ""),
          category: body.category as never,
          fileName: validated.fileName,
          mimeType: validated.mimeType,
          sizeBytes: validated.sizeBytes,
          storageId,
          fileKind: validated.kind,
        }
      const authError = authorizeOsAction(prepared, action, access, directory)
      if (authError) {
        deleteDocumentFile(prepared.selectedClientId, storageId)
        json(res, 403, { ok: false, error: authError, ...projectedPayload(access, current) })
        return true
      }
      const result = applyAction(prepared, action)
      if (result.error) {
        deleteDocumentFile(prepared.selectedClientId, storageId)
        json(res, result.error === "Cross-client workspace access rejected." ? 403 : 400, { ok: false, error: result.error, ...projectedPayload(access, current) })
        return true
      }
      persistAccountState(access, current, result.state)
      json(res, 200, { ok: true, ...projectedPayload(access, access.mode === "account" ? { ...result.state, selectedClientId: prepared.selectedClientId, perspective: access.osPerspective ?? result.state.perspective } : result.state) })
    } catch (error) {
      json(res, 400, { ok: false, error: error instanceof Error ? error.message : "The document upload failed.", ...projectedPayload(access, current) })
    }
    return true
  }

  if (url === "/api/reva-os/documents/file" && req.method === "GET") {
    const documentId = queryParam(req, "documentId") ?? ""
    const versionValue = queryParam(req, "version")
    const download = queryParam(req, "download") === "1"
    const current = loadOsState()
    const prepared = actingState(access, current)
    if (!hasDocumentsPage(access, prepared)) {
      json(res, 403, { ok: false, error: "This account cannot open Document Center." })
      return true
    }
    const accessResult = documentFileAccess(prepared, documentId, versionValue ? Number(versionValue) : null)
    if ("error" in accessResult) {
      json(res, accessResult.status ?? 400, { ok: false, error: accessResult.error })
      return true
    }
    if (access.mode === "account" && !clientAllowed(access, accessResult.document.clientId)) {
      json(res, 403, { ok: false, error: "Unauthorized workspace identifier." })
      return true
    }
    const fileName = accessResult.fileName.replace(/"/g, "")
    if (accessResult.legacyText) {
      res.statusCode = 200
      res.setHeader("Content-Type", "text/plain; charset=utf-8")
      res.setHeader("Content-Disposition", `${download ? "attachment" : "inline"}; filename="${fileName}"`)
      res.setHeader("X-Content-Type-Options", "nosniff")
      res.end(accessResult.document.content)
      return true
    }
    if (!accessResult.storageId) {
      json(res, 404, { ok: false, error: "This document has no stored file." })
      return true
    }
    const bytes = readDocumentFile(accessResult.document.clientId, accessResult.storageId)
    if (!bytes) {
      json(res, 404, { ok: false, error: "The stored file is unavailable." })
      return true
    }
    res.statusCode = 200
    res.setHeader("Content-Type", accessResult.mimeType || "application/octet-stream")
    res.setHeader("Content-Disposition", `${download || !accessResult.preview ? "attachment" : "inline"}; filename="${fileName}"`)
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("Cache-Control", "private, no-store")
    res.end(bytes)
    return true
  }

  if (url === "/api/reva-os/documents/analyze" && req.method === "POST") {
    const body = JSON.parse(await readBody(req) || "{}") as { documentId?: string; clientId?: string }
    const current = loadOsState()
    const directory = loadAccountDirectory()
    if (body.clientId && body.clientId !== current.selectedClientId && access.mode !== "account") {
      json(res, 403, { ok: false, error: "Cross-client workspace access rejected.", ...projectedPayload(access, current) })
      return true
    }
    if (access.mode === "account" && body.clientId && !clientAllowed(access, body.clientId)) {
      json(res, 403, { ok: false, error: "Unauthorized workspace identifier.", ...projectedPayload(access, current) })
      return true
    }
    const prepared = actingState(access, current)
    if (body.clientId && body.clientId !== prepared.selectedClientId) {
      json(res, 403, { ok: false, error: "Cross-client workspace access rejected.", ...projectedPayload(access, current) })
      return true
    }
    if (!hasDocumentsPage(access, prepared)) {
      json(res, 403, { ok: false, error: "This account cannot open Document Center.", ...projectedPayload(access, current) })
      return true
    }
    const documentId = String(body.documentId ?? "")
    const action: OsAction = { type: "analyzeDocument", documentId }
    const authError = authorizeOsAction(prepared, action, access, directory)
    if (authError) {
      json(res, 403, { ok: false, error: authError, ...projectedPayload(access, current) })
      return true
    }
    const accessResult = documentFileAccess(prepared, documentId)
    if ("error" in accessResult) {
      json(res, accessResult.status ?? 400, { ok: false, error: accessResult.error, ...projectedPayload(access, current) })
      return true
    }
    if (access.mode === "account" && !clientAllowed(access, accessResult.document.clientId)) {
      json(res, 403, { ok: false, error: "Unauthorized workspace identifier.", ...projectedPayload(access, current) })
      return true
    }
    try {
      const bytes = accessResult.storageId ? readDocumentFile(accessResult.document.clientId, accessResult.storageId) : null
      const extraction = extractDocumentText({
        kind: accessResult.kind,
        bytes,
        content: accessResult.document.content,
        fileName: accessResult.fileName,
      })
      const result = analyzeDocumentWithExtraction(prepared, documentId, extraction)
      if (result.error) {
        json(res, result.error === "Cross-client workspace access rejected." || result.error.includes("outside the selected") ? 403 : 400, { ok: false, error: result.error, ...projectedPayload(access, current) })
        return true
      }
      persistAccountState(access, current, result.state)
      json(res, 200, { ok: true, ...projectedPayload(access, access.mode === "account" ? { ...result.state, selectedClientId: prepared.selectedClientId, perspective: access.osPerspective ?? result.state.perspective } : result.state) })
    } catch (error) {
      json(res, 400, { ok: false, error: error instanceof Error ? error.message : "Document analysis failed.", ...projectedPayload(access, current) })
    }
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
      }).catch((error) => json(res, 500, { ok: false, error: error instanceof OsStoreLoadError ? error.message : "The Real Estate OS backend failed." }))
    })
  }
  return {
    name: "reva-os-backend",
    configureServer(server) { attach(server.middlewares) },
    configurePreviewServer(server) { attach(server.middlewares) },
  }
}
