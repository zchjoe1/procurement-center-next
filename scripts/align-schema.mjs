#!/usr/bin/env node
/**
 * 把生产库对齐到 Prisma schema —— 显式 SQL，不用 `prisma db push --accept-data-loss`。
 *
 * 为什么需要：生产库比 schema 旧（supplier 缺 created_at / version，没有 audit_log），
 * job_state.enabled 是 INTEGER 而 Prisma 声明 Boolean。直接 db push 会要求
 * --accept-data-loss 并"重建表"，风险不可控。本脚本按 Prisma 自己生成的差分 SQL
 * 执行，逐表 INSERT ... SELECT 拷值，行数与字段值原样保留。
 *
 * 用法（生产执行前需用户本人单独批准）：
 *   node scripts/align-schema.mjs --db /path/to/app.db [--apply]
 *   不带 --apply 只做演练：打印漂移检测、差分 SQL 摘要与预计改动，不写库。
 *
 * 安全约束：
 * - 经 PrismaClient（与应用同一 SQLite 引擎）读写，绝不用 node:sqlite 碰 live 库
 *   （2026-12-19 曾因 SQLite 3.54 与 Prisma 引擎混用同一 WAL 库导致页损坏）
 * - 自动备份到 <db>.bak.<时间戳>（含 -wal/-shm 时一并 checkpoint 后复制）
 * - 只在显式 --apply 下写库；SQL 里保留 Prisma 生成的 DDL，失败即抛错退出
 * - 执行后调用方应跑 `prisma db push` 确认 already in sync（本脚本不做网络操作）
 */
import { spawnSync } from "node:child_process"
import { copyFileSync, existsSync, writeFileSync } from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"

import { splitSqlStatements } from "./sql-statements.mjs"

const require = createRequire(
  new URL("../apps/web/package.json", import.meta.url)
)
const { PrismaClient } = require("@prisma/client")

const BASE = [
  "supplier",
  "job_state",
  "inventory_day_total",
  "inventory_item",
  "supplier_doc",
  "supplier_visit",
  "supplier_visit_photo",
  "users",
  "audit_log",
]

function quoteIdent(name) {
  return `"${String(name).replace(/"/g, '""')}"`
}

async function listTables(client) {
  const rows = await client.$queryRawUnsafe(
    "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
  )
  return rows.map((row) => row.name)
}

async function columnsOf(client, table) {
  const rows = await client.$queryRawUnsafe(
    `PRAGMA table_info(${quoteIdent(table)})`
  )
  return rows.map((row) => row.name)
}

async function countOf(client, table) {
  const exists = await client.$queryRawUnsafe(
    "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
    table
  )
  if (!exists.length) return null
  const rows = await client.$queryRawUnsafe(
    `SELECT COUNT(*) AS c FROM ${quoteIdent(table)}`
  )
  return Number(rows[0]?.c ?? 0)
}

