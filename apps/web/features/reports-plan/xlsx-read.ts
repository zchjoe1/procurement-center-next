/**
 * 无依赖的最小 xlsx 读取（Node 内置 zlib，仅服务端用）。
 *
 * 只做计划上传需要的部分：按工作表名读取单元格文本/数值，支持
 * - zip：读 central directory，store / deflate（inflateRawSync），不落盘解压；
 *   校验条目名（拒绝 .. / 绝对路径）、条目数与解压后总大小，防 zip 炸弹；
 * - xlsx：workbook.xml + rels 找工作表；sharedStrings（多段富文本 <r><t>）、
 *   inlineStr、数值、公式缓存值（<f> 后面的 <v>）。
 *
 * 不支持的复杂类型（日期格式化、布尔、错误值）按原始文本读取；xlsx 之外的
 * .xls / 损坏文件直接抛出中文错误，由 API 转成 400。
 */
import { inflateRawSync } from "node:zlib"

const MAX_ENTRIES = 4096
const MAX_ENTRY_BYTES = 80 * 1024 * 1024
const MAX_TOTAL_BYTES = 160 * 1024 * 1024
const MAX_ROWS = 20000
const MAX_COLS = 256

export class XlsxReadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "XlsxReadError"
  }
}

type ZipEntry = {
  name: string
  method: number
  compressedSize: number
  uncompressedSize: number
  localHeaderOffset: number
}

function readU16(buf: Buffer, offset: number) {
  return buf.readUInt16LE(offset)
}
function readU32(buf: Buffer, offset: number) {
  return buf.readUInt32LE(offset)
}

function decodeName(bytes: Buffer) {
  // 条目名绝大多数是 ASCII；UTF-8 解码失败时仍按 UTF-8 替换字符处理，避免崩。
  return bytes.toString("utf8")
}

function assertSafeEntryName(name: string) {
  if (!name) return
  if (name.startsWith("/") || name.startsWith("\\")) {
    throw new XlsxReadError("xlsx 内部路径不合法")
  }
  if (name.includes("\0")) throw new XlsxReadError("xlsx 内部路径不合法")
  const parts = name.replace(/\\/g, "/").split("/")
  if (parts.some((part) => part === "..")) {
    throw new XlsxReadError("xlsx 内部路径不合法")
  }
}

