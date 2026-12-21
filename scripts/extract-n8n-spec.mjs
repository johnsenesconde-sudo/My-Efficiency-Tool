import fs from "node:fs"
import zlib from "node:zlib"
import { DatabaseSync } from "node:sqlite"

const db = new DatabaseSync(
  "C:/Users/Admin/.grok/agent-host-daemon/sessions/e3743507-0b0b-441d-b6fd-1a14637c38d6/session.sqlite",
  { readOnly: true },
)
const row = db
  .prepare("SELECT value FROM cursorDiskKV WHERE key LIKE '%c54980b4b419e152c808d053e74b67bc6317991c6e97734c2b4a65b79628e8f4'")
  .get()
const buf = Buffer.isBuffer(row.value) ? row.value : Buffer.from(row.value)
const text = buf.toString("utf8")
const start = text.indexOf('{\n  "nodes"')
if (start < 0) throw new Error("workflow JSON not found")
let depth = 0
let inString = false
let escape = false
let end = -1
for (let i = start; i < text.length; i++) {
  const c = text[i]
  if (inString) {
    if (escape) escape = false
    else if (c === "\\") escape = true
    else if (c === '"') inString = false
    continue
  }
  if (c === '"') inString = true
  else if (c === "{") depth++
  else if (c === "}") {
    depth--
    if (depth === 0) {
      end = i + 1
      break
    }
  }
}
if (end < 0) throw new Error("workflow JSON did not close")
const json = text.slice(start, end)
const parsed = JSON.parse(json)
fs.mkdirSync("docs/n8n", { recursive: true })
fs.writeFileSync("docs/n8n/AI_Email_Sorter_V3_1_5_Dashboard_Mode_Fixed.json", json)
let rest = text.slice(end).replace(/^\u0000+/g, "").replace(/^\s+/, "")
const nullAt = rest.indexOf("\u0000")
if (nullAt > 0) rest = rest.slice(0, nullAt)
fs.writeFileSync("scripts/_integration-spec.md", rest)
const names = parsed.nodes.map((node) => node.name)
console.log(
  JSON.stringify({
    start,
    end,
    bytes: json.length,
    nodes: names.length,
    hasMeta: Boolean(parsed.meta),
    endsWithMeta: /"meta"\s*:\s*\{[\s\S]*\}\s*\}\s*$/.test(json),
    firstName: names[0],
    lastName: names[names.length - 1],
    specBytes: rest.length,
    specStart: rest.slice(0, 80).replace(/\s+/g, " "),
    specEnd: rest.slice(-120).replace(/\s+/g, " "),
  }),
)
