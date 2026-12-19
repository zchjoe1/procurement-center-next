import type { StandardRow } from "@/lib/standards-data"
import { StandardsHealthBar } from "@/features/standards-library/standards-health-bar"

import { buildLedgerModel } from "./data"
import { InventoryMetricsRow } from "./inventory-metrics-row"
import { StockLedgerGrid } from "./stock-ledger-grid"

/**
 * 标准知识库清单：整块接 ReUI `solution-inventory-2` 的台账版式。
 * 仓储语义（SKU / 库位 / 成本 / 库存流水）全部换成标准库真数据：
 * 材料 / 标准号 / 分类 / 类别 / 牌号 / 日期 / 状态，动作为行内跳转详情与勾选后导出。
 * 模板自带的健康长条按老板要求加回（2026-12-05）：四卡 + 长条同组，下面才是表格。
 */
export function StockLedger({
  rows,
  // 上传入口默认对所有登录用户开放；后续做权限分配时由调用方传 false 收起。
  canUpload = true,
}: {
  rows: StandardRow[]
  canUpload?: boolean
}) {
  const model = buildLedgerModel(rows)

  return (
    <div className="@container mx-auto flex w-full flex-col gap-6">
      <div className="flex flex-col gap-4">
        <InventoryMetricsRow metrics={model.metrics} ariaLabel="标准库概览" />
        <StandardsHealthBar summary={model.summary} />
      </div>
      <StockLedgerGrid model={model} canUpload={canUpload} />
    </div>
  )
}
