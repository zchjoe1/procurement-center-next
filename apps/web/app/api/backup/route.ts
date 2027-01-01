import { NextRequest, NextResponse } from "next/server"

import { listBackupListing, runDbBackup } from "@/lib/db-backup"
import { NO_STORE } from "@/lib/http-cache"
import { requireAdmin } from "@/lib/require-admin"

/**
 * 数据备份管理（系统设置页「数据备份」板块）。仅管理员。
 *
 * GET：备份目录、保留天数、份数、总占用、每份大小与时间（只读目录）。
 * POST：立即执行一次 runDbBackup（当日已有快照则按既有幂等语义跳过并说明）。
 */
export const dynamic = "force-dynamic"

const NO_STORE_HEADERS = { "Cache-Control": NO_STORE } as const

export async function GET(request: NextRequest) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const listing = listBackupListing()
  return NextResponse.json({ ok: true, ...listing }, { headers: NO_STORE_HEADERS })
}

export async function POST(request: NextRequest) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const result = await runDbBackup()
  return NextResponse.json(
    {
      ok: result.ok,
      message: result.message,
      skipped: Boolean(result.skipped),
      busy: Boolean(result.busy),
      file: result.file ?? "",
      count: result.count ?? 0,
      ...(result.ok ? {} : { error: result.message }),
    },
    { status: result.busy ? 409 : result.ok ? 200 : 500, headers: NO_STORE_HEADERS }
  )
}
