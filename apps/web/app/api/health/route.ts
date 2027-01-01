import { NextResponse } from "next/server"

import { prisma } from "@/lib/db"
import pkg from "../../../package.json"

/**
 * 健康检查：给 `pcn` 的就绪探测与容器 HEALTHCHECK 用，**匿名可访问**
 * （`proxy.ts` 的 PUBLIC_PATHS 已放行）。
 *
 * - 只用一次 `SELECT 1` 探活，不读业务表、不走缓存；
 * - 失败只回 `ok:false` + 503，不泄漏连接串、路径或错误堆栈；
 * - `version` 取构建时内联的 GIT_SHA（next.config.ts → PCN_BUILD_SHA），
 *   运行时容器 env 不参与；本地/未传 GIT_SHA 时回 package.json 的版本号。
 */
export const dynamic = "force-dynamic"

/** 进程启动时刻；模块在服务启动时加载一次。 */
const startedAt = Date.now()

/**
 * 构建时值由 Next 在打包时替换为字面量；测试/dev 环境没有构建值时回退版本号。
 * 这里故意不读 process.env.GIT_SHA：dc 重建容器会继承旧容器的 GIT_SHA。
 */
function versionOf(buildSha: string | undefined): string {
  const sha = buildSha?.trim()
  return sha && sha.toLowerCase() !== "unknown" ? sha : pkg.version
}

const VERSION = versionOf(process.env.PCN_BUILD_SHA)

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