function parseZipEntries(buf: Buffer): Map<string, ZipEntry> {
  // 兼容 .xls（OLE2 复合文档）给出更明确的提示
  if (buf.length >= 4 && buf.readUInt32BE(0) === 0xd0cf11e0) {
    throw new XlsxReadError("仅支持 .xlsx 文件，请将 .xls 另存为 .xlsx 后再上传")
  }
  if (buf.length < 22) throw new XlsxReadError("文件不是有效的 xlsx（文件过短）")
  let eocd = -1
  const searchStart = Math.max(0, buf.length - 22 - 0xffff)
  for (let i = buf.length - 22; i >= searchStart; i--) {
    if (readU32(buf, i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new XlsxReadError("文件不是有效的 xlsx（缺少 zip 目录）")

  const entryCount = readU16(buf, eocd + 10)
  const cdOffset = readU32(buf, eocd + 16)
  if (entryCount > MAX_ENTRIES) throw new XlsxReadError("xlsx 文件条目过多，已拒绝")
  if (cdOffset >= buf.length) throw new XlsxReadError("文件不是有效的 xlsx（目录偏移异常）")

  const entries = new Map<string, ZipEntry>()
  let p = cdOffset
  let totalUncompressed = 0
  for (let i = 0; i < entryCount; i++) {
    if (p + 46 > buf.length || readU32(buf, p) !== 0x02014b50) {
      throw new XlsxReadError("文件不是有效的 xlsx（zip 目录损坏）")
    }
    const method = readU16(buf, p + 10)
    const compressedSize = readU32(buf, p + 20)
    const uncompressedSize = readU32(buf, p + 24)
    const nameLen = readU16(buf, p + 28)
    const extraLen = readU16(buf, p + 30)
    const commentLen = readU16(buf, p + 32)
    const localHeaderOffset = readU32(buf, p + 42)
    if (p + 46 + nameLen > buf.length) {
      throw new XlsxReadError("文件不是有效的 xlsx（条目名越界）")
    }
    const name = decodeName(buf.subarray(p + 46, p + 46 + nameLen))
    assertSafeEntryName(name)
    if (method !== 0 && method !== 8) {
      throw new XlsxReadError("xlsx 使用了不支持的 zip 压缩方式")
    }
    if (uncompressedSize > MAX_ENTRY_BYTES) {
      throw new XlsxReadError("xlsx 内部文件过大，已拒绝")
    }
    totalUncompressed += uncompressedSize
    if (totalUncompressed > MAX_TOTAL_BYTES) {
      throw new XlsxReadError("xlsx 解压后体积过大，已拒绝")
    }
    if (localHeaderOffset + 30 > buf.length) {
      throw new XlsxReadError("文件不是有效的 xlsx（条目偏移异常）")
    }
    entries.set(name, {
      name,
      method,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    })
    p += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

function readZipEntry(buf: Buffer, entry: ZipEntry): Buffer {
  const { localHeaderOffset, method, compressedSize, uncompressedSize } = entry
  if (readU32(buf, localHeaderOffset) !== 0x04034b50) {
    throw new XlsxReadError("文件不是有效的 xlsx（条目头损坏）")
  }
  const nameLen = readU16(buf, localHeaderOffset + 26)
  const extraLen = readU16(buf, localHeaderOffset + 28)
  const dataStart = localHeaderOffset + 30 + nameLen + extraLen
  const dataEnd = dataStart + compressedSize
  if (dataStart < 0 || dataEnd > buf.length) {
    throw new XlsxReadError("文件不是有效的 xlsx（条目数据越界）")
  }
  const raw = buf.subarray(dataStart, dataEnd)
  if (method === 0) {
    if (raw.length > MAX_ENTRY_BYTES) {
      throw new XlsxReadError("xlsx 内部文件过大，已拒绝")
    }
    return Buffer.from(raw)
  }
  try {
    const out = inflateRawSync(raw, {
      maxOutputLength: MAX_ENTRY_BYTES,
    })
    if (uncompressedSize > 0 && out.length !== uncompressedSize) {
      throw new XlsxReadError("文件不是有效的 xlsx（解压大小不一致）")
    }
    return Buffer.from(out)
  } catch (error) {
    if (error instanceof XlsxReadError) throw error
    throw new XlsxReadError("文件不是有效的 xlsx（解压失败）")
  }
}

function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, entity: string) => {
    if (entity === "amp") return "&"
    if (entity === "lt") return "<"
    if (entity === "gt") return ">"
    if (entity === "quot") return '"'
    if (entity === "apos") return "'"
    if (entity.startsWith("#x")) {
      const code = Number.parseInt(entity.slice(2), 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ""
    }
    if (entity.startsWith("#")) {
      const code = Number.parseInt(entity.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ""
    }
    return ""
  })
}

function attr(tag: string, name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const match = tag.match(new RegExp(`(?:^|\\s)${escaped}\\s*=\\s*("([^"]*)"|'([^']*)')`))
  if (!match) return null
  return decodeXml(match[2] ?? match[3] ?? "")
}

/** XML 里所有 <t> 文本拼接（sharedStrings 的富文本多段 / inlineStr）。 */
function collectText(xml: string): string {
  let out = ""
  const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(xml))) out += decodeXml(m[1])
  // 自闭合 <t/> 没有文本，忽略即可
  return out
}

function parseSharedStrings(xml: string): string[] {
  const result: string[] = []
  const siRe = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g
  let m: RegExpExecArray | null
  while ((m = siRe.exec(xml))) result.push(collectText(m[1]))
  return result
}

function columnIndexFromRef(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, "").toUpperCase()
  if (!letters || letters.length > 3) return -1
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

function parseSheetXml(
  xml: string,
  sharedStrings: string[]
): (string | number | null)[][] {
  const rows: (string | number | null)[][] = []
  const rowRe = /<row\b([^>]*)>([\s\S]*?)<\/row>/g
  let rowMatch: RegExpExecArray | null
  while ((rowMatch = rowRe.exec(xml))) {
    const rowAttrs = rowMatch[1]
    const rowRef = attr(` ${rowAttrs}`, "r")
    const rowNumber = rowRef ? Number.parseInt(rowRef, 10) : rows.length + 1
    if (!Number.isFinite(rowNumber) || rowNumber < 1) continue
    if (rowNumber > MAX_ROWS) throw new XlsxReadError("工作表行数过多，已拒绝")
    const rowArr: (string | number | null)[] = []
    let nextCol = 0
    const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g
    let cellMatch: RegExpExecArray | null
    while ((cellMatch = cellRe.exec(rowMatch[2]))) {
      const attrs = ` ${cellMatch[1]}`
      const inner = cellMatch[2] ?? ""
      const ref = attr(attrs, "r")
      let col = ref ? columnIndexFromRef(ref) : nextCol
      if (col < 0) col = nextCol
      if (col > MAX_COLS) throw new XlsxReadError("工作表列数过多，已拒绝")
      nextCol = col + 1
      const type = attr(attrs, "t") ?? ""
      let value: string | number | null = null
      if (type === "s") {
        const v = inner.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)
        const idx = v ? Number.parseInt(decodeXml(v[1]).trim(), 10) : -1
        value = Number.isInteger(idx) && idx >= 0 ? (sharedStrings[idx] ?? "") : ""
      } else if (type === "inlineStr") {
        const is = inner.match(/<is(?:\s[^>]*)?>([\s\S]*?)<\/is>/)
        value = is ? collectText(is[1]) : ""
      } else if (type === "str") {
        const v = inner.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)
        value = v ? decodeXml(v[1]) : ""
      } else if (type === "b") {
        const v = inner.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)
        value = v ? (decodeXml(v[1]).trim() === "1" ? 1 : 0) : ""
      } else {
        // 数值、公式缓存值：取 <v>；没有缓存值时按空处理
        const v = inner.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)
        if (v) {
          const raw = decodeXml(v[1]).trim()
          const num = Number(raw)
          value = raw !== "" && Number.isFinite(num) ? num : raw
        } else {
          // 纯字符串公式结果可能只有 <f> 没有 t；退回空
          value = ""
        }
      }
      if (value !== null && value !== "") rowArr[col] = value
    }
    if (rowArr.length) rows[rowNumber - 1] = rowArr
  }
  // 补齐空行，方便按索引读取
  for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = []
  return rows
}

