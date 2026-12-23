import { NextResponse } from "next/server"

import { getHomeKpi } from "@/lib/home-kpi"
import { PRIVATE_SHORT_CACHE } from "@/lib/http-cache"
import { requireSession } from "@/lib/require-session"

/**
 * 首页四卡汇总口：本地表算，不再代理老采购中心。
 *
 * 口径与老版工作台一致（见 lib/home-kpi.ts）：
 * - 原材料现存量用含留货口径（qtyTotal），需补货/接近安全用六档 status；
 * - 月采购额来自本地 purchase_invoice，带 NC 草稿态基础过滤；
 * - 较昨日库存变化来自每日总量快照表。
 *
 * 复用 lib/home-kpi.ts 的 5 分钟 globalThis 缓存，并在库存/发票同步后即时失效。
 */
export async function GET(request: Request) {
  const denied = await requireSession(request)
  if (denied) return denied
  try {
    const payload = await getHomeKpi()
    return NextResponse.json(payload, {
      headers: { "Cache-Control": PRIVATE_SHORT_CACHE },
    })
  } catch (error) {
    console.error("首页KPI取数失败", error)
    const message = "取数失败，请稍后重试"
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
