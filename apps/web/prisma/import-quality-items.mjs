// 一次性导入老项目 quality_test_items（检测项明细快照）到新后端。
//
// 为什么单独搬：老 quality_tests 只有「委托/样品/判定」，检测项名称、标准区间、
// 每个样品的实测值都在 quality_test_items.detail_json 里。新库此前没有这张表，
// 明细页只能实时问桥，而桥按 rowid 才带明细（全库仅 1,288 行有 rowid），历史批次
// 于是打不开。这份快照搬过来后，明细页先读库、桥只做兜底。
//
// 口径：detail_json 原样存（与桥 /lims/batch?detail=true 的 detail 同形状），
// 不重算、不洗数；重跑导入先清空本表。

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PrismaClient } from '@prisma/client'

const here = dirname(fileURLToPath(import.meta.url))
const apiDir = resolve(here, '..')
for (const line of readFileSync(resolve(apiDir, '.env'), 'utf8').split('\n')) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim())
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
}

const OLD_DB =
  process.env.OLD_PROCUREMENT_DB ??
  './data.sqlite'

const json = (sql) =>
  JSON.parse(
    execFileSync('sqlite3', [OLD_DB, '-json', sql], {
      encoding: 'utf8',
      maxBuffer: 600 * 1024 * 1024,
    }) || '[]'
  )

const prisma = new PrismaClient()
const rows = json(
  `SELECT batch, month, name, spec, factory, judge_date, result, status, detail_json, synced_at
   FROM quality_test_items`
)
console.log(`old items: ${rows.length}`)

const map = (r) => ({
  batch: String(r.batch ?? '').trim(),
  month: String(r.month ?? ''),
  name: String(r.name ?? ''),
  spec: String(r.spec ?? ''),
  factory: String(r.factory ?? ''),
  judgeDate: String(r.judge_date ?? ''),
  result: String(r.result ?? ''),
  status: String(r.status ?? ''),
  detailJson: String(r.detail_json ?? ''),
  syncedAt: String(r.synced_at ?? ''),
})

// 空 batch 是脏数据，主键会冲突，直接丢（实测老库没有，防一手）。
const data = rows.map(map).filter((r) => r.batch)
console.log(`to import: ${data.length}`)

await prisma.qualityTestItem.deleteMany()
const BATCH = 500
for (let i = 0; i < data.length; i += BATCH) {
  await prisma.qualityTestItem.createMany({ data: data.slice(i, i + BATCH) })
  if (i % 10000 === 0) console.log(`imported ${Math.min(i + BATCH, data.length)}`)
}

const total = await prisma.qualityTestItem.count()
const withJson = await prisma.qualityTestItem.count({
  where: { detailJson: { not: '' } },
})
console.log(`done: ${total} rows, ${withJson} with detail_json`)
await prisma.$disconnect()
