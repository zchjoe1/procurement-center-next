import type { Metadata } from "next"

import { getNavItem } from "@/components/app-shell/data"
import { ProjectBudget } from "@/features/budgets/components/project-budget"
import { getInventoryRows } from "@/lib/inventory-rows"

const PAGE = getNavItem("/inventory/material")

export const metadata: Metadata = {
  title: PAGE.title,
  description: PAGE.description,
}

// 材料库存页用 ReUI data-grid-advanced-27（Project Budget）的版式：
// 分组树 + 四张 KPI 磁贴 + 分组行 + 底部合计。字段语义与库存一一对应
// （分组=品类、Line=物料、Basis=规格、Budget=安全库存、Actual=现存、
// Spent%=覆盖率、Forecast=建议采购、Over/Under=缺口）。
//
// ✅ 现状（2026-12-07 校正）：表格已接真数据——服务端 `getInventoryRows("raw")`
// 直读 Prisma 的 inventory_item，单元格里的物料名/规格/安全库存/现存/缺口
// 全部来自真实库存（不再是 block 自带的英文预算演示值）。
//
// 上一版是 data-grid-advanced-28（Invoice Manager 催收表）：表头换成了库存
// 名词，但格子内容是客户名、逾期天数、催收状态，语义对不上，故整体替换。
//
// md 以上高度交给 shell（与 budgets 原页一致）：表格撑满剩余高度、行在内部
// 滚动、列头与合计行常驻。md 以下整页滚动，同原 block。h1 只给屏幕阅读器。
export default async function ReceivablesPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>
} = {}) {
  const { q } = (await searchParams) ?? {}
  const initialData = await getInventoryRows("raw", 1, 50).catch(
    () => undefined
  )
  return (
    <div className="flex w-full flex-1 items-start justify-center md:min-h-120 md:basis-0">
      <h1 className="sr-only">{PAGE.title}</h1>
      <ProjectBudget
        key={typeof q === "string" ? q : ""}
        title={PAGE.title}
        description="原材料现存数量、安全库存与采购缺口"
        inventory
        material
        initialData={initialData}
        initialSearch={typeof q === "string" ? q : ""}
      />
    </div>
  )
}
