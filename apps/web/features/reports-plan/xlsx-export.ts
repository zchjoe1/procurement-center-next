/**
 * 无依赖的浏览器端 xlsx 写入：最小 OOXML（inlineStr + 数值 + 公式），zip 用 store
 * 方式打包（不压缩，不需要 zlib）。支持合并单元格、表头底色/加粗/边框、
 * 整数格式。移植并扩展自 tools/xlsx-write.mjs，不加任何 npm 依赖。
 */
/** 公式单元格：`f` 不带等号（如 "G5+H5"），`v` 是写进文件的缓存值（Excel 打开前先显示它）。 */
export interface FormulaCell {
  f: string
  v?: number
}
export type CellValue = string | number | null | undefined | FormulaCell
export interface Sheet {
  name: string
  rows: CellValue[][]
  widths?: number[]
  freeze?: number
  /** 合并区域，如 "A1:G1" */
  merges?: string[]
  /** 按行指定默认样式索引 */
  rowStyles?: (number | undefined)[]
  /** 按单元格指定样式索引（覆盖行样式） */
  cellStyles?: (number | undefined)[][]
}

// 样式索引：0 默认 / 1 大标题 / 2 小节标题 / 3 表头 / 4 数字整数 /
// 5 文本带边框 / 6 汇总行文字 / 7 汇总行数字 / 8 数字整数 / 9 单位说明 /
// 10 未匹配行文本（浅黄底）/ 11 未匹配行数字整数 / 12 未匹配行数字整数 /
// 13 带边框数字（千分位、最多 2 位小数，封面销售计划总量小表用）
// 数字一律 numFmtId=3（#,##0，千分位整数）：值本身已取整，显示不再带 .00
const STYLE_COUNT = 14
const T = (() => {
  const t = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c
  }
  return t
})()
const crc32 = (buf: Uint8Array) => {
  let c = -1
  for (let i = 0; i < buf.length; i++) c = (c >>> 8) ^ T[(c ^ buf[i]) & 0xff]
  return (c ^ -1) >>> 0
}
const utf8 = (s: string) => new TextEncoder().encode(s)
const esc = (s: string) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;")
const colName = (i: number) => {
  let s = ""
  i += 1
  while (i > 0) {
    const m = (i - 1) % 26
    s = String.fromCharCode(65 + m) + s
    i = Math.floor((i - 1) / 26)
  }
  return s
}
const u16 = (n: number) => [n & 255, (n >>> 8) & 255]
const u32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.##"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9E1F2"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFC6EFCE"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF9C4"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FF808080"/></left><right style="thin"><color rgb="FF808080"/></right><top style="thin"><color rgb="FF808080"/></top><bottom style="thin"><color rgb="FF808080"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${STYLE_COUNT}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf numFmtId="3" fontId="1" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right"/></xf><xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="right"/></xf><xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf numFmtId="3" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right"/></xf><xf numFmtId="3" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`

function sheetXml(sheet: Sheet) {
  const { rows, widths = [], freeze = 1, merges = [], rowStyles = [], cellStyles = [] } = sheet
  const cols = widths.length
    ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
    : ""
  const body = rows.map((row, ri) => {
    const cells = row.map((v, ci) => {
      if (v === null || v === undefined || v === "") return ""
      const ref = colName(ci) + (ri + 1)
      const st = cellStyles[ri]?.[ci] ?? rowStyles[ri] ?? 0
      const attr = st ? ` s="${st}"` : ""
      if (typeof v === "object" && "f" in v) {
        const cached = v.v !== undefined && Number.isFinite(v.v) ? `<v>${v.v}</v>` : ""
        return `<c r="${ref}"${attr}><f>${esc(v.f)}</f>${cached}</c>`
      }
      if (typeof v === "number" && Number.isFinite(v))
        return `<c r="${ref}"${attr}><v>${v}</v></c>`
      return `<c r="${ref}"${attr} t="inlineStr"><is><t xml:space="preserve">${esc(String(v))}</t></is></c>`
    }).join("")
    return `<row r="${ri + 1}">${cells}</row>`
  }).join("")
  const pane = freeze
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${freeze}" topLeftCell="A${freeze + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : ""
  const mergeXml = merges.length
    ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>`
    : ""
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${pane}${cols}<sheetData>${body}</sheetData>${mergeXml}</worksheet>`
}

export function buildXlsxBytes(sheets: Sheet[]): Uint8Array {
  const files: { name: string; data: string }[] = []
  const sheetParts = sheets.map((s, i) => ({
    name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s),
  }))
  files.push({
    name: "[Content_Types].xml",
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
  })
  files.push({
    name: "_rels/.rels",
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  })
  files.push({
    name: "xl/workbook.xml",
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
  })
  files.push({
    name: "xl/_rels/workbook.xml.rels",
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  })
  files.push({ name: "xl/styles.xml", data: STYLES_XML })
  for (const p of sheetParts) files.push(p)

  const locals: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  for (const f of files) {
    const nameBuf = utf8(f.name)
    const dataBuf = utf8(f.data)
    const crc = crc32(dataBuf)
    const h = new Uint8Array(30 + nameBuf.length + dataBuf.length)
    h.set(u32(0x04034b50), 0); h.set(u16(20), 4); h.set(u16(0), 6)
    h.set(u16(0), 8); h.set(u16(0), 10); h.set(u16(0x21), 12)
    h.set(u32(crc), 14); h.set(u32(dataBuf.length), 18); h.set(u32(dataBuf.length), 22)
    h.set(u16(nameBuf.length), 26); h.set(u16(0), 28)
    h.set(nameBuf, 30); h.set(dataBuf, 30 + nameBuf.length)
    locals.push(h)
    const c = new Uint8Array(46 + nameBuf.length)
    c.set(u32(0x02014b50), 0); c.set(u16(20), 4); c.set(u16(20), 6)
    c.set(u16(0), 8); c.set(u16(0), 10); c.set(u16(0), 12); c.set(u16(0x21), 14)
    c.set(u32(crc), 16); c.set(u32(dataBuf.length), 20); c.set(u32(dataBuf.length), 24)
    c.set(u16(nameBuf.length), 28); c.set(u16(0), 30); c.set(u16(0), 32)
    c.set(u16(0), 34); c.set(u16(0), 36); c.set(u32(0), 38); c.set(u32(offset), 42)
    c.set(nameBuf, 46)
    central.push(c)
    offset += h.length
  }
  const cd = new Uint8Array(central.reduce((n, c) => n + c.length, 0))
  let at = 0
  for (const c of central) { cd.set(c, at); at += c.length }
  const eocd = new Uint8Array(22)
  eocd.set(u32(0x06054b50), 0); eocd.set(u16(0), 4); eocd.set(u16(0), 6)
  eocd.set(u16(files.length), 8); eocd.set(u16(files.length), 10)
  eocd.set(u32(cd.length), 12); eocd.set(u32(offset), 16); eocd.set(u16(0), 20)
  const out = new Uint8Array(offset + cd.length + eocd.length)
  at = 0
  for (const part of [...locals, cd, eocd]) { out.set(part, at); at += part.length }
  return out
}
