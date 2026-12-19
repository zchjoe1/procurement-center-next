import { NextResponse } from "next/server"

import { prisma } from "@/lib/db"
import pkg from "../../../package.json"

/**
 * 健康检查：给 `pcn` 的就绪探测与容器 HEALTHCHECK 用，**匿名可访问**
 * （`proxy.ts` 的 PUBLIC_PATHS 已放行）。
 *
 * - 只用一次 `SELECT 1` 探活，不读业务表、不走缓存；
 * - 失败只回 `ok:false` + 503，不泄漏连接串、路径或错误堆栈；
 * - `version` 优先取部署注入的 GIT_SHA，本地没有则回 package.json 的版本号。
 */
export const dynamic = "force-dynamic"

/** 进程启动时刻；模块在服务启动时加载一次。 */
const startedAt = Date.now()

const VERSION = process.env.GIT_SHA || pkg.version

export async function GET() {
  const uptime = Math.round((Date.now() - startedAt) / 1000)
  try {
    await prisma.$queryRaw`SELECT 1`
    return NextResponse.json({ ok: true, version: VERSION, uptime, db: true })
  } catch {
    return NextResponse.json(
      { ok: false, version: VERSION, uptime, db: false },
      { status: 503 }
    )
  }
}
