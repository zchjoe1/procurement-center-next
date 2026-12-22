import { type ComponentProps, type ReactNode } from "react"
import { Badge } from "@/components/reui/badge"

import { IconPlaceholder } from "./icon-placeholder"
import type { StandardRow } from "@/lib/standards-data"

// ─────────────────────────────────────────────────────────────────────────
// Ledger row: the template's StockRow slot, filled with real standard data.
// Field names mirror the donor so the grid cells keep the original layout.
// ─────────────────────────────────────────────────────────────────────────

export type StandardStatus = "active" | "superseded"

export const statusLabel: Record<StandardStatus, string> = {
  active: "生效中",
  superseded: "已废止",
}

export const statusVariant: Record<
  StandardStatus,
  "success-light" | "warning-light" | "destructive-light" | "secondary"
> = {
  active: "success-light",
  superseded: "secondary",
}

export interface LedgerRow {
  id: string
  name: string // 材料名
  sku: string // 标准编号
  grade: string // 登记牌号
  category: string // 分类（焊条 / 药芯焊丝）
  subcategory: string // 类别（矿石 / 铁合金 / …）
  status: StandardStatus
  replaces: string
  effectiveDate: string
  updatedAt: string
  docId: number | null
  docPage: string
  hasChem: boolean
}

export function toLedgerRow(row: StandardRow): LedgerRow {
  return {
    id: String(row.id),
    name: row.materialName || "未登记材料",
    sku: row.standardNo || "未登记标准号",
    grade: row.grade || "",
    category: row.category || "未分类",
    subcategory: row.subcategory || "未分类",
    status: row.status === "superseded" ? "superseded" : "active",
    replaces: row.replaces || "",
    effectiveDate: row.effectiveDate || "",
    updatedAt: row.updatedAt || "",
    docId: row.docId,
    docPage: row.docPage || "",
    hasChem: row.hasChem,
  }
}

// ─────────────────────────────────────────────────────────────────────────
// Header KPI: four real counters + sparkline of the real per-category split
// (the ledger has no time series, so the sparkline shows distribution, not trend).
// ─────────────────────────────────────────────────────────────────────────

export type InventoryMetricTone = "danger" | "success" | "warning" | "info"

export type InventoryMetricCard = {
  id: string
  title: string
  label: string
  value: string
  delta: string
  deltaVariant: ComponentProps<typeof Badge>["variant"]
  detail: string
  tone: InventoryMetricTone
  sparkline: number[]
  /** sparkline 表达的是按类别分布，不是时间趋势。 */
  sparkLabel: string
}

export interface LedgerSummary {
  total: number
  active: number
  superseded: number
  comparable: number
  materials: number
  categoryCount: number
  subcategoryCount: number
  /** 健康条用：按类别分布，TOP 4 + 其他（真实计数，组件只读不推导）。 */
  categoryDistribution: { label: string; count: number }[]
}

