/**
 * 2027 内销销售计划：映射配置、xlsx 解析校验、默认值与已保存数据的校验。
 *
 * 纯函数模块（不碰文件系统），预览 API 与计划重算共用同一份解析结果：
 * - 7 个成品大类 → 7 个原料组（组目标 = 销量 × 消耗量）；
 * - 其余 6 个成品大类（铸铁/纯镍/堆焊/耐热/低温/烧结焊剂）不参与自动计算；
 * - 兼容无「材料牌号 / 消耗量」列的旧版表（用内置默认消耗量）与带这两列的新版表
 *   （校验牌号与组一致、消耗量 > 0）。
 */
import { readXlsxSheetRows, XlsxReadError } from "./xlsx-read"

const r2 = (n: number) => Math.round(n * 100) / 100

export const SALES_PLAN_SHEET_NAME = "地区分布量"

export type SalesPlanCategory = {
  category: string
  volume: number
  material?: string
  consumption?: number
}

 /** 已保存到 SQLite sales_plan_snapshots 的结构 */
export type SalesPlanData = {
  version: 1
  year: 2027
  originalName: string
  sha256: string
  uploadedAt: string
  uploadedBy: string
  categories: SalesPlanCategory[]
}

export type SalesPlanGroupSpec = {
  /** 与 sales-plan-2027-needs 的组 key 一致 */
  key: string
  product: string
  /** 「地区分布量」工作表 A 列的成品大类名称 */
  category: string
  /** 默认/期望的材料牌号（预览与保存默认展示） */
  material: string
  /** 校验「材料牌号」列时接受的写法（归一化后比较） */
  materialAliases: string[]
  defaultSales: number
  defaultConsumption: number
}

export const SALES_PLAN_GROUPS: readonly SalesPlanGroupSpec[] = [
  {
    key: "盘条H08A",
    product: "普通焊条 → 盘条H08A",
    category: "普通",
    material: "盘条H08A",
    materialAliases: ["盘条H08A", "H08A"],
    defaultSales: 28838,
    defaultConsumption: 0.7,
  },
  {
    key: "盘条H08A(Y)",
    product: "低氢焊条 → 盘条H08A(Y)",
    category: "低氢",
    material: "盘条H08A(Y)",
    materialAliases: ["盘条H08A(Y)", "H08A(Y)", "盘条H08AY", "H08AY"],
    defaultSales: 47000,
    defaultConsumption: 0.7,
  },
  {
    key: "不锈钢丝",
    product: "不锈钢焊条 → 不锈钢丝",
    category: "不锈钢",
    material: "不锈钢丝",
    materialAliases: ["不锈钢丝", "不锈钢水丝"],
    defaultSales: 5600,
    defaultConsumption: 0.8,
  },
  {
    key: "碳钢钢带",
    product: "低合金钢药芯焊丝 → 碳钢钢带",
    category: "低合金钢药芯焊丝（本部产）",
    material: "碳钢钢带",
    materialAliases: ["碳钢钢带", "碳钢带"],
    defaultSales: 8990,
    defaultConsumption: 0.8,
  },
  {
    key: "不锈钢钢带",
    product: "不锈钢药芯焊丝 → 不锈钢钢带",
    category: "不锈钢药芯焊丝",
    material: "不锈钢钢带",
    materialAliases: ["不锈钢钢带", "不锈钢带"],
    defaultSales: 1289,
    defaultConsumption: 0.8,
  },
  {
    key: "有色金属",
    product: "有色焊丝 → 有色金属",
    category: "有色焊丝",
    material: "有色金属",
    materialAliases: ["有色金属", "有色"],
    defaultSales: 636,
    // 0.36：按 2024–2026 历史出库中位 229.13 吨 / 销量 636 ≈ 0.36（原 0.8 的 508.8 吨偏离实际约 2.2 倍）
    defaultConsumption: 0.36,
  },
  {
    key: "焊带",
    product: "焊带 → 加工原材料（焊带）",
    category: "焊带",
    material: "焊带",
    materialAliases: ["焊带", "加工原材料"],
    defaultSales: 288,
    defaultConsumption: 1,
  },
]

