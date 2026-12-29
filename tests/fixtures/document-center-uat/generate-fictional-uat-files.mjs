/**
 * Generates fictional Document Center / Contract Intelligence UAT files.
 * FICTIONAL / SANDBOX ONLY. Does not read or copy real client documents.
 */
import fs from "node:fs"
import path from "node:path"
import zlib from "node:zlib"
import { fileURLToPath } from "node:url"

const ROOT = path.dirname(fileURLToPath(import.meta.url))

const CRC_TABLE = new Uint32Array(256)
for (let i = 0; i < 256; i++) {
  let c = i
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  CRC_TABLE[i] = c >>> 0
}

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pdfEscape(text) {
  return String(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")
}

function wrapLine(text, width = 88) {
  const words = String(text).split(/\s+/).filter(Boolean)
  const lines = []
  let current = ""
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (next.length > width) {
      if (current) lines.push(current)
      current = word
    } else {
      current = next
    }
  }
  if (current) lines.push(current)
  return lines.length ? lines : [""]
}

function buildTextPdf(pages) {
  const objects = []
  const add = (body) => {
    objects.push(body)
    return objects.length
  }

  const fontId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
  const fontBoldId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")
  const pageIds = []

  for (const page of pages) {
    const lines = []
    lines.push("BT")
    lines.push("/F2 11 Tf")
    lines.push("50 760 Td")
    lines.push(`(${pdfEscape("FICTIONAL / SANDBOX ONLY - NOT A REAL CONTRACT OR CLIENT FILE")}) Tj`)
    lines.push("/F1 10 Tf")
    lines.push("0 -18 Td")
    lines.push(`(${pdfEscape(page.subtitle || "Synthetic UAT fixture for local Document Center testing.")}) Tj`)
    lines.push("0 -22 Td")
    for (const raw of page.lines) {
      const wrapped = wrapLine(raw, 92)
      for (const line of wrapped) {
        const bold = line.startsWith("## ")
        const text = bold ? line.slice(3) : line
        lines.push(bold ? "/F2 11 Tf" : "/F1 10 Tf")
        lines.push(`(${pdfEscape(text)}) Tj`)
        lines.push("0 -14 Td")
      }
    }
    lines.push("ET")
    const stream = lines.join("\n")
    const contentId = add(`<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream`)
    const pageId = add(
      `<< /Type /Page /Parent PAGES /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${fontId} 0 R /F2 ${fontBoldId} 0 R >> >> >>`,
    )
    pageIds.push(pageId)
  }

  const kids = pageIds.map((id) => `${id} 0 R`).join(" ")
  const pagesId = add(`<< /Type /Pages /Kids [${kids}] /Count ${pageIds.length} >>`)
  const catalogId = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`)

  for (let i = 0; i < objects.length; i++) {
    objects[i] = objects[i].replaceAll("PAGES", `${pagesId} 0 R`)
  }

  let pdf = "%PDF-1.4\n"
  const offsets = [0]
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, "utf8"))
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`
  }
  const xref = Buffer.byteLength(pdf, "utf8")
  pdf += `xref\n0 ${objects.length + 1}\n`
  pdf += "0000000000 65535 f \n"
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(pdf, "utf8")
}

function setPixel(rgb, width, x, y, r, g, b) {
  if (x < 0 || y < 0 || x >= width) return
  const i = (y * width + x) * 3
  if (i < 0 || i + 2 >= rgb.length) return
  rgb[i] = r
  rgb[i + 1] = g
  rgb[i + 2] = b
}

function fillRect(rgb, width, height, x0, y0, x1, y1, r, g, b) {
  const left = Math.max(0, Math.min(x0, x1))
  const right = Math.min(width - 1, Math.max(x0, x1))
  const top = Math.max(0, Math.min(y0, y1))
  const bottom = Math.min(height - 1, Math.max(y0, y1))
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) setPixel(rgb, width, x, y, r, g, b)
  }
}

