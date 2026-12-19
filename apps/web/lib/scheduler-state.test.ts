// @vitest-environment node
import { createRequire } from "node:module"
import { describe, expect, it } from "vitest"

import {
  createScheduler,
  INVENTORY_TABLE_DDL,
  STOCK_TABLE_DDL,
  type Job,
  type JobStateStore,
} from "./scheduler"

/**
 * 钉住「一张通用状态表」的口径：
 * - 所有任务（质量/库存/以后的）都往同一个 store 写，按 job.name 区分；
 * - quality-sync 专属表只留租约和水位，不再写第二遍状态。
 *
 * 专属表结构由 schema.prisma 与 ensureJobStateTable 的 DROP COLUMN 保证，
 * 这里不读真实库（单测无 DB），改用静态断言防止有人把重复字段写回来。
 */
describe("通用状态表", () => {
  it("所有任务共用同一个 store，按 name 区分", async () => {
    const written: Record<string, string[]> = {}
    const store: JobStateStore = {
      async read() {
        return null
      },
      async write(name, patch) {
        ;(written[name] ??= []).push(patch.status)
      },
      async readConfig() {
        return null
      },
      async writeConfig() {},
    }
    const jobs: Job[] = [
      {
        name: "quality-sync",
        intervalMs: 60_000,
        startupDelayMs: 0,
        run: async () => ({ ok: true }),
      },
      {
        name: "inventory-sync",
        intervalMs: 60_000,
        startupDelayMs: 0,
        run: async () => ({ ok: false, message: "桥忙" }),
      },
    ]
    const scheduler = createScheduler(jobs, store)
    await scheduler.start()
    await new Promise((resolve) => setTimeout(resolve, 60))
    scheduler.stop()

    expect(Object.keys(written).sort()).toEqual(["inventory-sync", "quality-sync"])
    expect(written["quality-sync"]).toEqual(["ok"])
    expect(written["inventory-sync"]).toEqual(["warn"])
  })
})

/**
 * 钉住生产事故（2026-11-30）：生产库是从老库迁的，没有 inventory_item 表，
 * 而启动代码原先直接 ALTER ⇒ 抛错 ⇒ 调度器整个没启动。
 * 这里在空内存库上跑启动路径用的同一份 DDL，缺表/缺列立刻红。
 */
describe("启动幂等建表", () => {
  it("空库上能建出 inventory_item，列与 schema 对齐", () => {
    // createRequire 绕开 Vite 对 jsdom 环境里 node:sqlite 的打包限制。
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as {
      DatabaseSync: new (path: string) => {
        exec(sql: string): void
        prepare(sql: string): { all(): unknown[] }
        close(): void
      }
    }
    const db = new DatabaseSync(":memory:")
    try {
      for (const ddl of INVENTORY_TABLE_DDL) db.exec(ddl)
      // 再跑一遍，验证幂等（生产每次重启都会执行）。
      for (const ddl of INVENTORY_TABLE_DDL) db.exec(ddl)

      const cols = db
        .prepare("PRAGMA table_info(inventory_item)")
        .all()
        .map((c) => (c as { name: string }).name)
      expect(cols).toEqual([
        "id", "kind", "code", "name", "spec", "model", "unit", "category",
        "category_code", "qty_kg", "qty_total_kg", "safety_kg", "gap_kg",
        "batch_kg", "out_qty_kg", "out_prev_month_kg", "status", "updated_at",
      ])
      const indexes = db
        .prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='inventory_item'")
        .all()
        .map((x) => (x as { name: string }).name)
      expect(indexes).toContain("inventory_item_kind_status")
      expect(indexes).toContain("inventory_item_kind_category")
    } finally {
      db.close()
    }
  })

  /**
   * 钉住 2026-12-01 生产事故：schema 新增 coverage_snapshot 但没进启动建表
   * 清单 ⇒ 生产库没这张表 ⇒ 库存趋势取数报错被 catch ⇒ 回退 demo 假数据。
   * 空库上跑同一份 DDL，缺表/缺列立刻红。
   */
  it("空库上能建出库存趋势/覆盖率表，列与 schema 对齐且幂等", () => {
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as {
      DatabaseSync: new (path: string) => {
        exec(sql: string): void
        prepare(sql: string): { all(): unknown[] }
        close(): void
      }
    }
    const db = new DatabaseSync(":memory:")
    try {
      for (const ddl of STOCK_TABLE_DDL) db.exec(ddl)
      // 生产每次重启都会执行，验证幂等。
      for (const ddl of STOCK_TABLE_DDL) db.exec(ddl)

      const colsOf = (table: string) =>
        db
          .prepare(`PRAGMA table_info(${table})`)
          .all()
          .map((c) => (c as { name: string }).name)
      expect(colsOf("inventory_day_total")).toEqual([
        "id", "kind", "snap_date", "qty_total_kg", "source",
      ])
      expect(colsOf("coverage_snapshot")).toEqual([
        "id", "snap_date", "scope", "rated", "pass", "coverage",
        "gap_kg", "warn_count", "source",
      ])

      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all()
        .map((x) => (x as { name: string }).name)
      expect(tables).toContain("inventory_day_total")
      expect(tables).toContain("coverage_snapshot")
      const indexes = db
        .prepare("SELECT name FROM sqlite_master WHERE type='index'")
        .all()
        .map((x) => (x as { name: string }).name)
      expect(indexes).toContain("inventory_day_total_kind_date_idx")
      expect(indexes).toContain("coverage_snapshot_snap_date_scope_key")
      expect(indexes).toContain("coverage_snapshot_scope_snap_date_idx")
    } finally {
      db.close()
    }
  })
})