export const DEFAULT_SALES_PLAN_CATEGORIES: readonly SalesPlanCategory[] = [
  ...SALES_PLAN_GROUPS.map((group) => ({
    category: group.category,
    volume: group.defaultSales,
    material: group.material,
    consumption: group.defaultConsumption,
  })),
  // 其余 6 个成品大类（不参与自动计算，但封面「产品销售计划总量」小表需要 13 类合计）
  { category: "铸铁", volume: 17.85 },
  { category: "纯镍", volume: 66.7 },
  { category: "堆焊", volume: 96.4 },
  { category: "耐热", volume: 4700 },
  { category: "低温", volume: 220.5 },
  { category: "烧结焊剂（本部产）", volume: 4500 },
]

/** 封面「产品销售计划总量」小表的分组汇总（与 2026 原表同口径）。 */
export type SalesPlanCoverSummary = {
  /** 焊条：普通/低氢/不锈钢/铸铁/纯镍/堆焊/耐热/低温 */
  electrode: number
  /** 焊丝：低合金钢药芯焊丝（本部产）+ 不锈钢药芯焊丝 */
  wire: number
  /** 焊带 */
  strip: number
  /** 焊剂：烧结焊剂（本部产） */
  flux: number
  /** 有色：有色焊丝 */
  nonferrous: number
  /** 13 个成品大类全部销量合计 */
  total: number
}

const COVER_ELECTRODE_CATEGORIES = [
  "普通", "低氢", "不锈钢", "铸铁", "纯镍", "堆焊", "耐热", "低温",
] as const
const COVER_WIRE_CATEGORIES = ["低合金钢药芯焊丝（本部产）", "不锈钢药芯焊丝"] as const

/** 由销售计划成品大类算封面小表分组值（纯函数，导出/测试共用）。 */
export function salesPlanCoverSummary(
  categories: readonly SalesPlanCategory[]
): SalesPlanCoverSummary {
  const byCategory = new Map(categories.map((c) => [c.category, Number(c.volume) || 0]))
  const sumOf = (names: readonly string[]) =>
    r2(names.reduce((sum, name) => sum + (byCategory.get(name) ?? 0), 0))
  return {
    electrode: sumOf(COVER_ELECTRODE_CATEGORIES),
    wire: sumOf(COVER_WIRE_CATEGORIES),
    strip: r2(byCategory.get("焊带") ?? 0),
    flux: r2(byCategory.get("烧结焊剂（本部产）") ?? 0),
    nonferrous: r2(byCategory.get("有色焊丝") ?? 0),
    total: r2(
      categories.reduce(
        (sum, c) => sum + (Number.isFinite(Number(c.volume)) ? Number(c.volume) : 0),
        0
      )
    ),
  }
}

export class SalesPlanParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "SalesPlanParseError"
  }
}

export type SalesPlanPreviewGroup = {
  key: string
  product: string
  category: string
  volume: number
  material: string
  consumption: number
  target: number
}

export type SalesPlanPreviewCategory = {
  category: string
  volume: number
  material?: string
  consumption?: number
  mapped: boolean
  groupKey?: string
  target?: number
}

export type SalesPlanPreview = {
  originalName: string
  size?: number
  totalVolume: number
  declaredTotal: number
  /** 是否因文件中没有材料牌号/消耗量列而使用内置默认消耗量 */
  defaultsUsed: boolean
  categories: SalesPlanPreviewCategory[]
  groups: SalesPlanPreviewGroup[]
  unmapped: { category: string; volume: number }[]
}

export function normalizeMaterialName(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/\s+/g, "")
    .toUpperCase()
}

function cellText(row: (string | number | null)[] | undefined, index: number): string {
  const value = row?.[index]
  if (value == null) return ""
  return String(value).trim()
}