const FONT_5X7 = {
  " ": [0, 0, 0, 0, 0, 0, 0],
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0e],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  "/": [0x01, 0x02, 0x04, 0x04, 0x08, 0x10, 0x10],
  "-": [0x00, 0x00, 0x00, 0x1f, 0x00, 0x00, 0x00],
}

function drawText(rgb, width, height, text, x, y, scale, r, g, b) {
  let cursor = x
  for (const ch of text.toUpperCase()) {
    const glyph = FONT_5X7[ch] || FONT_5X7["-"]
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row] & (1 << (4 - col))) {
          fillRect(rgb, width, height, cursor + col * scale, y + row * scale, cursor + col * scale + scale - 1, y + row * scale + scale - 1, r, g, b)
        }
      }
    }
    cursor += 6 * scale
  }
}

function encodePng(width, height, rgb) {
  const raw = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y++) {
    const dest = y * (width * 3 + 1)
    raw[dest] = 0
    rgb.copy(raw, dest + 1, y * width * 3, (y + 1) * width * 3)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const chunk = (type, data) => {
    const typeBuf = Buffer.from(type)
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const crcBuf = Buffer.alloc(4)
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])))
    return Buffer.concat([len, typeBuf, data, crcBuf])
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

function encodeJpeg(width, height, rgb) {
  // Baseline grayscale-friendly JPEG using a simple RGB-to-Y and fixed Huffman tables.
  // This is a real JPEG (starts with FF D8 FF), generated locally from fictional pixels.
  const pixels = []
  for (let i = 0; i < rgb.length; i += 3) {
    const y = Math.max(0, Math.min(255, Math.round(0.299 * rgb[i] + 0.587 * rgb[i + 1] + 0.114 * rgb[i + 2])))
    pixels.push(y)
  }

  const zz = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63]
  const qtable = [
    16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99,
  ]

  function dct8(block) {
    const out = new Array(64)
    for (let v = 0; v < 8; v++) {
      for (let u = 0; u < 8; u++) {
        let sum = 0
        for (let y = 0; y < 8; y++) {
          for (let x = 0; x < 8; x++) {
            sum += block[y * 8 + x] * Math.cos(((2 * x + 1) * u * Math.PI) / 16) * Math.cos(((2 * y + 1) * v * Math.PI) / 16)
          }
        }
        const cu = u === 0 ? 1 / Math.SQRT2 : 1
        const cv = v === 0 ? 1 / Math.SQRT2 : 1
        out[v * 8 + u] = 0.25 * cu * cv * sum
      }
    }
    return out
  }

  const dcBits = [0, 0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0]
  const dcVal = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  const acBits = [0, 0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d]
  const acVal = [0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa]

  function buildHuff(bits, vals) {
    const table = {}
    let code = 0
    let k = 0
    for (let i = 1; i <= 16; i++) {
      for (let j = 0; j < bits[i]; j++) {
        table[vals[k]] = { code, len: i }
        k++
        code++
      }
      code <<= 1
    }
    return table
  }

  const dcHuff = buildHuff(dcBits, dcVal)
  const acHuff = buildHuff(acBits, acVal)

  const bytes = []
  let bitBuf = 0
  let bitLen = 0
  const writeBits = (code, len) => {
    bitBuf = (bitBuf << len) | code
    bitLen += len
    while (bitLen >= 8) {
      const b = (bitBuf >> (bitLen - 8)) & 0xff
      bytes.push(b)
      if (b === 0xff) bytes.push(0x00)
      bitLen -= 8
    }
  }
  const category = (value) => {
    let v = Math.abs(value)
    let c = 0
    while (v) {
      c++
      v >>= 1
    }
    return c
  }
  const writeValue = (value, cat) => {
    if (cat === 0) return
    let v = value
    if (v < 0) v = v + (1 << cat) - 1
    writeBits(v, cat)
  }

  let prevDc = 0
  const padW = Math.ceil(width / 8) * 8
  const padH = Math.ceil(height / 8) * 8
  for (let by = 0; by < padH; by += 8) {
    for (let bx = 0; bx < padW; bx += 8) {
      const block = new Array(64)
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const px = Math.min(width - 1, bx + x)
          const py = Math.min(height - 1, by + y)
          block[y * 8 + x] = pixels[py * width + px] - 128
        }
      }
      const dct = dct8(block)
      const quant = dct.map((coef, i) => Math.round(coef / qtable[i]))
      const ordered = zz.map((i) => quant[i])
      const dc = ordered[0]
      const diff = dc - prevDc
      prevDc = dc
      const dcCat = category(diff)
      writeBits(dcHuff[dcCat].code, dcHuff[dcCat].len)
      writeValue(diff, dcCat)
      let zero = 0
      for (let i = 1; i < 64; i++) {
        if (ordered[i] === 0) {
          zero++
          continue
        }
        while (zero > 15) {
          writeBits(acHuff[0xf0].code, acHuff[0xf0].len)
          zero -= 16
        }
        const acCat = category(ordered[i])
        const symbol = (zero << 4) | acCat
        writeBits(acHuff[symbol].code, acHuff[symbol].len)
        writeValue(ordered[i], acCat)
        zero = 0
      }
      if (zero > 0) writeBits(acHuff[0x00].code, acHuff[0x00].len)
    }
  }
  if (bitLen > 0) writeBits(0x7f, 7)

  const parts = []
  const push = (...vals) => parts.push(Buffer.from(vals))
  const push16 = (n) => parts.push(Buffer.from([(n >> 8) & 0xff, n & 0xff]))
  push(0xff, 0xd8)
  push(0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00)
  push(0xff, 0xdb, 0x00, 0x43, 0x00)
  parts.push(Buffer.from(qtable))
  push(0xff, 0xc0, 0x00, 0x0b, 0x08)
  push16(height)
  push16(width)
  push(0x01, 0x01, 0x11, 0x00)
  const dht = (cls, bits, vals) => {
    const len = 2 + 1 + 16 + vals.length
    push(0xff, 0xc4)
    push16(len)
    push((cls << 4) | 0)
    parts.push(Buffer.from(bits.slice(1, 17)))
    parts.push(Buffer.from(vals))
  }
  dht(0, dcBits, dcVal)
  dht(1, acBits, acVal)
  push(0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00)
  parts.push(Buffer.from(bytes))
  push(0xff, 0xd9)
  return Buffer.concat(parts)
}

