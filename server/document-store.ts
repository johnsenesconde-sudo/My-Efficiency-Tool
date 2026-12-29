import fs from "node:fs"
import path from "node:path"
import { documentStorageRelativePath, isSafeClientId, isSafeStorageId } from "../src/reva-os/document-storage.ts"

const ROOT = path.resolve(process.cwd(), ".data/reva-documents")

function resolvedFile(clientId: string, storageId: string) {
  const relative = documentStorageRelativePath(clientId, storageId)
  if (!relative) return null
  const full = path.resolve(ROOT, relative)
  const rootWithSep = ROOT.endsWith(path.sep) ? ROOT : `${ROOT}${path.sep}`
  if (full !== ROOT && !full.startsWith(rootWithSep)) return null
  return full
}

export function writeDocumentFile(clientId: string, storageId: string, bytes: Buffer) {
  const file = resolvedFile(clientId, storageId)
  if (!file) throw new Error("The document storage identifier is invalid.")
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temp = `${file}.tmp`
  fs.writeFileSync(temp, bytes)
  fs.renameSync(temp, file)
}

export function readDocumentFile(clientId: string, storageId: string) {
  const file = resolvedFile(clientId, storageId)
  if (!file || !fs.existsSync(file)) return null
  return fs.readFileSync(file)
}

export function deleteDocumentFile(clientId: string, storageId: string) {
  const file = resolvedFile(clientId, storageId)
  if (!file || !fs.existsSync(file)) return
  fs.unlinkSync(file)
}

export function documentStoreRoot() {
  return ROOT
}

export function assertSafeDocumentLookup(clientId: string, storageId: string) {
  return Boolean(isSafeClientId(clientId) && isSafeStorageId(storageId) && resolvedFile(clientId, storageId))
}

export function decodeUploadBytes(contentBase64: string) {
  const cleaned = contentBase64.includes(",") ? contentBase64.slice(contentBase64.indexOf(",") + 1) : contentBase64
  return Buffer.from(cleaned, "base64")
}
