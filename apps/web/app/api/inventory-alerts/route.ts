import { NextResponse } from "next/server"

import { getInventoryAlerts } from "@/lib/inventory-alerts"
import { PRIVATE_SHORT_CACHE } from "@/lib/http-cache"
import { requireSession } from "@/lib/require-session"

/**
 * 缺货补货队列取数口：原材料低于安全线的全部条目，按缺口排序。
 *
 * 取数逻辑（含 60s 缓存）已抽到 lib/inventory-alerts.ts，与首页 SSR 共用。
 * 本路由只保留 HTTP 语义：成功 200 + 短时私有缓存；取数失败 502。
 */
export async function GET(request: Request) {
  const denied = await requireSession(request)
  if (denied) return denied
  try {
    return NextResponse.json(await getInventoryAlerts(), {
      headers: { "Cache-Control": PRIVATE_SHORT_CACHE },
    })
  } catch (error) {
    console.error("缺货预警取数失败", error)
    const message = "取数失败，请稍后重试"
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