function zipStore(files) {
  const locals = []
  const centrals = []
  let offset = 0
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8")
    const data = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data, "utf8")
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(0, 8)
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    const localFull = Buffer.concat([local, name, data])
    locals.push(localFull)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0, 8)
    central.writeUInt16LE(0, 10)
    central.writeUInt16LE(0, 12)
    central.writeUInt16LE(0, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centrals.push(Buffer.concat([central, name]))
    offset += localFull.length
  }
  const centralDir = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(centralDir.length, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20)
  return Buffer.concat([...locals, centralDir, end])
}

function xmlEscape(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

function buildDocx(paragraphs) {
  const body = paragraphs
    .map((p) => `<w:p><w:r><w:t xml:space="preserve">${xmlEscape(p)}</w:t></w:r></w:p>`)
    .join("")
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${body}
    <w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>`
  return zipStore([
    {
      name: "[Content_Types].xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
    },
    {
      name: "_rels/.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
    },
    {
      name: "word/_rels/document.xml.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`,
    },
    { name: "word/document.xml", data: documentXml },
  ])
}

function contractPages({ revised = false, conflicting = false, missing = false } = {}) {
  const closing = revised ? "12 March 2027" : conflicting ? "05 January 2027" : "26 February 2027"
  const inspection = conflicting ? "20 February 2027" : "29 January 2027"
  const financing = conflicting ? "01 February 2027" : "12 February 2027"
  const price = missing ? "[PURCHASE PRICE LEFT BLANK]" : "$247,500.00"
  const buyer = missing ? "[BUYER NAME MISSING]" : "Harper Quinn"
  const earnest = missing ? "[EARNEST MONEY MISSING]" : "$5,000.00"
  const seller = "Ellis Navarro"
  const address = "418 Willow Creek Court, Sampleton, PA 19000"
  const title = revised
    ? "FICTIONAL RESIDENTIAL PURCHASE CONTRACT - REVISED VERSION 2"
    : conflicting
      ? "FICTIONAL RESIDENTIAL PURCHASE CONTRACT - CONFLICTING DATES"
      : missing
        ? "FICTIONAL RESIDENTIAL PURCHASE CONTRACT - MISSING INFORMATION"
        : "FICTIONAL RESIDENTIAL PURCHASE CONTRACT - VERSION 1"

  return [
    {
      subtitle: title,
      lines: [
        `## ${title}`,
        "This packet is invented for sandbox UAT. Names, addresses, prices, and dates are fake.",
        "Do not treat this file as a real offer, disclosure, or client record.",
        "",
        "## 1. Parties",
        `Buyer: ${buyer}`,
        `Seller: ${seller}`,
        "Buyer mailing address: 12 Example Mailbox Lane, Sampleton, PA 19000",
        "Seller mailing address: 418 Willow Creek Court, Sampleton, PA 19000",
        "",
        "## 2. Property",
        `Street address: ${address}`,
        "Legal description (fictional): Lot 18, Block C, Willow Creek Sandbox Subdivision",
        "Parcel ID (fictional): SBX-WC-00418",
        "Property type: Single-family detached house, fictional listing photo only",
        "",
        "## 3. Price and deposit",
        `Purchase price: ${price}`,
        `Earnest money: ${earnest}`,
        "Earnest money holder: Sampleton Sandbox Title Co. (fictional)",
        "Deposit due: within 3 business days after acceptance",
        "",
        "## 4. Dates",
        "Contract / offer date: 12 January 2027",
        "Acceptance deadline: 15 January 2027, 5:00 p.m. Eastern",
        `Inspection contingency deadline: ${inspection}`,
        `Financing contingency deadline: ${financing}`,
        `Closing / settlement date: ${closing}`,
        revised ? "Revision note: closing date changed from 26 February 2027 to 12 March 2027." : "Closing date in version 1: 26 February 2027",
        conflicting ? "DATE CONFLICT: closing date 05 January 2027 is earlier than the 12 January 2027 contract date." : "Date sequence is internally consistent in this version.",
        conflicting ? "DATE CONFLICT: inspection deadline 20 February 2027 is after the listed closing date." : "Inspection occurs before closing in this version.",
        "",
        "## 5. Contingencies",
        "Inspection contingency: Buyer may cancel if a licensed inspection reports material defects.",
        "Financing contingency: Buyer will seek a fictional conventional loan of $198,000.00.",
        "Appraisal contingency: Contract may be cancelled if appraisal is below purchase price.",
        "Title contingency: Seller will convey marketable title, subject to standard fictional exceptions.",
        missing ? "MISSING: financing amount, lender name, and title company contact are omitted." : "Lender (fictional): North Sample Credit Union",
        "",
        "## 6. Referenced disclosures",
        "Seller Property Disclosure SPD-SBX-418, dated 08 January 2027",
        "Lead-Based Paint Disclosure LBP-SBX-418, dated 08 January 2027 (house year built listed as 1998, fictional)",
        "HOA / community notice HOA-SBX-NONE, stating no association dues",
        "Flood zone statement FLD-SBX-X, fictional Zone X",
        missing ? "MISSING: the referenced Seller Property Disclosure is listed but not attached." : "Attachments listed above are fictional references for extraction tests.",
      ],
    },
    {
      subtitle: `${title} - signatures`,
      lines: [
        "## 7. Occupancy and inclusions",
        "Included: refrigerator, range, dishwasher, washer, dryer. All fictional.",
        "Excluded: seller's patio furniture.",
        "Possession: at closing, vacant.",
        "",
        "## 8. Signatures",
        "Buyer signature: ______________________________    Date: ______________",
        `Printed buyer name: ${buyer}`,
        "Seller signature: _____________________________    Date: ______________",
        `Printed seller name: ${seller}`,
        missing ? "MISSING: signature dates and witness lines are blank." : "Witness / notary: optional for this fictional sandbox form.",
        "",
        "## 9. Sandbox notice",
        "FICTIONAL / SANDBOX ONLY. Not for recording, lending, or client delivery.",
        "Generated for Document Center UAT and later Contract Intelligence tests.",
        revised ? "This revised PDF is the replacement file for Upload new version after revision." : "Use the revised PDF when a new version is requested.",
      ],
    },
  ]
}

