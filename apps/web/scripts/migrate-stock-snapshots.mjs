#!/usr/bin/env node
/**
 * 老库 stock_snapshot → 新库 inventory_day_total 历史库存快照迁移。
 *
 * 用法（在 apps/web 下执行）：
 *   node scripts/migrate-stock-snapshots.mjs           # 默认 dry-run，只统计不写库
 *   node scripts/migrate-stock-snapshots.mjs --apply   # 真正写入
 *   node scripts/migrate-stock-snapshots.mjs --verify  # 跨库核对（吨位/总数/跨度）
 *
 * 口径：
 *   - 老库 qty 单位为吨；新库 qtyTotalKg 单位为公斤。按 (snap_date, kind) 聚合
 *     SUM(qty) × 1000 后取整。
 *   - 幂等：upsert + update:{}，已存在的 (kind, snapDate) 原样保留不覆盖。
 *   - 写入 source = legacy-stock-snapshot，便于溯源。
 *
 * 依赖：只用项目已有的 @prisma/client + Node 22 内置 node:sqlite，无需新增依赖。
 */
import { DatabaseSync } from 'node:sqlite';
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEGACY_DB =
  process.env.LEGACY_DB_PATH ||
  './data.sqlite';
const SOURCE = 'legacy-stock-snapshot';
const CHECK_DATE = '2026-11-20';

const args = new Set(process.argv.slice(2));
const unknown = [...args].filter((a) => !['--apply', '--verify'].includes(a));
if (unknown.length || (args.has('--apply') && args.has('--verify'))) {
  console.error('用法: node scripts/migrate-stock-snapshots.mjs [--apply | --verify]');
  process.exit(2);
}
const APPLY = args.has('--apply');
const VERIFY = args.has('--verify');