function cellNumber(row: (string | number | null)[] | undefined, index: number): number | null {
  const value = row?.[index]
  if (value == null || value === "") return null
  const num = typeof value === "number" ? value : Number(String(value).replace(/,/g, "").trim())
  return Number.isFinite(num) ? num : null
}

function findHeaderRow(rows: (string | number | null)[][]): {
  headerIndex: number
  volumeCol: number
} {
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] ?? []
    const texts = row.map((cell) => (cell == null ? "" : String(cell).trim()))
    if (!texts.includes("片区")) continue
    const volumeCol = texts.indexOf("合计")
    if (volumeCol >= 0) return { headerIndex: i, volumeCol }
  }
  throw new SalesPlanParseError(
    `「${SALES_PLAN_SHEET_NAME}」工作表中未找到表头行（需包含「片区」和「合计」列）`
  )
}

function buildPreview(
  categories: SalesPlanCategory[],
  unmappedRows: { category: string; volume: number }[],
  opts: { originalName: string; declaredTotal: number; defaultsUsed: boolean; size?: number }
): SalesPlanPreview {
  const byCategory = new Map(categories.map((c) => [c.category, c]))
  const groups: SalesPlanPreviewGroup[] = []
  for (const spec of SALES_PLAN_GROUPS) {
    const item = byCategory.get(spec.category)
    if (!item) {
      throw new SalesPlanParseError(`「${SALES_PLAN_SHEET_NAME}」缺少必需的成品大类「${spec.category}」`)
    }
    if (!Number.isFinite(item.volume) || item.volume < 0) {
      throw new SalesPlanParseError(`成品大类「${spec.category}」的销量不是有效数字`)
    }
    const consumption = item.consumption ?? spec.defaultConsumption
    const material = item.material ?? spec.material
    groups.push({
      key: spec.key,
      product: spec.product,
      category: spec.category,
      volume: item.volume,
      material,
      consumption,
      target: r2(item.volume * consumption),
    })
  }
  const groupByCategory = new Map(SALES_PLAN_GROUPS.map((g) => [g.category, g]))
  const previewCategories: SalesPlanPreviewCategory[] = categories.map((item) => {
    const spec = groupByCategory.get(item.category)
    if (!spec) return { ...item, mapped: false }
    const group = groups.find((g) => g.key === spec.key)!
    return {
      ...item,
      mapped: true,
      groupKey: spec.key,
      target: group.target,
    }
  })
  const totalVolume = r2(categories.reduce((sum, c) => sum + c.volume, 0))
  return {
    originalName: opts.originalName,
    size: opts.size,
    totalVolume,
    declaredTotal: r2(opts.declaredTotal),
    defaultsUsed: opts.defaultsUsed,
    categories: previewCategories,
    groups,
    unmapped: unmappedRows,
  }
}

/**
 * 解析「地区分布量」工作表的行（纯函数，便于单测）。
 * 表头行需包含「片区」「合计」；A 列是成品大类，合计列是销量；
 * 到 A 列首次出现「合计」的汇总行之前为止；汇总行必须等于各类之和（容差 0.05）。
 */
