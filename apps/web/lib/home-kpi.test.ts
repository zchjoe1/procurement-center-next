import { describe, expect, it } from "vitest"

import { prisma } from "./db"
import { getHomeKpi } from "./home-kpi"
import { hasBusinessData } from "./test-guard"

/**
 * 首页 KPI 本地口径的端到端断言（读本地库）。
 *
 * 对账基准：老系统 /api/stats 的 kpi 字段。注意老库 raw_materials 最后同步
 * 停在 2026-11-27（imported_at=2026-11-20），所以库存类数字与桥实时值有差异，
 * 这不是口径错 —— 新项目直连桥的数据更新。采购额两边一致。
 */
// 「输出完整契约」断言库内真实业务数据（月发票对账、六档非空），CI 空库无意义 → skip。
const itOnRealData = (await hasBusinessData()) ? it : it.skip

describe("首页 KPI（本地取数）", () => {
  itOnRealData("输出完整契约，采购额与老系统一致", async () => {
    const kpi = await getHomeKpi()
    const numericKeys = [
      "stockQty", "stockDelta", "sku", "zeroStock", "replenish", "gapTotal",
      "outCount", "lowCount", "nearSafety", "lowConcern", "watchQty",
      "monthPurchase", "mom", "yearTotal", "monthAvg",
    ] as const
    for (const key of numericKeys) {
      expect(Number.isFinite(kpi[key])).toBe(true)
    }
    expect(typeof kpi.momPartial).toBe("boolean")
    expect(typeof kpi.fetchedAt).toBe("string")
    // 月采购额与库内最新月发票对账（库会随同步更新，不写死快照值）。
    const monthly = await prisma.$queryRawUnsafe<{ ym: string; cents: bigint }[]>(
      `SELECT ym, SUM(total_amount_cents) AS cents FROM purchase_invoice
        WHERE (COALESCE(src,'') != 'nc' OR COALESCE(nc_status,'') IN ('2','3'))
        GROUP BY ym ORDER BY ym`
    )
    const latest = monthly[monthly.length - 1]
    expect(kpi.monthPurchase).toBe(
      Math.round((Number(latest.cents) / 1_000_000) * 10) / 10
    )
    expect(kpi.momPartial).toBe(
      latest.ym ===
        `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`
    )
    // 六档分出来：红=out+low，黄=warn，蓝=watch
    expect(kpi.replenish).toBe(kpi.outCount + kpi.lowCount)
    expect(kpi.lowConcern).toBeGreaterThan(0)
  })

  it("现存量按含留货口径（大于常规量）", async () => {
    const kpi = await getHomeKpi()
    // 与库内 qtyTotalKg 对账；含留货口径必须 ≥ 常规 qtyKg 口径。
    const rows = await prisma.inventoryItem.findMany({
      where: { kind: "raw" },
      select: { qtyKg: true, qtyTotalKg: true },
    })
    const totalTon =
      Math.round((rows.reduce((s, r) => s + r.qtyTotalKg, 0) / 1000) * 10) / 10
    const plainTon = rows.reduce((s, r) => s + r.qtyKg, 0) / 1000
    expect(kpi.stockQty).toBe(totalTon)
    expect(kpi.stockQty).toBeGreaterThanOrEqual(plainTon)
    expect(kpi.sku).toBe(rows.length)
  })
})
