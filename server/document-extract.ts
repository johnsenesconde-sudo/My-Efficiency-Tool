import { inflateRawSync, inflateSync } from "node:zlib"
import type { DocumentExtraction, DocumentFileKind } from "../src/reva-os/types.ts"

const MIN_TEXT_CHARS = 40

function decodeXml(value: string) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
}

function letterCount(text: string) {
  return (text.match(/[A-Za-z]/g) ?? []).length
}

function unzipDocx(buffer: Buffer) {
  const files = new Map<string, Buffer>()
  let offset = buffer.length - 22
  while (offset >= 0 && buffer.readUInt32LE(offset) !== 0x06054b50) offset -= 1
  if (offset < 0) throw new Error("The DOCX file is not a valid document package.")
  const entries = buffer.readUInt16LE(offset + 10)
  let cursor = buffer.readUInt32LE(offset + 16)
  for (let index = 0; index < entries; index += 1) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) throw new Error("The DOCX directory is damaged.")
    const method = buffer.readUInt16LE(cursor + 10)
    const compressed = buffer.readUInt32LE(cursor + 20)
    const nameLength = buffer.readUInt16LE(cursor + 28)
    const extraLength = buffer.readUInt16LE(cursor + 30)
    const commentLength = buffer.readUInt16LE(cursor + 32)
    const localOffset = buffer.readUInt32LE(cursor + 42)
    const name = buffer.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8")
    if (name.includes("..") || name.startsWith("/") || name.includes("\\")) {
      throw new Error("The document package contains an unsafe path.")
    }
    const localNameLength = buffer.readUInt16LE(localOffset + 26)
    const localExtraLength = buffer.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + localNameLength + localExtraLength
    const data = buffer.subarray(dataStart, dataStart + compressed)
    let content: Buffer | null = null
    if (method === 0) content = Buffer.from(data)
    else if (method === 8) {
      try {
        content = inflateRawSync(data)
      } catch {
        content = null
      }
    }
    if (content) files.set(name, content)
    cursor += 46 + nameLength + extraLength + commentLength
  }
  return files
}

function extractDocxText(bytes: Buffer): DocumentExtraction {
  try {
    const files = unzipDocx(bytes)
    const xml = files.get("word/document.xml")
    if (!xml) {
      return { text: "", ocrRequired: false, unsupported: true, reason: "The DOCX package does not contain readable document text.", kind: "docx" }
    }
    const text = [...xml.toString("utf8").matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)]
      .map((match) => decodeXml(match[1]))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim()
    const sparse = letterCount(text) < MIN_TEXT_CHARS
    return {
      text,
      ocrRequired: sparse,
      unsupported: false,
      reason: sparse ? "This DOCX has little extractable text and may need OCR or a searchable copy." : null,
      kind: "docx",
    }
  } catch (error) {
    return {
      text: "",
      ocrRequired: false,
      unsupported: true,
      reason: error instanceof Error ? error.message : "The DOCX file could not be read.",
      kind: "docx",
    }
  }
}

function pdfLiteral(value: string) {
  return value
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\")
}

function decodePdfHex(hex: string) {
  const cleaned = hex.replace(/[^0-9A-Fa-f]/g, "")
  if (cleaned.length < 2) return ""
  const bytes = Buffer.from(cleaned.length % 2 === 0 ? cleaned : `${cleaned}0`, "hex")
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    const chars: string[] = []
    for (let index = 2; index + 1 < bytes.length; index += 2) chars.push(String.fromCharCode(bytes.readUInt16BE(index)))
    return chars.join("")
  }
  if (bytes.length >= 2 && bytes[1] === 0 && bytes[0] !== 0) {
    const chars: string[] = []
    for (let index = 0; index + 1 < bytes.length; index += 2) chars.push(String.fromCharCode(bytes.readUInt16BE(index)))
    return chars.join("")
  }
  return bytes.toString("latin1")
}

