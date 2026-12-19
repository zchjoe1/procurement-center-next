// 一次性导入老项目 quality_tests 快照到新后端 SQLite。
// 只搬数据，不重跑对账：stale_at 原样保留，否则历史判定会被改写。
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

const OLD_DB = process.env.OLD_PROCUREMENT_DB ??
  './data.sqlite'
const COLUMNS = [
  'id', 'month', 'entrust_no', 'origin', 'sample_name', 'spec',
  'test_date', 'judge_by', 'sample_no', 'verdict', 'fail_items',
  'lab_verdict', 'imported_at', 'src', 'lims_synced_at', 'customer',
  'lims_rowid', 'stale_at',
]
const json = (sql) => JSON.parse(
  execFileSync('sqlite3', [OLD_DB, '-json', sql], {
    encoding: 'utf8',
    maxBuffer: 400 * 1024 * 1024,
  }) || '[]'
)

const prisma = new PrismaClient()
const rows = json(`SELECT ${COLUMNS.join(', ')} FROM quality_tests`)
console.log(`old rows: ${rows.length}`)

const map = (r) => ({
  id: Number(r.id),
  month: String(r.month ?? ''),
  entrustNo: String(r.entrust_no ?? ''),
  origin: String(r.origin ?? ''),
  sampleName: String(r.sample_name ?? ''),
  spec: String(r.spec ?? ''),
  testDate: String(r.test_date ?? ''),
  judgeBy: String(r.judge_by ?? ''),
  sampleNo: String(r.sample_no ?? ''),
  verdict: String(r.verdict ?? ''),
  failItems: String(r.fail_items ?? ''),
  labVerdict: String(r.lab_verdict ?? ''),
  importedAt: String(r.imported_at ?? ''),
  src: String(r.src ?? 'excel'),
  limsSyncedAt: String(r.lims_synced_at ?? ''),
  customer: String(r.customer ?? ''),
  limsRowid: String(r.lims_rowid ?? ''),
  staleAt: r.stale_at == null ? null : String(r.stale_at),
})

// SQLite 下 createMany 不支持 skipDuplicates；重跑导入先清空本表。
await prisma.qualityTest.deleteMany()
const BATCH = 2000
for (let i = 0; i < rows.length; i += BATCH) {
  await prisma.qualityTest.createMany({
    data: rows.slice(i, i + BATCH).map(map),
  })
  if (i % 20000 === 0) console.log(`imported ${Math.min(i + BATCH, rows.length)}`)
}

const state = json('SELECT * FROM lims_auto_state WHERE id = 1')[0] ?? {}
// 执行状态走通用 job_state 的 quality-sync 行（不再有质量专属表）。
await prisma.jobState.upsert({
  where: { name: 'quality-sync' },
  create: {
    name: 'quality-sync',
    lastAt: String(state.last_at ?? ''),
    lastOkAt: String(state.last_ok_at ?? ''),
    status: String(state.last_status ?? ''),
    lastMs: Number(state.last_ms ?? 0),
    error: String(state.last_error ?? ''),
    runs: Number(state.runs ?? 0),
  },
  update: {},
})

// 名称 → NC 品类（与老版 raw_materials 同源，避免污染库存主数据）。
const materials = json(
  `SELECT material_name, category FROM raw_materials WHERE material_name != '' AND category != ''`
)
await prisma.qualityCategory.deleteMany()
for (const item of materials) {
  const name = String(item.material_name).trim()
  const category = String(item.category).trim()
  if (!name || !category) continue
  await prisma.qualityCategory.upsert({
    where: { name },
    create: { name, category },
    update: { category },
  })
}
console.log(`categories: ${materials.length}`)

const count = await prisma.qualityTest.count()
const stale = await prisma.qualityTest.count({ where: { staleAt: { not: null } } })
console.log(`done: new rows=${count}, stale=${stale}, state=${JSON.stringify(await prisma.jobState.findUnique({ where: { name: 'quality-sync' } }))}`)
await prisma.$disconnect()