export function parseSalesPlanSheetRows(
  rows: (string | number | null)[][],
  opts: { originalName: string; size?: number }
): SalesPlanPreview {
  const { headerIndex, volumeCol } = findHeaderRow(rows)
  const header = rows[headerIndex] ?? []
  const headerTexts = header.map((cell) => (cell == null ? "" : String(cell).trim()))

  let totalRowIndex = -1
  for (let i = headerIndex + 1; i < rows.length; i++) {
    if (cellText(rows[i], 0) === "合计") {
      totalRowIndex = i
      break
    }
  }
  if (totalRowIndex < 0) {
    throw new SalesPlanParseError(`「${SALES_PLAN_SHEET_NAME}」中未找到 A 列为「合计」的汇总行`)
  }

  const materialCol = headerTexts.indexOf("材料牌号")
  const consumptionCol = headerTexts.indexOf("消耗量")
  if ((materialCol >= 0) !== (consumptionCol >= 0)) {
    const missing = materialCol >= 0 ? "消耗量" : "材料牌号"
    throw new SalesPlanParseError(`表头有「${materialCol >= 0 ? "材料牌号" : "消耗量"}」列但缺少「${missing}」列`)
  }
  const hasMappingColumns = materialCol >= 0 && consumptionCol >= 0

  const rowByName = new Map<string, { rowIndex: number; row: (string | number | null)[] }>()
  for (let i = headerIndex + 1; i < totalRowIndex; i++) {
    const row = rows[i] ?? []
    const category = cellText(row, 0)
    if (!category) continue
    const volume = cellNumber(row, volumeCol)
    if (volume == null) {
      throw new SalesPlanParseError(`第 ${i + 1} 行「${category}」的合计销量为空或不是有效数字`)
    }
    if (rowByName.has(category)) {
      throw new SalesPlanParseError(`成品大类「${category}」在表中重复出现`)
    }
    rowByName.set(category, { rowIndex: i, row })
  }
  for (const spec of SALES_PLAN_GROUPS) {
    if (!rowByName.has(spec.category)) {
      throw new SalesPlanParseError(`「${SALES_PLAN_SHEET_NAME}」缺少必需的成品大类「${spec.category}」`)
    }
  }
  if (rowByName.size < 13) {
    throw new SalesPlanParseError(
      `「${SALES_PLAN_SHEET_NAME}」只识别到 ${rowByName.size} 个成品大类，少于 13 类，请检查表格格式`
    )
  }

  const declaredTotal = cellNumber(rows[totalRowIndex], volumeCol)
  if (declaredTotal == null) {
    throw new SalesPlanParseError("「合计」行的合计销量为空或不是有效数字")
  }
  const sum = r2(
    [...rowByName.values()].reduce((acc, item) => acc + (cellNumber(item.row, volumeCol) ?? 0), 0)
  )
  if (Math.abs(sum - declaredTotal) > 0.05) {
    throw new SalesPlanParseError(
      `「合计」行销量（${declaredTotal}）与各类销量之和（${sum}）不一致，允许误差 0.05 吨`
    )
  }

  const specByCategory = new Map(SALES_PLAN_GROUPS.map((spec) => [spec.category, spec]))
  const categories: SalesPlanCategory[] = []
  const unmapped: { category: string; volume: number }[] = []
  // 保持工作表中的大类顺序，预览和保存都包含全部大类
  for (const [category, info] of rowByName) {
    const volume = cellNumber(info.row, volumeCol)
    if (volume == null || volume < 0) {
      throw new SalesPlanParseError(`第 ${info.rowIndex + 1} 行「${category}」的合计销量不是有效数字`)
    }
    const spec = specByCategory.get(category)
    if (!spec) {
      unmapped.push({ category, volume })
      categories.push({ category, volume })
      continue
    }
    if (!hasMappingColumns) {
      categories.push({
        category,
        volume,
        material: spec.material,
        consumption: spec.defaultConsumption,
      })
      continue
    }
    const material = cellText(info.row, materialCol)
    if (!material) {
      throw new SalesPlanParseError(`「${category}」的「材料牌号」为空，请填写后再上传`)
    }
    const normalized = normalizeMaterialName(material)
    const allowed = new Set(spec.materialAliases.map(normalizeMaterialName))
    if (!allowed.has(normalized)) {
      throw new SalesPlanParseError(
        `「${category}」对应的材料牌号应为「${spec.material}」，文件中为「${material}」`
      )
    }
    const consumption = cellNumber(info.row, consumptionCol)
    if (consumption == null || consumption <= 0) {
      throw new SalesPlanParseError(
        `「${category}」的消耗量必须大于 0（当前值：${cellText(info.row, consumptionCol) || "空"}）`
      )
    }
    categories.push({ category, volume, material, consumption })
  }

  return buildPreview(categories, unmapped, {
    originalName: opts.originalName,
    declaredTotal,
    defaultsUsed: !hasMappingColumns,
    size: opts.size,
  })
}

