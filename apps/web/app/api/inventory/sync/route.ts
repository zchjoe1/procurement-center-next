import { NextResponse } from "next/server"

import { invalidateInventory } from "@/lib/inventory-rows"
import {
  getSyncState,
  syncInventory,
  type InventoryKind,
} from "@/lib/inventory-sync"
import { requireAdmin } from "@/lib/require-admin"
import { requireSession } from "@/lib/require-session"

/**
 * 库存同步（给库存页「上传同步」按钮用）。
 *
 * 直连 NC 桥写本地 inventory_item，不再代理老采购中心：
 * - `target=product` 单轮上桥约 21s，所以 POST 只发起不等结果，前端轮询 GET；
 * - `target=raw` 约 3s，POST 等跑完直接返回。
 *
 * 两条链路靠 inventory-sync 的内存锁互斥，重复点击返回「已在同步中」，
 * 不会叠着打桥。
 */

const NO_STORE = { "Cache-Control": "no-store" } as const

function readTarget(url: URL): InventoryKind {
  return (url.searchParams.get("target") ?? "product").toLowerCase() === "raw"
    ? "raw"
    : "product"
}

export async function POST(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const target = readTarget(new URL(request.url))

  try {
    if (target === "product") {
      // 发起后不 await：21s 的请求会把按钮卡到超时；前端靠 GET 轮询完成。
      // 后台任务跑完（DB 已整表替换）才清缓存：syncInventory 内部吞掉异常、
      // 以 ok 标识结果，所以这里按结果失效，不用等前端轮询到 running=false。
      void syncInventory(target).then((result) => {
        if (result.ok) invalidateInventory(target)
      })
      return NextResponse.json(
        {
          ok: true,
          target,
          running: true,
          message: "已发起同步，完成后会自动刷新",
        },
        { headers: NO_STORE }
      )
    }
    const result = await syncInventory(target)
    // 原材料同步 awaited 完成，返回前先清缓存，前端紧随其后的 reload 才是新数。
    if (result.ok) invalidateInventory(target)
    return NextResponse.json(
      {
        ok: result.ok,
        target,
        running: false,
        rows: result.rows,
        message: result.message,
      },
      { headers: NO_STORE }
    )
  } catch (error) {
    console.error("库存同步失败", error)
    return NextResponse.json(
      {
        ok: false,
        target,
        running: false,
        message: "同步失败，请稍后重试",
      },
      { headers: NO_STORE }
    )
  }
}

/** 轮询产品链路是否跑完；原材料那条同步返回即结束，前端不用调这个。 */
export async function GET(request: Request) {
  const denied = await requireSession(request)
  if (denied) return denied
  const target = readTarget(new URL(request.url))
  const state = getSyncState(target)
  return NextResponse.json(
    {
      ok: true,
      target,
      running: state.running,
      lastAt: state.lastAt,
      lastOkAt: state.lastOkAt,
      rows: state.lastRows,
      error: state.lastError,
    },
    { headers: NO_STORE }
  )
}
