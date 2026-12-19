import { PrismaClient } from "@prisma/client"

/**
 * Prisma 单例。
 *
 * ⛔ 在 Next 里必须走 globalThis 缓存：dev 模式每次热重载都会重新求值模块，
 *    直接 `new PrismaClient()` 会让连接数一路涨到报错（Too many connections /
 *    文件句柄耗尽），线上表现为「改了几次代码后接口全是 500」。
 *    生产环境进程只起一次，缓存与否都不影响，这里只在非生产写回全局。
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  })

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma
}
