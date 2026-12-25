/** 标准详情数据模型与解析：把生产 /api/standards/:id 的原始字段规整成可直接渲染的结构。 */

import { isTableCaption } from "@/lib/spec-dsl"
import { splitSpecLine } from "@/lib/std-extract"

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
  /** 首张化学成分表；多表标准以 chemTables 为准，此字段保留向后兼容。 */
  chem: SpecTable
  chemTables: SpecTable[]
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

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

/** raw_vision_output 只作适用范围兜底；表格统一读 chem_composition/particle_size DSL，与比对同源。 */
function visionScope(raw: string): string {
  if (!raw) return ""
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return text(parsed.applicable_scope)
  } catch {
    return ""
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
  // 老库 DSL 表记写法不统一（"化学成分规定见表 1。\n表 1 %\nCaCO3 S P" 与 "表1%\nCaCO3 S P" 并存），
  // 不能简单取「第一条非表记行」当表头，否则整段说明文字会被当成列头。
  const headerIndex = lines.findIndex((line) => {
    if (isTableCaption(line) || /^表\s*\d+\s*[％%]|规定见表|表\s*\d+\s*[。.]?$/.test(line)) return false
    if (/[。；;：:]/.test(line)) return false
    const cells = splitSpecLine(line)
    return cells.length >= 2 && cells.every((cell) => cell.length <= 24)
  })
  if (headerIndex < 0 || headerIndex >= lines.length - 1) {
    return { title, note: "", columns: [], rows: [] }
  }
  // 老库表头把 "-30 目" 拆成两个 token，展示时合并回 "-30目"（与 alignTableBlock 同口径）。
  const columns: string[] = []
  for (const token of splitSpecLine(lines[headerIndex]).filter(Boolean)) {
    const prev = columns[columns.length - 1]
    if (token === "目" && prev && /^-\d/.test(prev) && !/目$/.test(prev)) {
      columns[columns.length - 1] = prev + "目"
    } else if (token === "目" && prev && /目$/.test(prev)) {
      continue
    } else {
      columns.push(token)
    }
  }
  const rows = lines.slice(headerIndex + 1).map((line) => {
    const cells = splitSpecLine(line).filter(Boolean)
    const hasGrade = cells.length > 1 && !SPEC_VALUE_TOKEN.test(cells[0])
    return hasGrade
      ? { grade: cells[0], values: cells.slice(1, columns.length + 1) }
      : { grade: "", values: cells.slice(0, columns.length) }
  })
  return { title, note: lines.slice(0, headerIndex).join(" "), columns, rows }
}

/** 多表 DSL：以「表N ... %」表题行切段，每段独立解析表头与行；单表老数据行为完全不变。 */
export function textTables(source: string, fallbackTitle: string): SpecTable[] {
  const lines = source.split("\n").map((line) => line.trim()).filter(Boolean)
  const captions = lines.flatMap((line, i) => (isTableCaption(line) ? [i] : []))
  if (captions.length > 1) {
    const parts = captions
      .map((start, idx) => {
        const end = captions[idx + 1] ?? lines.length
        return textTable(lines.slice(start, end).join("\n"), lines[start])
      })
      .filter((t) => t.columns.length > 0)
    if (parts.length) return parts
  }
  return [textTable(source, fallbackTitle)]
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
  const chemTables = textTables(text(raw.chem_composition), "化学成分")
  const chem = chemTables[0] ?? { title: "化学成分", note: "", columns: [], rows: [] }
  const particle = textTable(text(raw.particle_size), "粒度要求")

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
    scope: visionScope(text(raw.raw_vision_output)) || text(raw.applicable_scope),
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
    chemTables,
    particle,
  }
}