function buildPropertyRgb(width, height) {
  const rgb = Buffer.alloc(width * height * 3)
  fillRect(rgb, width, height, 0, 0, width - 1, height - 1, 135, 196, 235)
  fillRect(rgb, width, height, 0, Math.floor(height * 0.62), width - 1, height - 1, 76, 140, 74)
  fillRect(rgb, width, height, Math.floor(width * 0.22), Math.floor(height * 0.38), Math.floor(width * 0.78), Math.floor(height * 0.78), 214, 196, 164)
  // roof
  const roofTop = Math.floor(height * 0.22)
  const roofBase = Math.floor(height * 0.40)
  const left = Math.floor(width * 0.18)
  const right = Math.floor(width * 0.82)
  const mid = Math.floor(width * 0.50)
  for (let y = roofTop; y <= roofBase; y++) {
    const t = (y - roofTop) / (roofBase - roofTop)
    const x0 = Math.round(mid - (mid - left) * t)
    const x1 = Math.round(mid + (right - mid) * t)
    fillRect(rgb, width, height, x0, y, x1, y, 122, 48, 48)
  }
  fillRect(rgb, width, height, Math.floor(width * 0.46), Math.floor(height * 0.56), Math.floor(width * 0.54), Math.floor(height * 0.78), 92, 58, 32)
  fillRect(rgb, width, height, Math.floor(width * 0.28), Math.floor(height * 0.46), Math.floor(width * 0.38), Math.floor(height * 0.58), 176, 214, 230)
  fillRect(rgb, width, height, Math.floor(width * 0.62), Math.floor(height * 0.46), Math.floor(width * 0.72), Math.floor(height * 0.58), 176, 214, 230)
  fillRect(rgb, width, height, 0, 0, width - 1, 36, 160, 24, 24)
  drawText(rgb, width, height, "FICTIONAL / SANDBOX ONLY", 12, 10, 2, 255, 255, 255)
  fillRect(rgb, width, height, 0, height - 40, width - 1, height - 1, 32, 32, 32)
  drawText(rgb, width, height, "FAKE PROPERTY PHOTO", 12, height - 30, 2, 255, 255, 255)
  return rgb
}