/** 从真实数据算出一整页要用的统计、选项、sparkline，组件只读不推导。 */
export function buildLedgerModel(source: StandardRow[]) {
  const allRows = source.map(toLedgerRow)
  // 明细表只列现行标准（2026-12-22 老板拍板）；KPI/健康条仍按全量统计（含已废止，口径 A）。
  const rows = allRows.filter((row) => row.status !== "superseded")
  const total = allRows.length
  const active = allRows.filter((r) => r.status === "active").length
  const superseded = total - active
  const comparable = allRows.filter((r) => r.hasChem).length
  const materials = new Set(allRows.map((r) => r.name)).size
  const subcategoryCount = new Set(
    allRows.map((r) => r.subcategory).filter((s) => s && s !== "未分类")
  ).size

  // 按类别分布（真实数据，按数量降序）；四张卡共用同一组类别 x 轴。
  const categoryOrder = [...new Set(allRows.map((r) => r.subcategory))]
    .map((category) => ({
      category,
      count: allRows.filter((r) => r.subcategory === category).length,
    }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category))
    .map((entry) => entry.category)
  const categoryCounts = categoryOrder.map((label) => ({
    label,
    count: allRows.filter((r) => r.subcategory === label).length,
  }))
  const categoryHead = categoryCounts.slice(0, 4)
  const categoryRest = categoryCounts.slice(4).reduce((n, x) => n + x.count, 0)

  const summary: LedgerSummary = {
    total,
    active,
    superseded,
    comparable,
    materials,
    categoryCount: new Set(allRows.map((r) => r.category)).size,
    subcategoryCount,
    categoryDistribution:
      categoryRest > 0
        ? [...categoryHead, { label: "其他", count: categoryRest }]
        : categoryHead,
  }

  const dist = (pick: (row: LedgerRow) => boolean) =>
    categoryOrder.map((c) =>
      allRows.filter((r) => r.subcategory === c && pick(r)).length
    )

  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0)
  const metrics: InventoryMetricCard[] = [
    {
      id: "total",
      title: "标准总数",
      label: "在库标准",
      value: String(total),
      delta: `${materials} 个物料`,
      deltaVariant: "secondary",
      detail: "覆盖物料",
      tone: "info",
      sparkline: dist(() => true),
      sparkLabel: "标准总数按类别分布",
    },
    {
      id: "active",
      title: "生效中",
      label: "现行标准",
      value: String(active),
      delta: `${pct(active)}%`,
      deltaVariant: "success-light",
      detail: "占全部",
      tone: "success",
      sparkline: dist((r) => r.status === "active"),
      sparkLabel: "生效标准按类别分布",
    },
    {
      id: "comparable",
      title: "可自动比对",
      label: "含化学成分表",
      value: String(comparable),
      delta: `${pct(comparable)}%`,
      deltaVariant: "success-light",
      detail: "可用于来料校验",
      tone: "success",
      sparkline: dist((r) => r.hasChem),
      sparkLabel: "可比对标准按类别分布",
    },
    {
      id: "superseded",
      title: "已废止",
      label: "被新版替代",
      value: String(superseded),
      delta: `${pct(superseded)}%`,
      deltaVariant: "warning-light",
      detail: "占全部",
      tone: "warning",
      sparkline: dist((r) => r.status === "superseded"),
      sparkLabel: "废止标准按类别分布",
    },
  ]

  const categoryOptions = [
    { value: "all", label: "全部分类" },
    ...[...new Set(rows.map((r) => r.category))].sort().map((v) => ({
      value: v,
      label: v,
    })),
  ]
  const visibleSubcategories = new Set(rows.map((r) => r.subcategory))
  const subcategoryOptions = [
    { value: "all", label: "全部类别" },
    ...categoryOrder
      .filter((c) => c !== "未分类" && visibleSubcategories.has(c))
      .map((v) => ({
        value: v,
        label: v,
      })),
  ]
  // 作废行不入明细表，状态筛选不再给「已废止」项（选了必然为空）。
  const statusOptions = [
    { value: "all", label: "全部状态" },
    { value: "active", label: "生效中" },
  ]
  return {
    rows,
    summary,
    metrics,
    categoryOptions,
    subcategoryOptions,
    statusOptions,
  }
}

export type LedgerModel = ReturnType<typeof buildLedgerModel>

// ─────────────────────────────────────────────────────────────────────────
// Filter options & search (kept for callers that build their own model)
// ─────────────────────────────────────────────────────────────────────────

export function getLedgerSearchBlob(row: LedgerRow) {
  return [
    row.name,
    row.sku,
    row.grade,
    row.category,
    row.subcategory,
    row.replaces,
  ]
    .join(" ")
    .toLowerCase()
}

// ─────────────────────────────────────────────────────────────────────────
// Detail sheet: a single standard's real facts (no invented stock lots / moves)
// ─────────────────────────────────────────────────────────────────────────

export interface StandardFact {
  label: string
  value: ReactNode
  mono?: boolean
}

export function buildFacts(row: LedgerRow): StandardFact[] {
  return [
    { label: "标准编号", value: row.sku, mono: true },
    { label: "分类 / 类别", value: `${row.category} · ${row.subcategory}` },
    { label: "登记牌号", value: row.grade || "未登记" },
    { label: "生效日期", value: row.effectiveDate || "未登记" },
    { label: "替代标准", value: row.replaces || "无", mono: !!row.replaces },
    { label: "化学成分表", value: row.hasChem ? "已登记，可自动比对" : "未登记" },
    { label: "更新时间", value: row.updatedAt || "—" },
    {
      label: "原件文档",
      value: row.docId ? `已关联（第 ${row.docPage || "—"} 页）` : "未关联",
    },
  ]
}
