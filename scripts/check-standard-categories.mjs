#!/usr/bin/env node
/**
 * 标准大类一致性巡检 / 存量清洗（唯一真源 apps/web/lib/standards-upload.ts）。
 *
 * 用法：
 *   node scripts/check-standard-categories.mjs [--db /path/to/app.db] [--apply]
 *   不带 --apply 只演练：打印异常与预计改动，不写库；异常非空时退出码 1。
 *   --apply 才写库，且只修「误判为药芯焊丝、命名与适用范围均无依据」的单向异常。
 *
 * 安全约束：
 * - 复用 findCategoryMismatches 纯函数，不另起一套判定规则
 * - 经 PrismaClient（与应用同一 SQLite 引擎）读写，绝不用 node:sqlite 碰 live 库
 * - 写库前用 VACUUM INTO 生成一致快照备份 <db>.bak.<时间戳>
 * - 幂等：修完后重跑输出 0 条异常
 */
import { existsSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

import { findCategoryMismatches } from "../apps/web/lib/standards-upload.ts"

const require = createRequire(new URL("../apps/web/package.json", import.meta.url))
const { PrismaClient } = require("@prisma/client")

const args = process.argv.slice(2)
const dbIdx = args.indexOf("--db")
let dbPath = new URL("../apps/web/data/app.db", import.meta.url).pathname
if (dbIdx >= 0) {
  const value = args[dbIdx + 1]
  if (!value || value.startsWith("--")) {
    console.error(
      "用法: node scripts/check-standard-categories.mjs [--db /path/to/app.db] [--apply]"
    )
    process.exit(2)
  }
  dbPath = path.resolve(value)
}
const apply = args.includes("--apply")

if (!existsSync(dbPath)) {
  console.error(`找不到数据库：${dbPath}`)
  process.exit(1)
}

const prisma = new PrismaClient({ datasourceUrl: `file:${dbPath}` })
try {
  await prisma.$queryRawUnsafe("PRAGMA busy_timeout = 8000").catch(() => undefined)
  const rawRows = await prisma.materialStandard.findMany({
    select: {
      id: true,
      materialName: true,
      applicableScope: true,
      category: true,
    },
  })
  const rows = rawRows.map((r) => ({
    id: Number(r.id),
    materialName: String(r.materialName ?? ""),
    applicableScope: String(r.applicableScope ?? ""),
    category: String(r.category ?? ""),
  }))

  const mismatches = findCategoryMismatches(rows)
  console.log(`巡检 ${rows.length} 条标准，发现 ${mismatches.length} 条分类异常：`)
  for (const m of mismatches) {
    console.log(`  #${m.id} ${m.materialName}：${m.category} → ${m.expected}`)
  }

  if (!mismatches.length) {
    process.exitCode = 0
  } else if (!apply) {
    console.log("演练模式：加 --apply 才写库。")
    process.exitCode = 1
  } else {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-")
    const backupPath = `${dbPath}.bak.${stamp}`
    await prisma.$executeRawUnsafe(
      `VACUUM INTO '${backupPath.replace(/'/g, "''")}'`
    )
    console.log(`已通过 VACUUM INTO 备份至 ${backupPath}`)

    let changed = 0
    await prisma.$transaction(async (tx) => {
      for (const m of mismatches) {
        const res = await tx.materialStandard.updateMany({
          where: { id: m.id, category: "药芯焊丝" },
          data: { category: m.expected },
        })
        changed += res.count
      }
    })
    console.log(`已修正 ${changed} 条。`)
    process.exitCode = changed === mismatches.length ? 0 : 1
  }
} finally {
  await prisma.$disconnect()
}