function buildScanRgb(width, height) {
  const rgb = Buffer.alloc(width * height * 3)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const noise = ((x * 17 + y * 31) % 13) - 6
      const paper = 232 + noise
      setPixel(rgb, width, x, y, paper, paper - 2, paper - 8)
    }
  }
  for (let y = 70; y < height - 40; y += 18) {
    fillRect(rgb, width, height, 36, y, width - 36, y + 2, 170, 170, 170)
  }
  fillRect(rgb, width, height, 40, 24, width - 40, 52, 150, 30, 30)
  drawText(rgb, width, height, "FICTIONAL SCAN", 52, 30, 2, 255, 255, 255)
  drawText(rgb, width, height, "OCR REQUIRED", 52, height - 36, 2, 80, 80, 80)
  // faint stamp block, still no PDF text operators
  fillRect(rgb, width, height, width - 150, 80, width - 40, 140, 190, 80, 80)
  return rgb
}

function buildScannedPdf(jpeg, width, height) {
  const objects = []
  const add = (body) => {
    objects.push(body)
    return objects.length
  }
  const imageId = add({
    dict: `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`,
    stream: jpeg,
  })
  const content = `q\n${width} 0 0 ${height} 0 0 cm\n/Im0 Do\nQ`
  const contentId = add(`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`)
  const pageId = add(`<< /Type /Page /Parent PAGES /MediaBox [0 0 ${width} ${height}] /Contents ${contentId} 0 R /Resources << /XObject << /Im0 ${imageId} 0 R >> >> >>`)
  const pagesId = add(`<< /Type /Pages /Kids [${pageId} 0 R] /Count 1 >>`)
  const catalogId = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`)
  objects[pageId - 1] = objects[pageId - 1].replace("PAGES", `${pagesId} 0 R`)

  const chunks = [Buffer.from("%PDF-1.4\n", "utf8")]
  const offsets = [0]
  let size = chunks[0].length
  for (let i = 0; i < objects.length; i++) {
    offsets.push(size)
    const obj = objects[i]
    let buf
    if (typeof obj === "string") {
      buf = Buffer.from(`${i + 1} 0 obj\n${obj}\nendobj\n`, "utf8")
    } else {
      buf = Buffer.concat([
        Buffer.from(`${i + 1} 0 obj\n${obj.dict}\nstream\n`, "utf8"),
        obj.stream,
        Buffer.from("\nendstream\nendobj\n", "utf8"),
      ])
    }
    chunks.push(buf)
    size += buf.length
  }
  const xref = size
  let xrefStr = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= objects.length; i++) xrefStr += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`
  xrefStr += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  chunks.push(Buffer.from(xrefStr, "utf8"))
  return Buffer.concat(chunks)
}

