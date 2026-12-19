#!/usr/bin/env node
/**
 * 从老项目 stock_snapshot 迁移「品类级安全库存覆盖率」历史到新库 CoverageSnapshot。
 *
 * 口径：同日同品类一条（源表本就无重复），safety_stock>0 的品类为参评，
 *       qty >= safety_stock 为达标，覆盖率 = 达标/参评，存万分比整数。
 * ⚠️ 只迁 category 口径；物料级(item)口径由同步任务每日攒，两者 coefficient 不混。
 *
 * 用法：node scripts/migrate-coverage-history.mjs [--apply | --verify]
 *  默认 dry-run 只统计；--apply 写入；--verify 跨库核对。
 */
import { DatabaseSync } from 'node:sqlite'
import { PrismaClient } from '@prisma/client'

const OLD_DB = './data.sqlite'
const SOURCE = 'legacy-stock-snapshot'
const args = new Set(process.argv.slice(2))
const APPLY = args.has('--apply')
const VERIFY = args.has('--verify')
if (args.size > 1 || (APPLY && VERIFY) || [...args].some(a => !['--apply','--verify'].includes(a))) {
  console.error('用法: node scripts/migrate-coverage-history.mjs [--apply | --verify]')
  process.exit(2)
}

const oldDb = new DatabaseSync(OLD_DB, { readOnly: true })
const prisma = new PrismaClient()

// 同日同品类取一条（源表唯一），只留设了 safety 的参评品类
const rows = oldDb.prepare(`
  SELECT snap_date, category, qty, safety_stock
  FROM stock_snapshot
  WHERE safety_stock > 0
  GROUP BY snap_date, category
  ORDER BY snap_date, category
`).all()

const byDate = new Map()
for (const r of rows) {
  const d = r.snap_date
  const acc = byDate.get(d) ?? { rated: 0, pass: 0 }
  acc.rated += 1
  if (r.qty >= r.safety_stock) acc.pass += 1
  byDate.set(d, acc)
}
const records = [...byDate.entries()]
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([snapDate, { rated, pass }]) => ({
    snapDate, scope: 'category', rated, pass,
    coverage: rated ? Math.round((pass / rated) * 10000) : 0,
    source: SOURCE,
  }))

console.log(`老库参评行: ${rows.length} | 日期: ${records.length} | ${records[0]?.snapDate} → ${records[records.length-1]?.snapDate}`)
console.log(`覆盖率跨度: ${(records[0]?.coverage/100).toFixed(1)}% → ${(records[records.length-1]?.coverage/100).toFixed(1)}%`)
if (VERIFY) {
  const got = await prisma.coverageSnapshot.findMany({ where: { scope: 'category' } })
  let bad = 0
  for (const r of records) {
    const g = got.find(x => x.snapDate === r.snapDate)
    if (!g || g.coverage !== r.coverage || g.rated !== r.rated || g.pass !== r.pass) {
      console.log(`  不一致 ${r.snapDate}: 期望 ${r.coverage}/${r.rated}/${r.pass} 实得 ${g ? `${g.coverage}/${g.rated}/${g.pass}` : '缺失'}`)
      bad++
    }
  }
  console.log(`跨库核对: ${records.length - bad}/${records.length} 一致；新库 category 行数: ${got.length}`)
} else if (APPLY) {
  let n = 0
  for (const r of records) {
    await prisma.coverageSnapshot.upsert({
      where: { snapDate_scope: { snapDate: r.snapDate, scope: 'category' } },
      create: r,
      update: {},
    })
    n++
  }
  console.log(`写入 ${n} 行（幂等，已存在不覆盖）。`)
} else {
  console.log('DRY-RUN（不写库）。样本:')
  for (const r of records.filter((_, i) => i % 12 === 0).slice(0, 10))
    console.log(`  ${r.snapDate}  ${r.pass}/${r.rated} = ${(r.coverage/100).toFixed(1)}%`)
  console.log('确认后加 --apply。')
}
await prisma.$disconnect()
oldDb.close()