function extractPdfOperators(content: string) {
  const parts: string[] = []
  for (const match of content.matchAll(/\((?:\\.|[^\\)])*\)\s*Tj/g)) {
    parts.push(pdfLiteral(match[0].replace(/\)\s*Tj$/, "").slice(1)))
  }
  for (const match of content.matchAll(/<([0-9A-Fa-f\s]+)>\s*Tj/g)) {
    parts.push(decodePdfHex(match[1]))
  }
  for (const match of content.matchAll(/\[(.*?)\]\s*TJ/gs)) {
    for (const inner of match[1].matchAll(/\((?:\\.|[^\\)])*\)/g)) {
      parts.push(pdfLiteral(inner[0].slice(1, -1)))
    }
    for (const inner of match[1].matchAll(/<([0-9A-Fa-f\s]+)>/g)) {
      parts.push(decodePdfHex(inner[1]))
    }
  }
  return parts.join(" ")
}

function decodePdfStream(dict: string, data: Buffer) {
  if (/\/FlateDecode/.test(dict)) {
    try {
      return inflateSync(data)
    } catch {
      return data
    }
  }
  return data
}

function extractPdfText(bytes: Buffer): DocumentExtraction {
  const raw = bytes.toString("latin1")
  if (!raw.startsWith("%PDF")) {
    return { text: "", ocrRequired: false, unsupported: true, reason: "The file is not a readable PDF.", kind: "pdf" }
  }
  const chunks: string[] = []
  const streamPattern = /stream\r?\n([\s\S]*?)endstream/g
  let match: RegExpExecArray | null
  while ((match = streamPattern.exec(raw))) {
    const start = match.index
    const dictStart = raw.lastIndexOf("<<", start)
    const dict = dictStart >= 0 ? raw.slice(dictStart, start) : ""
    const streamBytes = Buffer.from(match[1].replace(/^\r?\n/, "").replace(/\r?\n$/, ""), "latin1")
    const decoded = decodePdfStream(dict, streamBytes).toString("latin1")
    const extracted = extractPdfOperators(decoded)
    if (extracted.trim()) chunks.push(extracted)
  }
  if (chunks.length === 0) {
    const fallback = extractPdfOperators(raw)
    if (fallback.trim()) chunks.push(fallback)
  }
  const text = chunks.join(" ").replace(/\s+/g, " ").trim()
  const scanned = letterCount(text) < MIN_TEXT_CHARS
  return {
    text,
    ocrRequired: scanned,
    unsupported: false,
    reason: scanned ? "This PDF looks scanned or image-only. OCR is required before contract fields can be confirmed." : null,
    kind: "pdf",
  }
}

export function extractDocumentText(input: {
  kind: DocumentFileKind | null | undefined
  bytes?: Buffer | Uint8Array | null
  content?: string | null
  fileName?: string | null
}): DocumentExtraction {
  const kind = input.kind ?? (input.content ? "legacy-text" : null)
  if (kind === "legacy-text" || (!input.bytes && input.content)) {
    const text = String(input.content ?? "").trim()
    return { text, ocrRequired: false, unsupported: false, reason: null, kind: "legacy-text" }
  }
  if (kind === "image") {
    return {
      text: "",
      ocrRequired: true,
      unsupported: false,
      reason: "Image documents need OCR before contract fields can be extracted.",
      kind: "image",
    }
  }
  if (!input.bytes || input.bytes.length === 0) {
    return { text: "", ocrRequired: false, unsupported: true, reason: "The stored file is unavailable for analysis.", kind }
  }
  const bytes = Buffer.isBuffer(input.bytes) ? input.bytes : Buffer.from(input.bytes)
  if (kind === "pdf") return extractPdfText(bytes)
  if (kind === "docx") return extractDocxText(bytes)
  return { text: "", ocrRequired: false, unsupported: true, reason: "This document type is not supported for contract analysis.", kind }
}
