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

function safeCodePoint(cp: number, fallback: string): string {
  return Number.isInteger(cp) && cp >= 0 && cp <= 0x10ffff
    ? String.fromCodePoint(cp)
    : fallback
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (m, h) => safeCodePoint(parseInt(h, 16), m))
    .replace(/&#(\d+);/g, (m, d) => safeCodePoint(Number(d), m))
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
    const uncompSize = buf.readUInt32LE(cdOffset + 24)
    const nameLen = buf.readUInt16LE(cdOffset + 28)
    const extraLen = buf.readUInt16LE(cdOffset + 30)
    const commentLen = buf.readUInt16LE(cdOffset + 32)
    const localOffset = buf.readUInt32LE(cdOffset + 42)
    if (cdOffset + 46 + nameLen + extraLen + commentLen > buf.length) return null
    const name = buf.subarray(cdOffset + 46, cdOffset + 46 + nameLen).toString("utf8")
    cdOffset += 46 + nameLen + extraLen + commentLen

    if (name !== target) continue
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) return null
    const localNameLen = buf.readUInt16LE(localOffset + 26)
    const localExtraLen = buf.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + localNameLen + localExtraLen
    if (dataStart > buf.length || compSize > buf.length - dataStart) return null
    if (compSize > MAX_UNZIP_BYTES || uncompSize > MAX_UNZIP_BYTES) return null
    const data = buf.subarray(dataStart, dataStart + compSize)
    if (method === 0) return data.toString("utf8")
    if (method === 8) {
      try {
        return inflateRawSync(data, { maxOutputLength: MAX_UNZIP_BYTES }).toString("utf8")
      } catch {
        return null
      }
    }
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

function extractDirectElements(xml: string, targetTag: "tr" | "tc"): string[] {
  const out: string[] = []
  let tblDepth = 0
  let targetDepth = 0
  let start = 0
  const re =
    targetTag === "tr"
      ? /<(\/?)w:(tbl|tr)(?=[\s/>])([^>]*)>/g
      : /<(\/?)w:(tbl|tc)(?=[\s/>])([^>]*)>/g
  for (const m of xml.matchAll(re)) {
    const isClose = m[1] === "/"
    const tag = m[2]
    const isSelfClose = !isClose && m[3].trimEnd().endsWith("/")
    if (isSelfClose) continue
    if (tag === "tbl") {
      tblDepth += isClose ? -1 : 1
      if (tblDepth < 0) tblDepth = 0
      continue
    }
    if (tblDepth > 0) continue
    if (!isClose) {
      if (targetDepth === 0) start = m.index! + m[0].length
      targetDepth++
    } else if (targetDepth > 0) {
      targetDepth--
      if (targetDepth === 0) {
        out.push(xml.slice(start, m.index!))
      }
    }
  }
  return out
}

function cellsOf(rowXml: string): string[] {
  return extractDirectElements(rowXml, "tc").map((cellXml) =>
    textOf(cellXml).replace(/\s+/g, " ").trim()
  )
}

function rowsOf(tblXml: string): string[][] {
  const rows: string[][] = []
  for (const rowXml of extractDirectElements(tblXml, "tr")) {
    const cells = cellsOf(rowXml)
    if (cells.some(Boolean)) rows.push(cells)
  }
  return rows
}

function extractTopLevelBlocks(body: string): { tag: "p" | "tbl"; content: string }[] {
  const out: { tag: "p" | "tbl"; content: string }[] = []
  let activeTag: "p" | "tbl" | null = null
  let depth = 0
  let start = 0
  for (const m of body.matchAll(/<(\/?)w:(p|tbl)(?=[\s/>])([^>]*)>/g)) {
    const isClose = m[1] === "/"
    const tag = m[2] as "p" | "tbl"
    const isSelfClose = !isClose && m[3].trimEnd().endsWith("/")
    if (activeTag === null) {
      if (!isClose && !isSelfClose) {
        activeTag = tag
        depth = 1
        start = m.index! + m[0].length
      }
    } else if (tag === activeTag && !isSelfClose) {
      if (!isClose) {
        depth++
      } else {
        depth--
        if (depth === 0) {
          out.push({ tag: activeTag, content: body.slice(start, m.index!) })
          activeTag = null
        }
      }
    }
  }
  return out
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
  for (const block of extractTopLevelBlocks(body)) {
    if (block.tag === "p") {
      const t = textOf(block.content)
      if (t) paragraphs.push(t)
    } else {
      const rows = rowsOf(block.content)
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
