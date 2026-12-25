import { NextRequest, NextResponse } from "next/server"

import { NO_STORE, PRIVATE_SHORT_CACHE } from "@/lib/http-cache"
import { getPriceDrill } from "@/lib/price-trend"
import { requireSession } from "@/lib/require-session"

/**
 * 价格趋势 · 单材料下钻查询（只读，登录即可；与 proxy 构成双重防线）。
 *
 * GET /api/price-trend/material?name=萤石&basis=tax|net
 * 返回 PriceDrill（近 12 月量价走势 + 成本指标）；材料不在指数样本内或近 12 月
 * 无成交 → 404。不读写盯盘清单，普通用户也能查任意样本材料。
 */
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const NO_STORE_HEADERS = { "Cache-Control": NO_STORE } as const

export async function GET(request: NextRequest) {
  const denied = await requireSession(request)
  if (denied) return denied
  const name = (request.nextUrl.searchParams.get("name") ?? "").trim()
  if (!name || name.length > 120) {
    return NextResponse.json(
      { ok: false, error: "缺少材料名" },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }
  const basisParam = request.nextUrl.searchParams.get("basis")
  const basis = basisParam === "net" ? "net" : "tax"
  try {
    const drill = await getPriceDrill(name, { basis })
    if (!drill) {
      return NextResponse.json(
        { ok: false, error: "该材料不在指数样本内或近 12 月无成交" },
        { status: 404, headers: NO_STORE_HEADERS }
      )
    }
    return NextResponse.json(drill, {
      headers: { "Cache-Control": PRIVATE_SHORT_CACHE },
    })
  } catch {
    return NextResponse.json(
      { ok: false, error: "查询失败，请稍后重试" },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
