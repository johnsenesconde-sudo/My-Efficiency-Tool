import { inflateRawSync } from "node:zlib"
import type { RawRow } from "../src/command/dead-lead-core.ts"

function readUInt16(buffer: Buffer, offset: number) {
  return buffer.readUInt16LE(offset)
}

function readUInt32(buffer: Buffer, offset: number) {
  return buffer.readUInt32LE(offset)
}

function unzip(buffer: Buffer) {
  const files = new Map<string, Buffer>()
  let offset = buffer.length - 22
  while (offset >= 0 && readUInt32(buffer, offset) !== 0x06054b50) offset -= 1
  if (offset < 0) throw new Error("The XLSX file is not a valid workbook.")
  const entries = readUInt16(buffer, offset + 10)
  let cursor = readUInt32(buffer, offset + 16)
  for (let index = 0; index < entries; index += 1) {
    if (readUInt32(buffer, cursor) !== 0x02014b50) throw new Error("The XLSX directory is damaged.")
    const method = readUInt16(buffer, cursor + 10)
    const compressed = readUInt32(buffer, cursor + 20)
    const nameLength = readUInt16(buffer, cursor + 28)
    const extraLength = readUInt16(buffer, cursor + 30)
    const commentLength = readUInt16(buffer, cursor + 32)
    const localOffset = readUInt32(buffer, cursor + 42)
    const name = buffer.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8")
    if (name.includes("..") || name.startsWith("/") || name.includes("\\")) {
      throw new Error("The workbook contains an unsafe path.")
    }
    const localNameLength = readUInt16(buffer, localOffset + 26)
    const localExtraLength = readUInt16(buffer, localOffset + 28)
    const dataStart = localOffset + 30 + localNameLength + localExtraLength
    const data = buffer.subarray(dataStart, dataStart + compressed)
    const content = method === 0 ? data : method === 8 ? inflateRawSync(data) : null
    if (!content) throw new Error("The workbook uses an unsupported compression method.")
    files.set(name, content)
    cursor += 46 + nameLength + extraLength + commentLength
  }
  return files
}

function decodeXml(value: string) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
}

function sharedStrings(xml: string) {
  return [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((match) =>
    [...match[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((part) => decodeXml(part[1])).join(""),
  )
}

function columnIndex(cellRef: string) {
  const letters = cellRef.match(/^[A-Z]+/)?.[0] ?? "A"
  let index = 0
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64)
  return index - 1
}

function cellText(cellXml: string, strings: string[]) {
  const type = cellXml.match(/\bt="([^"]+)"/)?.[1] ?? ""
  if (type === "inlineStr") {
    return decodeXml(cellXml.match(/<t\b[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? "")
  }
  const raw = cellXml.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1] ?? ""
  if (type === "s") return strings[Number(raw)] ?? ""
  if (type === "b") return raw === "1"
  if (type === "str") return decodeXml(raw)
  if (raw === "") return ""
  const numeric = Number(raw)
  return Number.isFinite(numeric) ? numeric : decodeXml(raw)
}

function sheetMatrix(sheet: string, strings: string[]) {
  const rowsXml = [...sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)]
  if (rowsXml.length === 0) throw new Error("The worksheet is empty.")
  return rowsXml.map((row) => {
    const cells: unknown[] = []
    for (const cell of row[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>|<c\b([^>]*)\/>/g)) {
      const attrs = cell[1] ?? cell[3] ?? ""
      const ref = attrs.match(/\br="([A-Z]+[0-9]+)"/)?.[1] ?? "A1"
      cells[columnIndex(ref)] = cell[2] ? cellText(cell[0], strings) : ""
    }
    const rowNumber = Number(row[0].match(/\br="(\d+)"/)?.[1] ?? 0)
    return { rowNumber, cells }
  })
}

function rowsFromMatrix(matrix: { rowNumber: number; cells: unknown[] }[]) {
  const headers = (matrix[0]?.cells ?? []).map((value) => String(value ?? "").trim())
  if (headers.filter(Boolean).length === 0) throw new Error("The file has no column headers.")
  const rows = matrix.slice(1).flatMap((record, index) => {
    const item: RawRow = {}
    let empty = true
    headers.forEach((header, column) => {
      if (!header) return
      const value = record.cells[column] ?? ""
      item[header] = value
      if (value !== "" && value != null) empty = false
    })
    return empty ? [] : [{ rowNumber: record.rowNumber || index + 2, fields: item }]
  })
  return { headers: headers.filter(Boolean), rows }
}

export function readXlsxSheets(buffer: Buffer): { name: string; headers: string[]; rows: RawRow[]; rowNumbers: number[] }[] {
  const files = unzip(buffer)
  if ([...files.keys()].some((name) => name.toLowerCase().includes("vbaproject"))) {
    throw new Error("Macro workbooks are not accepted.")
  }
  const workbook = files.get("xl/workbook.xml")?.toString("utf8")
  const rels = files.get("xl/_rels/workbook.xml.rels")?.toString("utf8")
  if (!workbook || !rels) throw new Error("The workbook is missing sheet information.")
  const strings = files.get("xl/sharedStrings.xml") ? sharedStrings(files.get("xl/sharedStrings.xml")!.toString("utf8")) : []
  const sheets = [...workbook.matchAll(/<sheet\b[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"|<sheet\b[^>]*r:id="([^"]+)"[^>]*name="([^"]+)"/g)].map((match) => ({
    name: decodeXml(match[1] || match[4] || ""),
    relId: match[2] || match[3] || "",
  }))
  if (!sheets.length) throw new Error("The workbook has no worksheets.")
  return sheets.map((sheet) => {
    const target = rels.match(new RegExp(`Id="${sheet.relId}"[^>]*Target="([^"]+)"`))?.[1]
      ?? rels.match(new RegExp(`Target="([^"]+)"[^>]*Id="${sheet.relId}"`))?.[1]
    const sheetPath = `xl/${(target ?? "worksheets/sheet1.xml").replace(/^\//, "").replace(/^xl\//, "")}`
    const xml = files.get(sheetPath)?.toString("utf8")
    if (!xml) throw new Error(`The worksheet ${sheet.name} could not be read.`)
    const parsed = rowsFromMatrix(sheetMatrix(xml, strings))
    return { name: sheet.name, headers: parsed.headers, rows: parsed.rows.map((row) => row.fields), rowNumbers: parsed.rows.map((row) => row.rowNumber) }
  })
}

export function readXlsx(buffer: Buffer): { headers: string[]; rows: RawRow[] } {
  const first = readXlsxSheets(buffer)[0]
  if (!first) throw new Error("The first worksheet could not be read.")
  return { headers: first.headers, rows: first.rows }
}