/** 普通 node 脚本不会自动读 .env.local，这里补齐 DATABASE_URL（shell 已设则优先）。 */
function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return;
  const envFile = path.join(WEB_DIR, '.env.local');
  if (!fs.existsSync(envFile)) return;
  const match = fs.readFileSync(envFile, 'utf8').match(/^DATABASE_URL=(.*)$/m);
  if (match) process.env.DATABASE_URL = match[1].trim().replace(/^['"]|['"]$/g, '');
}

/** 只读打开老库，按 (snap_date, kind) 聚合出待写入行。 */
function readLegacy() {
  const db = new DatabaseSync(LEGACY_DB, { readOnly: true });
  try {
    const groups = db
      .prepare(
        `SELECT snap_date AS snapDate, kind, SUM(qty) AS tons
         FROM stock_snapshot
         GROUP BY snap_date, kind
         ORDER BY snap_date, kind`,
      )
      .all();
    const overview = db
      .prepare(
        `SELECT COUNT(*) AS rows, COUNT(DISTINCT snap_date) AS days,
                MIN(snap_date) AS minDate, MAX(snap_date) AS maxDate
         FROM stock_snapshot`,
      )
      .get();
    const monthly = db
      .prepare(
        `SELECT substr(snap_date, 1, 7) AS month, COUNT(DISTINCT snap_date) AS days,
                COUNT(*) AS rows
         FROM stock_snapshot GROUP BY month ORDER BY month`,
      )
      .all();
    const checkDay = db
      .prepare(
        `SELECT kind, SUM(qty) AS tons FROM stock_snapshot
         WHERE snap_date = ? GROUP BY kind ORDER BY kind`,
      )
      .all(CHECK_DATE);
    return { groups, overview, monthly, checkDay };
  } finally {
    db.close();
  }
}

const rowsToMigrate = (groups) =>
  groups.map((g) => ({
    kind: g.kind,
    snapDate: g.snapDate,
    qtyTotalKg: Math.round(g.tons * 1000),
    tons: g.tons,
  }));

function fmt(n) {
  return Number(n).toLocaleString('en-US', { maximumFractionDigits: 3 });
}

function printOverview(overview, rows) {
  console.log(`老库: ${LEGACY_DB}`);
  console.log(
    `源表: ${fmt(overview.rows)} 行 | ${fmt(overview.days)} 个日期 | ${overview.minDate} → ${overview.maxDate}`,
  );
  console.log(`聚合后待写入: ${rows.length} 行（按 snap_date + kind 分组）`);
}

function printTonByKind(rows, label) {
  console.log(label);
  for (const kind of ['raw', 'product']) {
    const subset = rows.filter((r) => r.kind === kind);
    const tons = subset.reduce((s, r) => s + (r.tons ?? r.qtyTotalKg / 1000), 0);
    console.log(`  ${kind.padEnd(8)} ${fmt(tons)} 吨（${subset.length} 行）`);
  }
}

function printMonthly(monthly) {
  console.log('逐月天数分布:');
  for (const m of monthly) {
    console.log(`  ${m.month}: ${m.days} 天（${m.rows} 行）`);
  }
}

function printCheckDay(checkDay, rows) {
  console.log(`${CHECK_DATE} 核对样本:`);
  for (const c of checkDay) {
    const migrated = rows.find((r) => r.kind === c.kind && r.snapDate === CHECK_DATE);
    console.log(`  ${c.kind.padEnd(8)} 老库 ${fmt(c.tons)} 吨 → 写入 ${fmt(migrated.qtyTotalKg)} kg`);
  }
}

async function main() {
  loadDatabaseUrl();
  const prisma = new PrismaClient();
  const legacy = readLegacy();
  const rows = rowsToMigrate(legacy.groups);

  try {
    const existing = await prisma.inventoryDayTotal.findMany({
      select: { kind: true, snapDate: true, qtyTotalKg: true, source: true },
    });
    const existingKeys = new Set(existing.map((r) => `${r.kind}|${r.snapDate}`));
    const overlaps = rows.filter((r) => existingKeys.has(`${r.kind}|${r.snapDate}`));

    if (!APPLY && !VERIFY) {
      console.log('=== DRY-RUN（不写库）===');
      printOverview(legacy.overview, rows);
      printTonByKind(rows, '按 kind 总吨位:');
      printMonthly(legacy.monthly);
      printCheckDay(legacy.checkDay, rows);
      console.log(`新库现有 ${existing.length} 行；与本次重叠 ${overlaps.length} 行（将被保留，不覆盖）`);
      console.log('确认后加 --apply 执行写入。');
      return;
    }

    if (APPLY) {
      console.log('=== APPLY ===');
      printOverview(legacy.overview, rows);
      console.log(`新库现有 ${existing.length} 行；重叠保留 ${overlaps.length} 行`);
      await prisma.$transaction(
        rows.map((r) =>
          prisma.inventoryDayTotal.upsert({
            where: { kind_snapDate: { kind: r.kind, snapDate: r.snapDate } },
            create: { kind: r.kind, snapDate: r.snapDate, qtyTotalKg: r.qtyTotalKg, source: SOURCE },
            update: {},
          }),
        ),
      );
      const after = await prisma.inventoryDayTotal.count();
      console.log(`写入完成。新增 ${after - existing.length} 行，新库现有 ${after} 行。`);
      console.log('重复执行 --apply 不会产生新行，也不会覆盖已有行。');
      return;
    }

    // --verify：逐行跨库比对吨位
    console.log('=== VERIFY ===');
    let mismatches = 0;
    for (const r of rows) {
      const got = existing.find((e) => e.kind === r.kind && e.snapDate === r.snapDate);
      if (!got || Math.abs(got.qtyTotalKg - r.qtyTotalKg) > 1000) {
        mismatches++;
        console.log(`  不一致: ${r.snapDate} ${r.kind} 期望 ${fmt(r.tons)} 吨 / 实得 ${got ? fmt(got.qtyTotalKg / 1000) : '缺失'} 吨`);
      }
    }
    const dates = [...new Set(existing.map((e) => e.snapDate))].sort();
    console.log(`新老库逐行比对: ${rows.length - mismatches}/${rows.length} 一致（容差 1 吨）`);
    console.log(`新库总数: ${existing.length} 行 | 跨度: ${dates[0]} → ${dates[dates.length - 1]}（${dates.length} 天）`);
    printTonByKind(existing, '新库各 kind 总量（含 NC 同步的新快照）:');
    const srcCounts = existing.reduce((acc, e) => ((acc[e.source] = (acc[e.source] || 0) + 1), acc), {});
    console.log(`source 分布: ${JSON.stringify(srcCounts)}`);
    if (mismatches) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
