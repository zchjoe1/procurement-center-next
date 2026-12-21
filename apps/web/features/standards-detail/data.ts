/** 标准详情数据模型与解析：把生产 /api/standards/:id 的原始字段规整成可直接渲染的结构。 */

export type SpecRow = {
  grade: string
  values: string[]
}

export type SpecTable = {
  title: string
  note: string
  columns: string[]
  rows: SpecRow[]
}

export type StandardDetail = {
  id: number
  standardNo: string
  materialName: string
  grade: string
  category: string
  subcategory: string
  status: string
  replaces: string
  effectiveDate: string
  updatedAt: string
  scope: string
  remark: string
  mechanical: string
  tolerance: string
  dimension: string
  otherIndicators: string
  docId: number | null
  /** 原文页码（PDF 中该标准所在页），用于预览定位到当前材料页；0 表示未登记。 */
  docPage: number
  fileName: string
  filePath: string
  fileMissing: boolean
  chem: SpecTable
  particle: SpecTable
}

type RawStandard = {
  id?: number
  standard_no?: string
  material_name?: string
  grade?: string
  category?: string
  subcategory?: string
  status?: string
  replaces?: string
  effective_date?: string
  updated_at?: string
  applicable_scope?: string
  remark?: string
  mechanical?: string
  tolerance?: string
  dimension?: string
  other_indicators?: string
  chem_composition?: string
  particle_size?: string
  raw_vision_output?: string
  doc_id?: number | null
  doc_page?: number | string | null
  docPage?: number | string | null
  filename?: string
  original_name?: string
  file_missing?: boolean
}

type VisionTable = Record<string, string>

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

/** raw_vision_output 是视觉解析落库的 JSON，优先用它（有牌号对象）；否则退回纯文本表格。 */
function visionTables(raw: string): {
  chem: VisionTable[] | null
  particle: VisionTable[] | null
  scope: string
} {
  if (!raw) return { chem: null, particle: null, scope: "" }
  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { chem: null, particle: null, scope: "" }
  }
  const asTables = (value: unknown): VisionTable[] | null => {
    if (!Array.isArray(value)) return null
    const rows = value.filter(
      (row): row is Record<string, unknown> =>
        typeof row === "object" && row !== null
    )
    return rows.length
      ? rows.map((row) =>
          Object.fromEntries(
            Object.entries(row).map(([key, val]) => [key, text(val)])
          )
        )
      : null
  }
  return {
    chem: asTables(parsed.chem_composition),
    particle: asTables(parsed.particle_size),
    scope: text(parsed.applicable_scope),
  }
}

/** 数据行首 token 是数值/范围（单牌号标准无牌号列）还是牌号。 */
const SPEC_VALUE_TOKEN =
  /^[≥≤＜＞<>—–]|^[-+]?\d[\d.]*([±~～\-–]\d[\d.]*)?\s*(mm|μm|um|%|％)?$/

/** 纯文本表格形如「表1%\nMn Si C S P\n牌号 a b c ...」，按第一行表头切列。
 *  单牌号标准的数据行首 token 直接是数值（无牌号列）：不能把它当牌号，否则整行错位。 */
function textTable(source: string, title: string): SpecTable {
  const lines = source
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
  const headerIndex = lines.findIndex((line) => !/^表\d/.test(line))
  if (headerIndex < 0 || headerIndex >= lines.length - 1) {
    return { title, note: "", columns: [], rows: [] }
  }
  const columns = lines[headerIndex].split(/\s+/).filter(Boolean)
  const rows = lines.slice(headerIndex + 1).map((line) => {
    const cells = line.split(/\s+/).filter(Boolean)
    const hasGrade = cells.length > 1 && !SPEC_VALUE_TOKEN.test(cells[0])
    return hasGrade
      ? { grade: cells[0], values: cells.slice(1, columns.length + 1) }
      : { grade: "", values: cells.slice(0, columns.length) }
  })
  return { title, note: lines.slice(0, headerIndex).join(" "), columns, rows }
}

function tableFromVision(
  rows: VisionTable[],
  title: string,
  note: string
): SpecTable {
  const firstKey = rows[0] ? Object.keys(rows[0])[0] : ""
  const columns = rows[0] ? Object.keys(rows[0]).slice(1) : []
  return {
    title,
    note,
    columns,
    rows: rows.map((row) => ({
      grade: row[firstKey] ?? "",
      values: columns.map((column) => row[column] ?? ""),
    })),
  }
}

/** 日期统一展示为 YYYY-MM-DD（老数据就是日期串；新上传曾写 ISO 时间戳，如 2026-12-21T07:58:01.533Z）。 */
export function formatStandardDate(value: unknown): string {
  const s = text(value)
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const date = new Date(s)
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(date)
    }
  }
  return s
}

/** other_indicators 落库是 [{name, cond}] 的 JSON 串；解析失败/旧文本原样返回 null。 */
export function parseOtherIndicators(
  raw: string
): { name: string; cond: string }[] | null {
  const s = text(raw)
  if (!s) return null
  try {
    const parsed: unknown = JSON.parse(s)
    if (!Array.isArray(parsed)) return null
    const items = parsed
      .filter(
        (item): item is Record<string, unknown> =>
          typeof item === "object" && item !== null
      )
      .map((item) => ({
        name: text(item.name),
        cond: text(item.cond),
      }))
      .filter((item) => item.name && item.cond)
    return items.length ? items : null
  } catch {
    return null
  }
}

/** 原文页码：优先结构化字段 docPage/doc_page，缺字段时回退 remark 的【原标准页码：N】。 */
function parseDocPage(raw: RawStandard): number {
  const direct = Number(raw.docPage ?? raw.doc_page)
  if (Number.isInteger(direct) && direct > 0) return direct
  const match = /【原标准页码[：:]\s*(\d+)】/.exec(text(raw.remark))
  return match ? Number(match[1]) : 0
}

export function parseStandard(raw: RawStandard): StandardDetail {
  const vision = visionTables(text(raw.raw_vision_output))
  const chem = vision.chem
    ? tableFromVision(vision.chem, "化学成分", "质量分数 %")
    : textTable(text(raw.chem_composition), "化学成分")
  const particle = vision.particle
    ? tableFromVision(vision.particle, "粒度要求", "通过率 %")
    : textTable(text(raw.particle_size), "粒度要求")

  return {
    id: Number(raw.id) || 0,
    standardNo: text(raw.standard_no),
    materialName: text(raw.material_name),
    grade: text(raw.grade),
    category: text(raw.category),
    subcategory: text(raw.subcategory),
    status: text(raw.status),
    replaces: text(raw.replaces),
    effectiveDate: formatStandardDate(raw.effective_date),
    updatedAt: formatStandardDate(raw.updated_at),
    scope: vision.scope || text(raw.applicable_scope),
    remark: text(raw.remark),
    mechanical: text(raw.mechanical),
    tolerance: text(raw.tolerance),
    dimension: text(raw.dimension),
    otherIndicators: text(raw.other_indicators),
    docId: raw.doc_id ? Number(raw.doc_id) : null,
    docPage: parseDocPage(raw),
    fileName: text(raw.original_name) || text(raw.filename),
    filePath: text(raw.filename),
    fileMissing: Boolean(raw.file_missing),
    chem,
    particle,
  }
}