function write(rel, data) {
  const full = path.join(ROOT, rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, data)
  return full
}

const primaryName = "FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek.pdf"
const primaryPdf = buildTextPdf(contractPages())
write(primaryName, primaryPdf)
write(path.join("duplicate-filename", primaryName), primaryPdf)
write("FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek_REVISED_v2.pdf", buildTextPdf(contractPages({ revised: true })))
write("FICTIONAL_SANDBOX_ONLY_Contract_Conflicting_Dates.pdf", buildTextPdf(contractPages({ conflicting: true })))
write("FICTIONAL_SANDBOX_ONLY_Contract_Missing_Information.pdf", buildTextPdf(contractPages({ missing: true })))

write(
  "FICTIONAL_SANDBOX_ONLY_Seller_Disclosure.docx",
  buildDocx([
    "FICTIONAL / SANDBOX ONLY — NOT A REAL DISCLOSURE",
    "Seller Property Disclosure SPD-SBX-418",
    "Property: 418 Willow Creek Court, Sampleton, PA 19000",
    "Seller: Ellis Navarro",
    "Buyer: Harper Quinn",
    "This DOCX is a fictional disclosure for Document Center upload and download-path testing.",
    "Known fictional items: roof replaced in 2019; water heater replaced in 2022; no HOA.",
    "Referenced purchase contract: FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek.pdf",
    "Signature: ______________________  Date: ______________",
    "Do not upload real client disclosures. This file is synthetic sandbox data.",
  ]),
)

const photoW = 640
const photoH = 420
const photoRgb = buildPropertyRgb(photoW, photoH)
write("FICTIONAL_SANDBOX_ONLY_Property_Photo_Willow_Creek.png", encodePng(photoW, photoH, photoRgb))
write("FICTIONAL_SANDBOX_ONLY_Property_Photo_Willow_Creek.jpg", encodeJpeg(photoW, photoH, photoRgb))

const scanW = 500
const scanH = 650
const scanRgb = buildScanRgb(scanW, scanH)
const scanJpeg = encodeJpeg(scanW, scanH, scanRgb)
write("FICTIONAL_SANDBOX_ONLY_Scanned_Contract_OCR_Required.pdf", buildScannedPdf(scanJpeg, scanW, scanH))

write(
  "unsupported-notes.txt",
  "FICTIONAL / SANDBOX ONLY\nThis .txt file is for Document Center rejection testing.\nDeal-document upload should reject unsupported .txt files.\nDo not use this as a real SOP or client note.\n",
)
write(
  "unsupported-fake-program.exe",
  "FICTIONAL / SANDBOX ONLY\nThis is a text file renamed to .exe for rejection testing.\nIt is not a program and contains no executable payload.\nDocument Center should reject the .exe extension.\n",
)
write("empty-upload-placeholder.pdf", Buffer.alloc(0))

console.log("Generated fictional UAT fixtures in", ROOT)