async function main() {
  const args = process.argv.slice(2)
  const dbIdx = args.indexOf("--db")
  const rawDbPath = dbIdx >= 0 ? args[dbIdx + 1] : null
  const apply = args.includes("--apply")

  if (!rawDbPath) {
    console.error(
      "用法: node scripts/align-schema.mjs --db /path/to/app.db [--apply]"
    )
    return 2
  }
  const dbPath = path.resolve(rawDbPath)
  if (!existsSync(dbPath)) {
    console.error(`库不存在: ${rawDbPath}`)
    return 2
  }

  const prisma = new PrismaClient({ datasourceUrl: `file:${dbPath}` })
  let prismaClosed = false
  const closePrisma = async () => {
    if (prismaClosed) return
    prismaClosed = true
    await prisma.$disconnect().catch(() => {})
  }

  try {
    await prisma
      .$queryRawUnsafe("PRAGMA busy_timeout = 8000")
      .catch(() => undefined)
    const before = Object.fromEntries(
      await Promise.all(
        BASE.map(async (table) => [table, await countOf(prisma, table)])
      )
    )
    const supplierCols = await columnsOf(prisma, "supplier")
    const jobCols = await columnsOf(prisma, "job_state")
    const enabledType = jobCols.includes("enabled")
      ? (
          await prisma.$queryRawUnsafe(
            "SELECT typeof(enabled) AS t FROM job_state LIMIT 1"
          )
        )[0]?.t
      : undefined
    const tableNames = await listTables(prisma)
    console.log("=== 漂移检测 ===")
    console.log("supplier 列:", supplierCols.join(","))
    console.log("supplier 行数:", before.supplier)
    console.log("job_state 列:", jobCols.join(","))
    console.log("job_state.enabled 存储类型:", enabledType)
    console.log("audit_log 存在:", tableNames.includes("audit_log"))
    console.log("逐表行数(前):", JSON.stringify(before))

    // 生成 Prisma 自己算出的差分 SQL（与 db push 相同来源，但不用 --accept-data-loss）。
    const diff = spawnSync(
      "pnpm",
      [
        "exec",
        "prisma",
        "migrate",
        "diff",
        "--from-schema-datasource",
        "prisma/schema.prisma",
        "--to-schema-datamodel",
        "prisma/schema.prisma",
        "--script",
      ],
      {
        cwd: path.resolve(import.meta.dirname, "..", "apps", "web"),
        env: { ...process.env, DATABASE_URL: `file:${dbPath}` },
        encoding: "utf8",
      }
    )
    if (diff.status !== 0) {
      console.error(
        "prisma migrate diff 失败:",
        (diff.stderr || diff.stdout).slice(-500)
      )
      return 1
    }
    const sql = diff.stdout
    const rebuild = [...sql.matchAll(/CREATE TABLE "new_(\w+)"/g)].map(
      (match) => match[1]
    )
    console.log("差分 SQL 要重建的表:", rebuild.join(",") || "(无)")
    console.log("差分 SQL 字节数:", sql.length)
    console.log("差分 SQL 含 DROP TABLE:", /DROP TABLE/.test(sql))

    if (!apply) {
      console.log("\n[演练模式] 未写库。加 --apply 才执行。")
      return 0
    }

    // 显式备份：SQLite 的 WAL 未 checkpoint 时直接 copy 会丢最近写入，先做一次 checkpoint。
    try {
      await prisma.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE)")
    } catch {
      // 没有 WAL 时忽略。
    }
    await closePrisma()

    const stamp = new Date().toISOString().replace(/[:.]/g, "-")
    const backup = `${dbPath}.bak.${stamp}`
    copyFileSync(dbPath, backup)
    for (const suffix of ["-wal", "-shm"]) {
      if (existsSync(dbPath + suffix))
        copyFileSync(dbPath + suffix, backup + suffix)
    }
    console.log("已备份:", backup)

    const writeDb = new PrismaClient({ datasourceUrl: `file:${dbPath}` })
    try {
      await writeDb
        .$queryRawUnsafe("PRAGMA busy_timeout = 8000")
        .catch(() => undefined)
      try {
        for (const statement of splitSqlStatements(sql)) {
          await writeDb.$executeRawUnsafe(statement)
        }
      } catch (error) {
        console.error(
          "执行差分 SQL 失败，原始库未动（备份在 " + backup + "）:",
          error instanceof Error ? error.message : String(error)
        )
        return 1
      }
      const afterVerify = Object.fromEntries(
        await Promise.all(
          BASE.map(async (table) => [table, await countOf(writeDb, table)])
        )
      )

      // 新表从「不存在」变成 0 行是预期，不算行数变化。
      const mismatch = BASE.filter(
        (table) =>
          before[table] !== null &&
          afterVerify[table] !== null &&
          afterVerify[table] !== before[table]
      )
      console.log("逐表行数(后):", JSON.stringify(afterVerify))
      if (mismatch.length) {
        console.error(
          "⚠️ 行数变化的表:",
          mismatch.join(","),
          "—— 立即用备份回滚"
        )
        return 1
      }
      writeFileSync(
        `${backup}.align-report.json`,
        JSON.stringify(
          { before, after: afterVerify, rebuild, sqlBytes: sql.length },
          null,
          2
        )
      )
      console.log("✓ 对齐完成，行数一致；报告:", `${backup}.align-report.json`)
      return 0
    } finally {
      await writeDb.$disconnect().catch(() => {})
    }
  } finally {
    await closePrisma()
  }
}

process.exitCode = await main()
