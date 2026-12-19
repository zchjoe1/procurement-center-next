// 移植自采购中心 lib/helpers.js:17-26 的 gradeOf 与筛选口径。
// 纯函数，无 UI 依赖，改动请同步 features/materials/rules.test.ts。

import type { Material, MaterialStatus, SortDir, SortKey, StatusFilter } from "./types"

/** 分级：safety<=0→na；qty<=0→out；qty<safety→low；黄 1.3 / 蓝 1.6 缓冲。 */
export function gradeOf(qty: number, safety: number): MaterialStatus {
  if (safety <= 0) return "na"
  if (qty <= 0) return "out"
  if (qty < safety) return "low"
  if (qty < safety * 1.3) return "warn"
  if (qty < safety * 1.6) return "watch"
  return "ok"
}

/** 缺口按常规量(qty_normal)算，不是含留货的 qty。 */
export function gapOf(qtyNormal: number, safety: number): number {
  if (safety <= 0) return 0
  return Math.round(Math.max(0, safety - qtyNormal) * 100) / 100
}

/** 五档筛选。na 只在「全部」出现；ok 档含 warn/watch。 */
export function matchStatus(status: MaterialStatus, filter: StatusFilter): boolean {
  if (filter === "all") return true
  if (filter === "alert") return status === "out" || status === "low"
  if (filter === "ok") return status === "ok" || status === "warn" || status === "watch"
  return status === filter
}

const SEVERITY: Record<MaterialStatus, number> = {
  out: 0,
  low: 1,
  warn: 2,
  watch: 3,
  ok: 4,
  na: 5,
}

/** 综合排序：按严重度升序，同级按编码；与后端默认一致。 */
function defaultCompare(a: Material, b: Material): number {
  const d = SEVERITY[a.status] - SEVERITY[b.status]
  return d !== 0 ? d : a.material_code.localeCompare(b.material_code)
}

/** 排序。manual=true 时不再强制缺货置顶，完全按用户选的列。 */
export function sortMaterials(
  rows: Material[],
  key: SortKey,
  dir: SortDir,
  manual: boolean
): Material[] {
  const copy = [...rows]
  if (!manual || key === "default") return copy.sort(defaultCompare)
  const factor = dir === "asc" ? 1 : -1
  return copy.sort((a, b) => {
    let d: number
    if (key === "code") d = a.material_code.localeCompare(b.material_code)
    else if (key === "name") d = a.material_name.localeCompare(b.material_name, "zh-CN")
    else if (key === "qty") d = a.qty - b.qty
    else d = a.gap - b.gap
    return d * factor
  })
}

export interface MaterialKpi {
  sumQty: number
  sumSafety: number
  belowSafety: number
  nearSafety: number
  counts: Record<MaterialStatus, number>
}

/**
 * KPI 冻结口径：KPI 只受分类/搜索收窄后的集合影响，不受状态 chip 影响，
 * 否则点「缺货」后 sumQty 归零、环比 -100%（源侧 2026-10-23 P0 修复）。
 */
export function kpiOf(rows: Material[]): MaterialKpi {
  const counts: Record<MaterialStatus, number> = {
    out: 0, low: 0, warn: 0, watch: 0, ok: 0, na: 0,
  }
  let sumQty = 0, sumSafety = 0
  for (const r of rows) {
    sumQty += r.qty
    sumSafety += r.safety_stock
    counts[r.status]++
  }
  return {
    sumQty,
    sumSafety,
    belowSafety: counts.out + counts.low,
    nearSafety: counts.watch,
    counts,
  }
}

/** 本页合计：gap 只累加设了安全线的行，与单行口径一致。 */
export function pageTotals(rows: Material[]) {
  return rows.reduce(
    (a, r) => {
      a.qty += r.qty
      a.safety += r.safety_stock
      if (r.safety_stock > 0) a.gap += r.gap
      a.eoq += r.eoq
      return a
    },
    { qty: 0, safety: 0, gap: 0, eoq: 0 }
  )
}

export const STATUS_LABEL: Record<MaterialStatus, string> = {
  out: "缺货",
  low: "低于安全",
  warn: "接近安全",
  watch: "偏低关注",
  ok: "充足",
  na: "未设安全",
}
