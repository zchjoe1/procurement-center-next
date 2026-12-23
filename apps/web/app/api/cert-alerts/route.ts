import { NextResponse } from "next/server"

import { getCertAlerts } from "@/lib/cert-alerts"
import { PRIVATE_SHORT_CACHE } from "@/lib/http-cache"
import { requireSession } from "@/lib/require-session"

/**
 * 供应商资质到期取数口（HTTP 包装，实现与缓存见 lib/cert-alerts.ts）。
 *
 * 首页改服务端预取（P2-4）后，这里主要留给手动刷新与外部调用。
 * 数据 5 分钟才变一次：加短时私有缓存，浏览器不必每次刷新都打回 Next。
 */
export async function GET(request: Request) {
  const denied = await requireSession(request)
  if (denied) return denied
  try {
    const payload = await getCertAlerts()
    return NextResponse.json(payload, {
      headers: { "Cache-Control": PRIVATE_SHORT_CACHE },
    })
  } catch (error) {
    console.error("资质预警取数失败", error)
    const message = "取数失败，请稍后重试"
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