function sheetPathFromRels(relsXml: string, rid: string): string | null {
  const relRe = /<Relationship\b([^>]*?)\/?>(?:<\/Relationship>)?/g
  let m: RegExpExecArray | null
  while ((m = relRe.exec(relsXml))) {
    const attrs = ` ${m[1]}`
    if (attr(attrs, "Id") !== rid) continue
    const target = attr(attrs, "Target")
    if (!target) return null
    const normalized = target.replace(/^\/+/, "")
    const parts = normalized.split("/")
    if (parts.some((part) => part === "..")) {
      throw new XlsxReadError("xlsx 内部路径不合法")
    }
    return normalized.startsWith("xl/") ? normalized : `xl/${normalized}`
  }
  return null
}

export function listXlsxSheetNames(bytes: Uint8Array): string[] {
  const buf = Buffer.from(bytes)
  const entries = parseZipEntries(buf)
  const wbEntry = entries.get("xl/workbook.xml")
  if (!wbEntry) throw new XlsxReadError("文件不是有效的 xlsx（缺少 workbook.xml）")
  const wbXml = readZipEntry(buf, wbEntry).toString("utf8")
  const names: string[] = []
  const sheetRe = /<sheet\b([^>]*?)\/?>(?:<\/sheet>)?/g
  let m: RegExpExecArray | null
  while ((m = sheetRe.exec(wbXml))) {
    const name = attr(` ${m[1]}`, "name")
    if (name != null) names.push(name)
  }
  return names
}

function locateSheetXml(bytes: Uint8Array, sheetName: string) {
  const buf = Buffer.from(bytes)
  const entries = parseZipEntries(buf)
  const wbEntry = entries.get("xl/workbook.xml")
  if (!wbEntry) throw new XlsxReadError("文件不是有效的 xlsx（缺少 workbook.xml）")
  const wbXml = readZipEntry(buf, wbEntry).toString("utf8")
  const relsEntry = entries.get("xl/_rels/workbook.xml.rels")
  if (!relsEntry) throw new XlsxReadError("文件不是有效的 xlsx（缺少关系文件）")
  const relsXml = readZipEntry(buf, relsEntry).toString("utf8")

  const want = sheetName.trim()
  let targetPath: string | null = null
  const sheetRe = /<sheet\b([^>]*?)\/?>(?:<\/sheet>)?/g
  let m: RegExpExecArray | null
  while ((m = sheetRe.exec(wbXml))) {
    const attrs = ` ${m[1]}`
    const name = attr(attrs, "name")
    if (name == null || name.trim() !== want) continue
    const rid = attr(attrs, "r:id")
    if (!rid) continue
    // 同名工作表（trim 后）优先取第一个可见的；这里拿到第一个匹配项即可，
    // 真实文件里隐藏表名称带后缀，不会与目标重名。
    targetPath = sheetPathFromRels(relsXml, rid)
    if (targetPath) break
  }
  if (!targetPath) throw new XlsxReadError(`xlsx 中没有找到「${want}」工作表`)
  const sheetEntry = entries.get(targetPath)
  if (!sheetEntry) throw new XlsxReadError(`xlsx 中缺少工作表文件「${want}」`)
  return { buf, entries, sheetXml: readZipEntry(buf, sheetEntry).toString("utf8") }
}

/** 读取指定工作表的原始 XML（测试核对公式用；工作表名 trim 后比较）。 */
export function readXlsxSheetXml(bytes: Uint8Array, sheetName: string): string {
  return locateSheetXml(bytes, sheetName).sheetXml
}

/**
 * 读取指定工作表（工作表名 trim 后比较，通常用「地区分布量」）。
 * 返回按行/列索引的二维数组，单元格值为 string / number / null。
 */
export function readXlsxSheetRows(
  bytes: Uint8Array,
  sheetName: string
): (string | number | null)[][] {
  const { buf, entries, sheetXml } = locateSheetXml(bytes, sheetName)
  let sharedStrings: string[] = []
  const ssEntry = entries.get("xl/sharedStrings.xml")
  if (ssEntry) {
    sharedStrings = parseSharedStrings(readZipEntry(buf, ssEntry).toString("utf8"))
  }
  return parseSheetXml(sheetXml, sharedStrings)
}
