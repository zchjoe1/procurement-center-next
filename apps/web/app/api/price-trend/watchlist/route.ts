import { NextRequest, NextResponse } from "next/server"

import {
  addWatchMaterial,
  removeWatchMaterial,
  type WatchMutationResult,
} from "@/lib/price-trend"
import { requireAdmin } from "@/lib/require-admin"

/**
 * 价格趋势 · 盯盘清单增删（管理员专属）。
 *
 * 清单存 app_setting（key=price_trend_watchlist，JSON 字符串数组）；缺省 = 用
 * 近期采购额 Top 8 默认清单。POST 添加、DELETE 移出，body 均为 `{ name }`。
 * 写操作统一过 requireAdmin（未登录 401 / 非管理员 403），返回最新清单。
 */
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const NO_STORE = { "Cache-Control": "no-store" } as const

async function readName(request: NextRequest): Promise<string | null> {
  try {
    const body = (await request.json()) as { name?: unknown }
    if (typeof body?.name !== "string") return null
    const name = body.name.trim()
    return name && name.length <= 120 ? name : null
  } catch {
    return null
  }
}

function respond(result: WatchMutationResult) {
  if (result.ok) {
    return NextResponse.json(
      { ok: true, names: result.names },
      { headers: NO_STORE }
    )
  }
  return NextResponse.json(
    { ok: false, error: result.error },
    { status: result.status, headers: NO_STORE }
  )
}

export async function POST(request: NextRequest) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const name = await readName(request)
  if (!name) {
    return NextResponse.json(
      { ok: false, error: "缺少材料名" },
      { status: 400, headers: NO_STORE }
    )
  }
  try {
    return respond(await addWatchMaterial(name))
  } catch {
    return NextResponse.json(
      { ok: false, error: "添加失败，请稍后重试" },
      { status: 500, headers: NO_STORE }
    )
  }
}

export async function DELETE(request: NextRequest) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const name = await readName(request)
  if (!name) {
    return NextResponse.json(
      { ok: false, error: "缺少材料名" },
      { status: 400, headers: NO_STORE }
    )
  }
  try {
    return respond(await removeWatchMaterial(name))
  } catch {
    return NextResponse.json(
      { ok: false, error: "移除失败，请稍后重试" },
      { status: 500, headers: NO_STORE }
    )
  }
}