/** 从上传的 .xlsx 字节解析（预览/保存共用）。 */
export function parseSalesPlanXlsx(
  bytes: Uint8Array,
  opts: { originalName: string; size?: number }
): SalesPlanPreview {
  let rows: (string | number | null)[][]
  try {
    rows = readXlsxSheetRows(bytes, SALES_PLAN_SHEET_NAME)
  } catch (error) {
    if (error instanceof XlsxReadError) throw new SalesPlanParseError(error.message)
    throw error
  }
  return parseSalesPlanSheetRows(rows, opts)
}

/** 从预览结果提取保存用的 13 个成品大类（只留字段，不带 mapped/groupKey 等展示字段）。 */
export function previewToCategories(preview: SalesPlanPreview): SalesPlanCategory[] {
  return preview.categories.map((item) => {
    if (item.mapped) {
      return {
        category: item.category,
        volume: item.volume,
        material: item.material,
        consumption: item.consumption,
      }
    }
    return { category: item.category, volume: item.volume }
  })
}

/** 校验从磁盘读到的销售计划 JSON；不合格返回 null（由调用方 warn 并回退默认）。 */
export function validateSavedSalesPlan(raw: unknown): SalesPlanData | null {
  if (!raw || typeof raw !== "object") return null
  const obj = raw as Record<string, unknown>
  if (obj.version !== 1 || obj.year !== 2027) return null
  if (!Array.isArray(obj.categories)) return null
  const categories: SalesPlanCategory[] = []
  for (const item of obj.categories) {
    if (!item || typeof item !== "object") return null
    const c = item as Record<string, unknown>
    if (typeof c.category !== "string" || !c.category.trim()) return null
    const volume = Number(c.volume)
    if (!Number.isFinite(volume) || volume < 0) return null
    const category: SalesPlanCategory = { category: c.category.trim(), volume }
    if (c.material != null) {
      if (typeof c.material !== "string") return null
      category.material = c.material.trim()
    }
    if (c.consumption != null) {
      const consumption = Number(c.consumption)
      if (!Number.isFinite(consumption) || consumption <= 0) return null
      category.consumption = consumption
    }
    categories.push(category)
  }
  const byCategory = new Map(categories.map((c) => [c.category, c]))
  for (const spec of SALES_PLAN_GROUPS) {
    const item = byCategory.get(spec.category)
    if (!item) return null
    if (item.consumption == null || item.consumption <= 0) return null
  }
  if (typeof obj.originalName !== "string" || typeof obj.sha256 !== "string") return null
  if (typeof obj.uploadedAt !== "string" || typeof obj.uploadedBy !== "string") return null
  return {
    version: 1,
    year: 2027,
    originalName: obj.originalName,
    sha256: obj.sha256,
    uploadedAt: obj.uploadedAt,
    uploadedBy: obj.uploadedBy,
    categories,
  }
}

/** 从已保存数据（或默认值）算 7 组目标。 */
export function salesPlanTargets(
  plan: SalesPlanData | null | undefined
): { key: string; product: string; category: string; volume: number; material: string; consumption: number; target: number }[] {
  const byCategory = new Map(
    (plan?.categories?.length ? plan.categories : DEFAULT_SALES_PLAN_CATEGORIES).map((c) => [
      c.category,
      c,
    ])
  )
  return SALES_PLAN_GROUPS.map((spec) => {
    const item = byCategory.get(spec.category)
    const volume =
      item && Number.isFinite(item.volume) && item.volume >= 0 ? item.volume : spec.defaultSales
    const consumption =
      item && item.consumption != null && Number.isFinite(item.consumption) && item.consumption > 0
        ? item.consumption
        : spec.defaultConsumption
    const material = item?.material || spec.material
    return {
      key: spec.key,
      product: spec.product,
      category: spec.category,
      volume,
      material,
      consumption,
      target: r2(volume * consumption),
    }
  })
}
