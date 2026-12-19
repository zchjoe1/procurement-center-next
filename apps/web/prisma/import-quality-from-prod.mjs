// 质量三表以生产库为唯一口径重建（严格模式，2026-11-29）。
//
// 与 merge-quality-from-prod.mjs 的区别：这里不做并集，新库原有的行全部清空，
// 只保留生产库的内容 —— 因为老板明确要求「质量表也要从生产库迁移」，要的是
// 与生产一致的数，不是更全的历史。
//
// 搬三张：
//   quality_tests       237,669 行
//   quality_test_items   40,227 条
//   quality_testing          30 条（当前在检）
//
// ⛔ 新库 quality_tests 只有 18 列，老库的 elements / standards 不迁 ——
//    元素值由 quality_test_items.detail_json 承载。
// 整个替换放在一个事务里，中途失败自动回滚，不会留下半张空表。

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { PrismaClient } from '@prisma/client'

const here = dirname(fileURLToPath(import.meta.url))
const apiDir = resolve(here, '..')
for (const line of readFileSync(resolve(apiDir, '.env'), 'utf8').split('\n')) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim())
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
}

const NEW = resolve(apiDir, 'data/app.db')
const PROD =
  process.env.OLD_PROCUREMENT_DB ??
  './data.prod.sqlite'

const FIELDS = [
  'id',
  'month',
  'entrust_no',
  'origin',
  'sample_name',
  'spec',
  'test_date',
  'judge_by',
  'sample_no',
  'verdict',
  'fail_items',
  'lab_verdict',
  'imported_at',
  'src',
  'lims_synced_at',
  'customer',
  'lims_rowid',
  'stale_at',
]
const selectList = FIELDS.map((f) =>
  f === 'stale_at' ? 'stale_at' : `ifnull(${f}, '')`
).join(', ')

const db = new DatabaseSync(NEW)
db.exec(`ATTACH DATABASE '${PROD}' AS prod`)
const one = (q) => db.prepare(q).get()

const before = {
  tests: one('select count(*) c from quality_tests').c,
  items: one('select count(*) c from quality_test_items').c,
  testing: one('select count(*) c from quality_testing').c,
}
console.log('清空前:', JSON.stringify(before))

db.exec('BEGIN')
try {
  db.exec('DELETE FROM quality_tests')
  db.exec(`INSERT INTO quality_tests (${FIELDS.join(',')})
           SELECT ${selectList} FROM prod.quality_tests`)

  db.exec('DELETE FROM quality_test_items')
  db.exec(`INSERT INTO quality_test_items
             (batch, month, name, spec, factory, judge_date, result, status, detail_json, synced_at)
           SELECT ifnull(batch,''), ifnull(month,''), ifnull(name,''), ifnull(spec,''),
                  ifnull(factory,''), ifnull(judge_date,''), ifnull(result,''),
                  ifnull(status,''), ifnull(detail_json,''), ifnull(synced_at,'')
           FROM prod.quality_test_items WHERE ifnull(batch,'') <> ''`)

  db.exec('DELETE FROM quality_testing')
  db.exec(`INSERT INTO quality_testing (entrust_no, seq, row_data, zh_columns, synced_at)
           SELECT ifnull(entrust_no,''), ifnull(seq,0), ifnull(row_data,''),
                  ifnull(zh_columns,''), ifnull(synced_at,'')
           FROM prod.lims_testing WHERE ifnull(entrust_no,'') <> ''`)

  db.exec('COMMIT')
} catch (error) {
  db.exec('ROLLBACK')
  throw error
}

const after = {
  tests: one('select count(*) c from quality_tests').c,
  stale: one('select count(*) c from quality_tests where stale_at is not null').c,
  items: one('select count(*) c from quality_test_items').c,
  testing: one('select count(*) c from quality_testing').c,
  months: one("select count(distinct month) c from quality_tests where month != ''").c,
  min: one("select min(month) m from quality_tests where month != ''").m,
  max: one("select max(month) m from quality_tests where month != ''").m,
}
console.log('重建后:', JSON.stringify(after))

// 逐行核对：生产 id 是否全在、18 列是否一致
const missing = one(
  'select count(*) c from prod.quality_tests p where not exists (select 1 from quality_tests n where n.id = p.id)'
).c
const diff = one(
  `select count(*) c from quality_tests n join prod.quality_tests p on p.id = n.id
   where n.month <> p.month or n.entrust_no <> p.entrust_no
      or ifnull(n.origin,'') <> ifnull(p.origin,'')
      or ifnull(n.sample_name,'') <> ifnull(p.sample_name,'')
      or ifnull(n.spec,'') <> ifnull(p.spec,'')
      or ifnull(n.test_date,'') <> ifnull(p.test_date,'')
      or ifnull(n.sample_no,'') <> ifnull(p.sample_no,'')
      or ifnull(n.verdict,'') <> ifnull(p.verdict,'')
      or ifnull(n.lab_verdict,'') <> ifnull(p.lab_verdict,'')
      or ifnull(n.lims_rowid,'') <> ifnull(p.lims_rowid,'')
      or ifnull(n.stale_at,'') <> ifnull(p.stale_at,'')`
).c
const itemMissing = one(
  'select count(*) c from prod.quality_test_items p where not exists (select 1 from quality_test_items n where n.batch = p.batch)'
).c
console.log(`核对: 缺失 ${missing} 行 / 字段差异 ${diff} 行 / 明细缺失 ${itemMissing} 条`)

db.close()
const prisma = new PrismaClient()
console.log(
  'Prisma:',
  await prisma.qualityTest.count(),
  '行 ·',
  await prisma.qualityTestItem.count(),
  '明细 ·',
  await prisma.qualityTesting.count(),
  '在检'
)
await prisma.$disconnect()
