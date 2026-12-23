import { PrismaClient } from "@prisma/client"

/**
 * Prisma 单例。
 *
 * ⛔ 在 Next 里必须走 globalThis 缓存：dev 模式每次热重载都会重新求值模块，
 *    直接 `new PrismaClient()` 会让连接数一路涨到报错（Too many connections /
 *    文件句柄耗尽），线上表现为「改了几次代码后接口全是 500」。
 *    生产环境进程只起一次，缓存与否都不影响，这里只在非生产写回全局。
 *
 * ⛔ SQLite 并发参数（WAL + busy_timeout + synchronous=NORMAL）必须走同一个
 *    Prisma 引擎连接初始化，绝不用 node:sqlite 碰 live 库（见 lib/db-backup.ts）。
 */
export type SqlitePragmaState = {
  busyTimeout: number
  journalMode: string
  synchronous: "NORMAL"
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient
  sqlitePragmaReady?: Promise<SqlitePragmaState | null>
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  })

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma
}

async function applySqlitePragmas(
  client: PrismaClient
): Promise<SqlitePragmaState> {
  // 先设 busy_timeout，避免切 WAL 获取短暂排他锁时与并发连接冲突报 SQLITE_BUSY。
  // PRAGMA busy_timeout / journal_mode 会返回行，Prisma 下必须走 $queryRawUnsafe。
  const timeoutRows = await client.$queryRawUnsafe<
    { timeout?: bigint | number }[]
  >("PRAGMA busy_timeout = 5000")
  const modeRows = await client.$queryRawUnsafe<{ journal_mode?: string }[]>(
    "PRAGMA journal_mode = WAL"
  )
  await client.$executeRawUnsafe("PRAGMA synchronous = NORMAL")
  return {
    busyTimeout: Number(timeoutRows[0]?.timeout ?? 5000),
    journalMode: String(modeRows[0]?.journal_mode ?? "").toLowerCase(),
    synchronous: "NORMAL",
  }
}

/**
 * 幂等初始化 SQLite 并发参数（busy_timeout=5000 / journal_mode=WAL / synchronous=NORMAL）。
 * - 默认对全局 prisma 单例只执行一次（结果缓存在 globalThis，HMR 安全）；失败则清除缓存允许重试。
 * - 传入独立 PrismaClient 时直接对该客户端执行（供隔离单测使用）。
 */
export function ensureSqlitePragmas(
  client: PrismaClient = prisma
): Promise<SqlitePragmaState | null> {
  if (client !== prisma) {
    return applySqlitePragmas(client)
  }
  if (!globalForPrisma.sqlitePragmaReady) {
    globalForPrisma.sqlitePragmaReady = applySqlitePragmas(prisma).catch(
      (error) => {
        globalForPrisma.sqlitePragmaReady = undefined
        console.warn(
          "[db] SQLite PRAGMA 初始化失败（稍后重试）：",
          error instanceof Error ? error.message : String(error)
        )
        return null
      }
    )
  }
  return globalForPrisma.sqlitePragmaReady
}

// 非构建期、Node 运行时自动触发一次初始化；next build 阶段可能尚未挂载本地库，跳过以免噪音。
if (
  typeof window === "undefined" &&
  process.env.NEXT_PHASE !== "phase-production-build"
) {
  void ensureSqlitePragmas()
}
