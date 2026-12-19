// 质量三表以「生产库为准 + 保留本机更全的历史」的方式合并进新库。
//
// 为什么不是直接覆盖：核对发现生产库 quality_tests 只有 237,669 行，比本机老库
// 262,249 行少 2.6 万行，而且少的是 2013–2016 的**有真实元素数据**的记录（不是
// 空壳、不是重复）。直接覆盖等于永久丢掉这段历史，所以按并集处理：
//   1. 生产库有的行 —— 覆盖新库同 id 行（含 stale_at 对账标记、最新同步时间）
//   2. 生产库没有、本机老库有的行 —— 补进新库
//   3. 新库独有的行（新系统自己同步 LIMS 的增量）—— 不动
//
// ⛔ 新库 quality_tests 没有 elements / standards 两列（元素值由 quality_test_items
// 的 detail_json 承载），所以这两列不迁，其余 18 列原样对上。
//
// 冲突处理：新库对 (month, entrust_no, sample_no) 有唯一约束，而老库没有，
// 实测有 1,323 行「生产 id 与新库某行同键不同 id」。这类先备份到
// _bak_20261129_quality_tests，再删除，然后插入生产行 —— 保留生产口径。
//
// 可重复执行：先删本脚本上一轮插入的、再重来；备份表只建一次。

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
const LOCAL =
  process.env.LOCAL_PROCUREMENT_DB ??
  './data.sqlite'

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
  'stale_at',
  'lims_rowid',
]
// stale_at 允许 NULL，其余一律 ifnull 成空串，避免撞新库的 NOT NULL。
const selectList = FIELDS.map((f) =>
  f === 'stale_at' ? 'stale_at' : `ifnull(${f}, '')`
).join(', ')
const selectListLoc = FIELDS.map((f) =>
  f === 'stale_at' ? `l.${f}` : `ifnull(l.${f}, '')`
).join(', ')
const updateList = FIELDS.filter((f) => f !== 'id')
  .map((f) => `${f}=excluded.${f}`)
  .join(', ')

const db = new DatabaseSync(NEW)
db.exec(`ATTACH DATABASE '${PROD}' AS prod`)
db.exec(`ATTACH DATABASE '${LOCAL}' AS loc`)

const one = (q) => db.prepare(q).get()
console.log(
  `起始: 新库 ${one('select count(*) c from quality_tests').c}, ` +
    `生产 ${one('select count(*) c from prod.quality_tests').c}, ` +
    `本机 ${one('select count(*) c from loc.quality_tests').c}`
)

// ① 备份键冲突行（同键不同 id，将被生产行取代）
db.exec(`CREATE TABLE IF NOT EXISTS _bak_20261129_quality_tests AS
         SELECT * FROM quality_tests WHERE 1 = 0`)
const conflict = one(
  `select count(*) c from quality_tests n
   where not exists (select 1 from prod.quality_tests p where p.id = n.id)
     and exists (select 1 from prod.quality_tests p
       where p.month = n.month and p.entrust_no = n.entrust_no and p.sample_no = n.sample_no)`
).c
if (conflict) {
  db.exec(`INSERT OR IGNORE INTO _bak_20261129_quality_tests
           SELECT * FROM quality_tests n
           WHERE not exists (select 1 from prod.quality_tests p where p.id = n.id)
             and exists (select 1 from prod.quality_tests p
               where p.month = n.month and p.entrust_no = n.entrust_no and p.sample_no = n.sample_no)`)
  db.exec(`DELETE FROM quality_tests
           WHERE not exists (select 1 from prod.quality_tests p where p.id = quality_tests.id)
             and exists (select 1 from prod.quality_tests p
               where p.month = quality_tests.month
                 and p.entrust_no = quality_tests.entrust_no
                 and p.sample_no = quality_tests.sample_no)`)
}
console.log(`键冲突已备份并清出 ${conflict} 行`)

// ② 生产库全量：先按 id 清掉新库同 id 行再插。
// 不能直接 upsert —— 新库有个别行 id 与生产相同但唯一键不同（脏行），
// UPDATE 时改键会撞上另一行，实测抛 UNIQUE constraint failed。
db.exec(`DELETE FROM quality_tests WHERE id IN (SELECT id FROM prod.quality_tests)`)
db.exec(`INSERT INTO quality_tests (${FIELDS.join(',')})
         SELECT ${selectList} FROM prod.quality_tests`)
