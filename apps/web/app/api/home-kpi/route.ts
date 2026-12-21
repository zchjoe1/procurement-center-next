import { NextResponse } from "next/server"

import { getHomeKpi } from "@/lib/home-kpi"
import { PRIVATE_SHORT_CACHE } from "@/lib/http-cache"

/**
 * 首页四卡汇总口：本地表算，不再代理老采购中心。
 *
 * 口径与老版工作台一致（见 lib/home-kpi.ts）：
 * - 原材料现存量用含留货口径（qtyTotal），需补货/接近安全用六档 status；
 * - 月采购额来自本地 purchase_invoice，带 NC 草稿态基础过滤；
 * - 较昨日库存变化来自每日总量快照表。
 *
 * 60s 缓存挡住连续刷新；库存/发票同步后最多 60s 可见新数。
 */
const TTL_MS = 60 * 1000

let store: { at: number; payload: Awaited<ReturnType<typeof getHomeKpi>> } | null = null

export async function GET() {
  try {
    if (!store || Date.now() - store.at > TTL_MS) {
      store = { at: Date.now(), payload: await getHomeKpi() }
    }
    return NextResponse.json(store.payload, {
      headers: { "Cache-Control": PRIVATE_SHORT_CACHE },
    })
  } catch (error) {
    console.error("首页KPI取数失败", error)
    const message = "取数失败，请稍后重试"
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
