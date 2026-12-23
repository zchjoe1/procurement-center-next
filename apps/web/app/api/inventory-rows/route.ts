import { NextRequest, NextResponse } from "next/server"

import { getInventoryRows } from "@/lib/inventory-rows"
import { PRIVATE_SHORT_CACHE } from "@/lib/http-cache"
import { requireSession } from "@/lib/require-session"

/** 库存行级取数口：服务端登录采购中心，逻辑与库存页 SSR 共用 lib。 */
export async function GET(request: NextRequest) {
  const denied = await requireSession(request)
  if (denied) return denied
  const params = request.nextUrl.searchParams
  const kind = params.get("kind") === "raw" ? "raw" : "product"
  const page = Number(params.get("page")) || 1
  const pageSize = Number(params.get("pageSize")) || 50
  const dir = params.get("dir")
  try {
    const payload = await getInventoryRows(kind, page, pageSize, {
      status: params.get("status") ?? undefined,
      category: params.get("category") ?? undefined,
      search: params.get("search") ?? undefined,
      sort: params.get("sort") ?? undefined,
      dir: dir === "asc" || dir === "desc" ? dir : undefined,
    })
    return NextResponse.json(payload, {
      headers: { "Cache-Control": PRIVATE_SHORT_CACHE },
    })
  } catch (error) {
    console.error("库存行取数失败", error)
    const message = "取数失败，请稍后重试"
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
