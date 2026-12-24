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
 * - 写库前自动备份 <db>.bak.<时间戳>（含 -wal/-shm 一并复制）
 * - 幂等：修完后重跑输出 0 条异常
 */
import { copyFileSync, existsSync } from "node:fs"
import { createRequire } from "node:module"

import { findCategoryMismatches } from "../apps/web/lib/standards-upload.ts"

const require = createRequire(import.meta.url)
const { DatabaseSync } = require("node:sqlite")

const args = process.argv.slice(2)
const dbIdx = args.indexOf("--db")
const dbPath =
  dbIdx >= 0
    ? args[dbIdx + 1]
    : new URL("../apps/web/data/app.db", import.meta.url).pathname
const apply = args.includes("--apply")

if (!existsSync(dbPath)) {
  console.error(`找不到数据库：${dbPath}`)
  process.exit(1)
}

const db = new DatabaseSync(dbPath)
const rows = db
  .prepare(
    "SELECT id, material_name, applicable_scope, category FROM material_standard"
  )
  .all()
  .map((r) => ({
    id: Number(r.id),
    materialName: String(r.material_name ?? ""),
    applicableScope: String(r.applicable_scope ?? ""),
    category: String(r.category ?? ""),
  }))

const mismatches = findCategoryMismatches(rows)
console.log(`巡检 ${rows.length} 条标准，发现 ${mismatches.length} 条分类异常：`)
for (const m of mismatches) {
  console.log(`  #${m.id} ${m.materialName}：${m.category} → ${m.expected}`)
}

if (!mismatches.length) {
  db.close()
  process.exit(0)
}

if (!apply) {
  console.log("演练模式：加 --apply 才写库。")
  db.close()
  process.exit(1)
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-")
for (const suffix of ["", "-wal", "-shm"]) {
  const src = `${dbPath}${suffix}`
  if (existsSync(src)) copyFileSync(src, `${dbPath}.bak.${stamp}${suffix}`)
}
console.log(`已备份至 ${dbPath}.bak.${stamp}`)

const stmt = db.prepare(
  "UPDATE material_standard SET category = ? WHERE id = ? AND category = '药芯焊丝'"
)
let changed = 0
for (const m of mismatches) {
  changed += stmt.run(m.expected, m.id).changes
}
db.close()
console.log(`已修正 ${changed} 条。`)
process.exit(changed === mismatches.length ? 0 : 1)
