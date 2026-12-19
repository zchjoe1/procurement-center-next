import { NextResponse } from "next/server"

import { invalidateQualitySnapshot } from "@/lib/quality-data"
import { syncQuality } from "@/lib/quality-sync"
import { requireAdmin } from "@/lib/require-admin"

/**
 * 手动触发 LIMS 桥增量同步（仅管理员）。
 *
 * ⛔ 同步是写操作，只挂 POST；GET 一律 405，避免爬虫/预取把同步打起来。
 * 失败返回 { ok:false, message } 而不是 5xx —— 调度方看 ok 字段即可，
 * 页面也不会因为一次桥抖动被 500 打挂。
 * 外部调度须带管理员会话：handler 内再查 role，proxy 只挡登录。
 */
export async function POST(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  try {
    const result = await syncQuality()
    // 落库成功就丢掉快照缓存，保证「同步完刷新即见新数据」。
    if (result.ok) invalidateQualitySnapshot()
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    console.error("质量同步失败", error)
    const message = "同步失败，请稍后重试"
    return NextResponse.json({ ok: false, inserted: 0, message })
  }
}
