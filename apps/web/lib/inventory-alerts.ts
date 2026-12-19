import type { StockoutPayload, StockoutRow } from "@/features/dashboard/ops-types"

import { prisma } from "./db"
import { getSyncState } from "./inventory-sync"

/**
 * 缺货补货队列取数：原材料低于安全线的全部条目，按缺口排序。
 *
 * 从 /api/inventory-alerts/route.ts 抽到 lib，供 API 路由与首页 SSR 共用同一份
 * 取数口径与 60s 模块缓存（原路由的 TTL、排序、字段、同步时间一并搬过来）。
 *
 * 数据读本地 inventory_item（kind=raw），口径与老系统 `status=alert`
 * （out 缺货 + low 不足）一致；排序缺货优先、缺口大的在前，同缺口按名称，
 * 保证刷新前后顺序稳定。
 *
 * 库存由 NC 桥定时同步（30min），60s 缓存足够挡住连续刷新。
 */

const TTL_MS = 60 * 1000

let store: { at: number; payload: StockoutPayload } | null = null

function buildPayload(
  rows: StockoutRow[],
  updatedAt: string | null
): StockoutPayload {
  rows.sort((a, b) => {
    if (a.status !== b.status) return a.status === "out" ? -1 : 1
    if (b.gap !== a.gap) return b.gap - a.gap
    return a.name.localeCompare(b.name, "zh-CN")
  })
  return {
    rows,
    total: rows.length,
    outCount: rows.filter((r) => r.status === "out").length,
    lowCount: rows.filter((r) => r.status === "low").length,
    gapTotal: +rows.reduce((sum, r) => sum + r.gap, 0).toFixed(1),
    updatedAt,
    fetchedAt: new Date().toISOString(),
  }
}

/** 有缓存就返回缓存，过期才查库；调用方（路由/页面）各自 .catch 降级。 */
export async function getInventoryAlerts(): Promise<StockoutPayload> {
  if (!store || Date.now() - store.at > TTL_MS) {
    const items = await prisma.inventoryItem.findMany({
      where: { kind: "raw", status: { in: ["out", "low"] } },
    })
    const rows: StockoutRow[] = items.map((item) => ({
      id: Math.abs(
        [...item.code].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0)
      ),
      code: item.code,
      name: item.name,
      spec: item.spec,
      category: item.category,
      unit: item.unit || "吨",
      qty: item.qtyKg / 1000,
      safety: item.safetyKg / 1000,
      gap: item.gapKg / 1000,
      // 建议采购量 = 缺口向上取整到经济批量（老系统 suggestQty 口径）。
      suggest:
        item.batchKg > 0
          ? Math.ceil(item.gapKg / item.batchKg) * item.batchKg / 1000
          : Math.round((item.gapKg / 1000) * 10) / 10,
      // 本地表没有库存天数/本月出入库（老系统也是本地补录或 0），留空。
      invDays: null,
      outMonth: item.outQtyKg / 1000,
      inMonth: 0,
      status: item.status === "out" ? "out" : "low",
    }))
    store = {
      at: Date.now(),
      payload: buildPayload(rows, getSyncState("raw").lastOkAt),
    }
  }
  return store.payload
}
