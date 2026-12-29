export const DOCUMENT_MAX_BYTES = 8 * 1024 * 1024
export const DOCUMENT_STORAGE_ID = /^[A-Za-z0-9_-]{8,80}$/
export const DOCUMENT_CLIENT_ID = /^[A-Za-z0-9_-]{1,64}$/

export const APPROVED_DOCUMENT_TYPES = [
  { ext: ".pdf", mime: "application/pdf", kind: "pdf" },
  { ext: ".docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", kind: "docx" },
  { ext: ".jpg", mime: "image/jpeg", kind: "image" },
  { ext: ".jpeg", mime: "image/jpeg", kind: "image" },
  { ext: ".png", mime: "image/png", kind: "image" },
  { ext: ".webp", mime: "image/webp", kind: "image" },
] as const

export type DocumentFileKind = "pdf" | "docx" | "image" | "legacy-text"

const DANGEROUS_EXT = /\.(exe|bat|cmd|com|msi|js|mjs|cjs|html|htm|svg|php|sh|ps1|jar|dll|scr|vbs|wsf|hta|lnk|iso|zip|rar|7z)$/i

export function sanitizeDocumentFileName(fileName: string) {
  const base = fileName.replace(/\\/g, "/").split("/").pop()?.trim() ?? ""
  const cleaned = base.replace(/[^\w.\- ()]/g, "_").slice(0, 120)
  return cleaned || "document.bin"
}

export function documentExtension(fileName: string) {
  const name = sanitizeDocumentFileName(fileName).toLowerCase()
  const index = name.lastIndexOf(".")
  return index >= 0 ? name.slice(index) : ""
}

export function approvedDocumentType(fileName: string, mimeType: string) {
  const ext = documentExtension(fileName)
  const mime = mimeType.trim().toLowerCase()
  return APPROVED_DOCUMENT_TYPES.find((row) => row.ext === ext && (mime === "" || mime === row.mime || (row.kind === "image" && mime.startsWith("image/")))) ?? null
}

function startsWith(bytes: Uint8Array, signature: number[]) {
  return signature.every((value, index) => bytes[index] === value)
}

export function detectDocumentKind(bytes: Uint8Array, fileName: string): DocumentFileKind | null {
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "pdf"
  if (bytes.length >= 4 && startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) && documentExtension(fileName) === ".docx") return "docx"
  if (bytes.length >= 3 && startsWith(bytes, [0xff, 0xd8, 0xff])) return "image"
  if (bytes.length >= 8 && startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image"
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image"
  return null
}

export function validateDocumentBytes(input: { fileName: string; mimeType: string; bytes: Uint8Array }) {
  const fileName = sanitizeDocumentFileName(input.fileName)
  if (!fileName || fileName === "document.bin") return { error: "A file name is required." }
  if (DANGEROUS_EXT.test(fileName) || fileName.includes("..")) return { error: "That file type is not allowed." }
  if (!input.bytes.length) return { error: "The file is empty." }
  if (input.bytes.length > DOCUMENT_MAX_BYTES) return { error: "Files must be 8 MB or smaller." }
  const approved = approvedDocumentType(fileName, input.mimeType)
  if (!approved) return { error: "Upload a PDF, DOCX, JPEG, PNG, or WEBP file." }
  const kind = detectDocumentKind(input.bytes, fileName)
  if (!kind || kind !== approved.kind) return { error: "The file contents do not match an approved PDF, DOCX, or image type." }
  if (kind === "image" && approved.mime === "image/jpeg" && !(input.bytes[0] === 0xff && input.bytes[1] === 0xd8)) {
    return { error: "The file contents do not match an approved PDF, DOCX, or image type." }
  }
  if (kind === "image" && approved.mime === "image/png" && input.bytes[0] !== 0x89) {
    return { error: "The file contents do not match an approved PDF, DOCX, or image type." }
  }
  if (kind === "image" && approved.mime === "image/webp" && !(input.bytes[8] === 0x57 && input.bytes[9] === 0x45)) {
    return { error: "The file contents do not match an approved PDF, DOCX, or image type." }
  }
  return { fileName, mimeType: approved.mime, kind, sizeBytes: input.bytes.length }
}

export function createStorageId() {
  return `fs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

export function isSafeStorageId(value: string) {
  return DOCUMENT_STORAGE_ID.test(value) && !value.includes("..") && !value.includes("/") && !value.includes("\\")
}

export function isSafeClientId(value: string) {
  return DOCUMENT_CLIENT_ID.test(value) && !value.includes("..")
}

export function documentStorageRelativePath(clientId: string, storageId: string) {
  if (!isSafeClientId(clientId) || !isSafeStorageId(storageId)) return null
  return `${clientId}/${storageId}`
}

export function previewSupported(kind: DocumentFileKind | null | undefined, mimeType?: string | null) {
  if (kind === "pdf" || kind === "image" || kind === "legacy-text") return true
  if (mimeType === "application/pdf" || mimeType?.startsWith("image/") || mimeType === "text/plain") return true
  return false
}
