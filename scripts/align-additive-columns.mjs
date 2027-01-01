#!/usr/bin/env node
/**
 * 容器启动前的加法列预对齐（幂等）：只给 users 补已知加法列。
 *
 * ⛔ 2026-12-19 生产事故：容器内 node:sqlite 的 SQLite 3.54 与 Prisma 引擎版本
 *    不一致，同时打开同一 WAL 库导致页损坏。这里必须经 PrismaClient（与应用
 *    同一 SQLite 引擎）读写，绝不用 node:sqlite 碰 live 库。
 *
 * 只做 ALTER TABLE ADD COLUMN，不删不改任何既有列；列清单与
 * apps/web/lib/user-columns.ts 保持一致。
 */
import { existsSync } from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
import { pathToFileURL } from "node:url"

export const ADDITIVE_USER_COLUMNS = [
  { name: "nc_person", ddl: "TEXT NOT NULL DEFAULT ''" },
  { name: "email", ddl: "TEXT NOT NULL DEFAULT ''" },
  { name: "avatar", ddl: "TEXT NOT NULL DEFAULT ''" },
  { name: "last_login_ip", ddl: "TEXT NOT NULL DEFAULT ''" },
]

function loadPrismaClient() {
  const candidates = [
    // 仓库内 scripts/ 与镜像内 /app/scripts/；也兼容脚本放在 /app 根目录。
    new URL("../apps/web/package.json", import.meta.url),
    new URL("./apps/web/package.json", import.meta.url),
    new URL("../package.json", import.meta.url),
    // 生产镜像的 standalone 产物只把依赖提升到 pnpm 虚拟 store，根 node_modules
    // 下没有 @prisma/client 符号链接（Next 自己用 .next/node_modules 别名解析）。
    new URL("../node_modules/.pnpm/node_modules/package.json", import.meta.url),
    new URL("./node_modules/.pnpm/node_modules/package.json", import.meta.url),
  ]
  let lastError
  for (const base of candidates) {
    try {
      const require = createRequire(base)
      const mod = require("@prisma/client")
      if (mod?.PrismaClient) return mod.PrismaClient
    } catch (error) {
      lastError = error
    }
  }
  throw new Error(
    `加载 @prisma/client 失败：${lastError instanceof Error ? lastError.message : "未找到"}`
  )
}

function resolveDbFile(explicitPath) {
  if (explicitPath) return path.resolve(explicitPath)
  const url = process.env.DATABASE_URL || ""
  if (!url.startsWith("file:")) return null
  const raw = url.slice(5).split("?")[0]
  if (!raw || raw === ":memory:") return null
  return path.resolve(raw)
}

/**
 * 对齐 users 的四个加法列。库文件不存在 / 没有 users 表时直接返回，不创建库。
 * 返回本次新增的列名，便于测试和日志确认幂等性。
 */
export async function alignAdditiveUserColumns(options = {}) {
  const file = resolveDbFile(options.dbPath)
  if (!file || file === ":memory:" || !existsSync(file)) return { changed: [] }

  const PrismaClient = loadPrismaClient()
  const prisma = new PrismaClient({ datasourceUrl: `file:${file}` })
  try {
    await prisma
      .$queryRawUnsafe("PRAGMA busy_timeout = 8000")
      .catch(() => undefined)
    const tables = await prisma.$queryRawUnsafe(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='users'"
    )
    if (!tables.length) return { changed: [] }

    const cols = await prisma.$queryRawUnsafe('PRAGMA table_info("users")')
    const have = new Set(cols.map((col) => col.name))
    const changed = []
    for (const column of ADDITIVE_USER_COLUMNS) {
      if (have.has(column.name)) continue
      if (!/^[a-z_][a-z0-9_]*$/.test(column.name)) {
        throw new Error(`非法列名：${column.name}`)
      }
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "users" ADD COLUMN "${column.name}" ${column.ddl}`
      )
      changed.push(column.name)
    }
    return { changed }
  } finally {
    await prisma.$disconnect().catch(() => {})
  }
}

async function main() {
  const args = process.argv.slice(2)
  const dbIdx = args.indexOf("--db")
  const explicitPath = dbIdx >= 0 ? args[dbIdx + 1] : undefined
  if (dbIdx >= 0 && (!explicitPath || explicitPath.startsWith("--"))) {
    console.error(
      "用法: node scripts/align-additive-columns.mjs [--db /path/to/app.db]"
    )
    return 2
  }
  try {
    const { changed } = await alignAdditiveUserColumns({
      dbPath: explicitPath,
    })
    if (changed.length) {
      console.log(`[migrate] 已预对齐 users 加法列：${changed.join(", ")}`)
    }
    return 0
  } catch (error) {
    console.error(
      `[migrate] ✗ 预对齐 users 加法列失败：${error instanceof Error ? error.message : String(error)}`
    )
    return 1
  }
}

const invokedDirectly =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
if (invokedDirectly) process.exitCode = await main()
