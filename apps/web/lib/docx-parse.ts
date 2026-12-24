/**
 * DOCX 标准原件的确定性表格解析（零外部依赖，服务端）。
 *
 * 与考察报告的 mammoth.extractRawText 不同：标准文件要保住「牌号 × 元素」的
 * 行列对应，拍平文本会丢列。这里直接读 docx（zip）里的 word/document.xml，
 * 按 <w:tbl>/<w:tr>/<w:tc> 逐行还原成与库内一致的表格 DSL（表N% + 表头 + 数据行）。
 *
 * 解析是确定性的，不调用大模型；原件有 4 张表、3 种列头时各表独立成块，
 * 不经过模板对齐（applyTemplateAlignment 默认只认第一张表，会破坏多表结构）。
 */
import { inflateRawSync } from "node:zlib"

import { classifyCategory } from "./standards-upload"

const XML_NAME = "word/document.xml"
const MAX_UNZIP_BYTES = 20 * 1024 * 1024

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
}

/** 从 zip 中按名称取一个条目（仅支持 store=0 / deflate=8）。 */
export function readZipEntry(buf: Buffer, target: string): string | null {
  // 从尾部找 End of Central Directory (0x06054b50)，comment 最长 65535
  let eocd = -1
  const min = Math.max(0, buf.length - 65557)
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) return null

  const entryCount = buf.readUInt16LE(eocd + 10)
  let cdOffset = buf.readUInt32LE(eocd + 16)
  for (let n = 0; n < entryCount; n++) {
    if (cdOffset + 46 > buf.length || buf.readUInt32LE(cdOffset) !== 0x02014b50) return null
    const method = buf.readUInt16LE(cdOffset + 10)
    const compSize = buf.readUInt32LE(cdOffset + 20)
    const nameLen = buf.readUInt16LE(cdOffset + 28)
    const extraLen = buf.readUInt16LE(cdOffset + 30)
    const commentLen = buf.readUInt16LE(cdOffset + 32)
    const localOffset = buf.readUInt32LE(cdOffset + 42)
    const name = buf.subarray(cdOffset + 46, cdOffset + 46 + nameLen).toString("utf8")
    cdOffset += 46 + nameLen + extraLen + commentLen

    if (name !== target) continue
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) return null
    const localNameLen = buf.readUInt16LE(localOffset + 26)
    const localExtraLen = buf.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + localNameLen + localExtraLen
    const data = buf.subarray(dataStart, dataStart + compSize)
    if (data.length > MAX_UNZIP_BYTES) return null
    if (method === 0) return data.toString("utf8")
    if (method === 8) return inflateRawSync(data).toString("utf8")
    return null
  }
  return null
}

function textOf(xml: string): string {
  const parts: string[] = []
  for (const m of xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)) {
    parts.push(decodeXmlEntities(m[1]))
  }
  return parts.join("").trim()
}

function cellsOf(rowXml: string): string[] {
  const cells: string[] = []
  for (const m of rowXml.matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g)) {
    cells.push(textOf(m[1]).replace(/\s+/g, " ").trim())
  }
  return cells
}

function rowsOf(tblXml: string): string[][] {
  const rows: string[][] = []
  for (const m of tblXml.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g)) {
    const cells = cellsOf(m[1])
    if (cells.some(Boolean)) rows.push(cells)
  }
  return rows
}

function normalizeCell(v: string): string {
  const t = v.trim().replace(/--/g, "—").replace(/\s+/g, " ")
  return t || "—"
}

function tableBlock(caption: string, rows: string[][]): string {
  const header = rows[0].map(normalizeCell)
  const lines = [`${caption}%`, header.join(" ")]
  for (const row of rows.slice(1)) {
    const cells = header.map((_, i) => normalizeCell(row[i] ?? ""))
    lines.push(cells.join(" "))
  }
  return lines.join("\n")
}

export type DocxStandardFields = {
  standard_no: string
  material_name: string
  category: string
  replaces: string
  applicable_scope: string
  remark: string
  chem_composition: string
  dimension: string
  raw: string
}

/** 解析 docx 原件为标准记录字段；无法取出表格或标准号时返回 null。 */
export function parseDocxStandard(buf: Buffer): DocxStandardFields | null {
  const xml = readZipEntry(buf, XML_NAME)
  if (!xml) return null

  const bodyMatch = /<w:body\b[^>]*>([\s\S]*)<\/w:body>/.exec(xml)
  const body = bodyMatch ? bodyMatch[1] : xml
  const paragraphs: string[] = []
  const tables: string[][][] = []
  for (const m of body.matchAll(/<w:(p|tbl)\b[^>]*>([\s\S]*?)<\/w:\1>/g)) {
    if (m[1] === "p") {
      const t = textOf(m[2])
      if (t) paragraphs.push(t)
    } else {
      const rows = rowsOf(m[2])
      if (rows.length > 1) tables.push(rows)
    }
  }

  const standardNo =
    paragraphs.find((p) => /^Q\s*\/\s*DGS\s*B\s*\d{3,4}-\d{4}[A-Z]?$/i.test(p))?.trim() ||
    paragraphs.find((p) => /^[A-Z][A-Z0-9/\s.-]*\d{4}[A-Z]?$/.test(p))?.trim() ||
    ""
  const replaces = paragraphs.find((p) => /^代替\s+/.test(p))?.replace(/^代替\s+/, "").trim() || ""
  const scope = paragraphs.find((p) => /^本标准适用于/.test(p))?.trim() || ""
  const refs = paragraphs.filter((p) => /^规范性引用文件/.test(p) || /^GB\s+\d/.test(p))
  const notes = paragraphs.filter((p) => /^注[：:]/.test(p))
  const materialName =
    paragraphs.find((p, i) => {
      if (i < 2 || p.length > 40) return false
      if (/^(本标准|规范性引用|技术要求|代替|Q\s*\/|GB\s|\d+\s|注[：:])/.test(p)) return false
      return true
    })?.trim() || ""

  const chemBlocks: string[] = []
  const dimLines: string[] = []
  for (const rows of tables) {
    const header = rows[0].map((c) => c.replace(/\s+/g, ""))
    if (header.includes("牌号") && header.length >= 2) {
      chemBlocks.push(tableBlock(`表${chemBlocks.length + 1}`, rows))
    } else if (header.includes("公称直径") && header.includes("允许偏差")) {
      for (const row of rows.slice(1)) dimLines.push(`${row[0] ?? ""} ${row[1] ?? ""}`.trim())
    }
  }
  if (!standardNo || !chemBlocks.length) return null

  const remark = [...refs, ...notes].join("\n").trim()
  return {
    standard_no: standardNo,
    material_name: materialName,
    category: classifyCategory(materialName, `${standardNo} ${scope} ${remark}`),
    replaces,
    applicable_scope: scope,
    remark,
    chem_composition: chemBlocks.join("\n"),
    dimension: dimLines.join("\n"),
    raw: JSON.stringify({ method: "docx", tables: tables.length, paragraphs: paragraphs.length }),
  }
}