console.log(`生产库已并入，现有 ${one('select count(*) c from quality_tests').c} 行`)

// ③ 本机独有（生产没有的 id）补进
db.exec(`INSERT INTO quality_tests (${FIELDS.join(',')})
         SELECT ${selectListLoc} FROM loc.quality_tests l
         WHERE NOT EXISTS (SELECT 1 FROM prod.quality_tests p WHERE p.id = l.id)
           AND NOT EXISTS (SELECT 1 FROM quality_tests n
             WHERE n.month = l.month AND n.entrust_no = l.entrust_no AND n.sample_no = l.sample_no)
         ON CONFLICT(id) DO UPDATE SET ${updateList}`)
console.log(`本机历史已补入，现有 ${one('select count(*) c from quality_tests').c} 行`)

// ④ 明细表：batch 是主键，直接 upsert（生产 94 个 batch 本机没有）
db.exec(`INSERT INTO quality_test_items
           (batch, month, name, spec, factory, judge_date, result, status, detail_json, synced_at)
         SELECT ifnull(batch,''), ifnull(month,''), ifnull(name,''), ifnull(spec,''),
                ifnull(factory,''), ifnull(judge_date,''), ifnull(result,''),
                ifnull(status,''), ifnull(detail_json,''), ifnull(synced_at,'')
         FROM prod.quality_test_items WHERE ifnull(batch,'') <> ''
         ON CONFLICT(batch) DO UPDATE SET
           month=excluded.month, name=excluded.name, spec=excluded.spec,
           factory=excluded.factory, judge_date=excluded.judge_date,
           result=excluded.result, status=excluded.status,
           detail_json=excluded.detail_json, synced_at=excluded.synced_at`)
db.exec(`INSERT INTO quality_test_items
           (batch, month, name, spec, factory, judge_date, result, status, detail_json, synced_at)
         SELECT ifnull(l.batch,''), ifnull(l.month,''), ifnull(l.name,''), ifnull(l.spec,''),
                ifnull(l.factory,''), ifnull(l.judge_date,''), ifnull(l.result,''),
                ifnull(l.status,''), ifnull(l.detail_json,''), ifnull(l.synced_at,'')
         FROM loc.quality_test_items l
         WHERE ifnull(l.batch,'') <> ''
           AND NOT EXISTS (SELECT 1 FROM prod.quality_test_items p WHERE p.batch = l.batch)
         ON CONFLICT(batch) DO UPDATE SET
           month=excluded.month, name=excluded.name, spec=excluded.spec,
           factory=excluded.factory, judge_date=excluded.judge_date,
           result=excluded.result, status=excluded.status,
           detail_json=excluded.detail_json, synced_at=excluded.synced_at`)
console.log(`明细现有 ${one('select count(*) c from quality_test_items').c} 条`)

// ⑤ 在检队列：这是「当前在检」快照，以生产为准整表替换
db.exec('DELETE FROM quality_testing')
db.exec(`INSERT INTO quality_testing (entrust_no, seq, row_data, zh_columns, synced_at)
         SELECT ifnull(entrust_no,''), ifnull(seq,0), ifnull(row_data,''),
                ifnull(zh_columns,''), ifnull(synced_at,'')
         FROM prod.lims_testing WHERE ifnull(entrust_no,'') <> ''`)
console.log(`在检队列 ${one('select count(*) c from quality_testing').c} 条`)

const tail = {
  total: one('select count(*) c from quality_tests').c,
  stale: one('select count(*) c from quality_tests where stale_at is not null').c,
  months: one("select count(distinct month) c from quality_tests where month != ''").c,
  min: one("select min(month) m from quality_tests where month != ''").m,
  max: one("select max(month) m from quality_tests where month != ''").m,
}
console.log('结果:', JSON.stringify(tail))

db.close()
const prisma = new PrismaClient()
console.log(
  'Prisma 读到的 quality_tests:',
  await prisma.qualityTest.count(),
  '| stale:',
  await prisma.qualityTest.count({ where: { staleAt: { not: null } } })
)
await prisma.$disconnect()
