import { prisma } from "./db"
import { logger } from "./logger"
import { syncInvoicesJob } from "./invoice-sync"
import { syncLedgerJob } from "./ledger-sync"
import { syncInventoryAll } from "./inventory-sync"
import { syncQuality } from "./quality-sync"
import { MARKET_TABLE_DDL, syncMarketJob } from "./market-sync"
import { runDbBackup } from "./db-backup"
import { runDataHealth } from "./data-health"
import { runMailSync } from "./mail-service"
import { warmDecisionCaches } from "./keepalive"
import { INVENTORY_DAY_TABLE_DDL } from "./inventory-quote"
import { invalidateQualitySnapshot } from "./quality-data"
import { invalidatePlanActuals } from "@/features/reports-plan/plan-actuals-live"

/**
 * 后台调度器（单进程，Next instrumentation 启动时挂上）。
 *
 * 六条硬约束，都是老采购中心踩过的坑，别改掉：
 * 1. setTimeout 串行链，不用 setInterval —— 上一轮没跑完下一轮又起来会叠着打桥；
 * 2. 任务失败只 warn + 落库，绝不 throw —— 抛错会让退避指数涨到 192h，守卫等于关掉 8 天；
 * 3. 时间窗口在 run() 里现算 —— 模块顶层算的日期在长驻进程里永远停在启动那天，且不报错；
 * 4. 单例走 globalThis —— dev 的 HMR 会重复 register；
 * 5. 状态写 SQLite，不靠日志 —— 日志不在 volume 上，容器重建就没了；
 * 6. 启动补跑 + 影子模式 —— 停机期间的漏跑补一次，新模式只记状态不真跑。
 */

export type JobResult = { ok: boolean; message?: string }

export type Job = {
  name: string
  intervalMs: number
  startupDelayMs: number
  catchUp?: boolean
  shadow?: boolean
  run: () => Promise<JobResult>
}

export type JobStatePatch = {
  lastAt: string
  lastOkAt?: string
  status: string
  lastMs: number
  error: string
}

/** 页面可改的运行配置：intervalMs 0 = 用代码默认；enabled=false 停用。 */
export type JobRunConfig = { intervalMs: number; enabled: boolean }

/** 状态存储抽象：测试塞假实现，生产用 Prisma。 */
export type JobStateStore = {
  read: (name: string) => Promise<{ lastAt: string } | null>
  write: (name: string, patch: JobStatePatch) => Promise<void>
  readConfig: (name: string) => Promise<JobRunConfig | null>
  writeConfig: (
    name: string,
    patch: Partial<Pick<JobRunConfig, "intervalMs" | "enabled">>
  ) => Promise<void>
}

export type Scheduler = {
  start: () => Promise<void>
  stop: () => void
  runJob: (job: Job) => Promise<void>
  /** 页面重新启用一个已停任务时重新排程；已在计时中的任务不重复排。 */
  scheduleJob: (name: string) => boolean
  /**
   * 系统设置页「立即运行」：手动补跑一次并照常写 job_state。
   * 同一任务正在跑时直接返回 running（不并发、不叠着打外部桥）。
   */
  runNow: (name: string) => Promise<JobResult & { running?: boolean; notFound?: boolean }>
}

function envInt(name: string, fallback: number) {
  const raw = process.env[name]
  if (!raw) return fallback
  const value = Number(raw)
  return Number.isFinite(value) && value > 0 ? value : fallback
}

export function createScheduler(
  jobs: Job[],
  store: JobStateStore,
  options: {
    now?: () => Date
    shadow?: boolean
    log?: (message: string) => void
    /** 单轮耗时告警阈值（毫秒）；不传读 SCHEDULER_SLOW_WARN_MS，默认 30 分钟。 */
    slowWarnMs?: number
  } = {}
): Scheduler {
  // 默认函数只是兜底；真正的时间在每次 run 里取，不在模块顶层缓存。
  const now = options.now ?? (() => new Date())
  const log = options.log ?? ((message: string) => logger.info(message))
  // 时间常量在 run 期按环境现读，不放模块顶层。
  const slowWarnMs = options.slowWarnMs ?? envInt("SCHEDULER_SLOW_WARN_MS", 30 * 60 * 1000)
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  // 正在执行的任务名：定时轮次与手动补跑共用这把锁，同一任务不叠着跑。
  const running = new Set<string>()

  async function runJobInner(job: Job): Promise<JobResult> {
    const started = Date.now()
    const shadowed = Boolean(options.shadow || job.shadow)
    let ok = false
    let message = ""

    try {
      if (shadowed) {
        ok = true
        message = "影子模式，未实际执行"
      } else {
        const result = await job.run()
        ok = result.ok
        message = result.message ?? ""
      }
    } catch (error) {
      // 关键：不往外抛。网络抖动、桥被占用都是常态，抛了会把下一轮也拖没。
      ok = false
      message = error instanceof Error ? error.message : String(error)
    }

    const finishedAt = now().toISOString()
    const elapsedMs = Date.now() - started
    try {
      await store.write(job.name, {
        lastAt: finishedAt,
        ...(ok && !shadowed ? { lastOkAt: finishedAt } : {}),
        status: shadowed ? "shadow" : ok ? "ok" : "warn",
        lastMs: elapsedMs,
        error: ok ? "" : message.slice(0, 500),
      })
    } catch (writeError) {
      // 落库失败也不能打断调度链，否则任务从此不再跑。
      log(
        `[scheduler] ${job.name} 状态落库失败: ${
          writeError instanceof Error ? writeError.message : String(writeError)
        }`
      )
    }

    if (!ok) {
      log(`[scheduler] ${job.name} 未成功: ${message}`)
    }
    // 慢任务告警：状态不变（仍按成功记），只留一条耗时线索便于调阈值（P2-7）。
    if (!shadowed && elapsedMs >= slowWarnMs) {
      log(`[scheduler] ${job.name} 耗时 ${elapsedMs}ms，超过慢任务阈值 ${slowWarnMs}ms`)
    }
    return { ok, message }
  }

  async function runJobLocked(job: Job): Promise<JobResult> {
    if (running.has(job.name)) {
      log(`[scheduler] ${job.name} 上一轮仍在运行，跳过本次`)
      return { ok: false, message: "上一轮仍在运行，跳过本次" }
    }
    running.add(job.name)
    try {
      return await runJobInner(job)
    } finally {
      running.delete(job.name)
    }
  }

  async function runJob(job: Job): Promise<void> {
    await runJobLocked(job)
  }

  async function runNow(name: string) {
    const job = jobs.find((item) => item.name === name)
    if (!job) return { ok: false, message: `未知任务：${name}`, notFound: true }
    if (running.has(name)) {
      return { ok: false, message: "该任务正在运行，稍后再试", running: true }
    }
    return runJobLocked(job)
  }

  /** 下一轮的延迟与是否继续：页面停用 → 本轮结束后停；覆盖间隔 → 立即生效。 */
  async function nextTurn(job: Job): Promise<number | null> {
    try {
      const config = await store.readConfig(job.name)
      if (config && !config.enabled) return null
      if (config && Number.isFinite(config.intervalMs) && config.intervalMs > 0) {
        return config.intervalMs
      }
    } catch {
      // 读配置失败按默认节奏走，别让调度链断。
    }
    return job.intervalMs
  }

  function schedule(job: Job, delay: number) {
    const timer = setTimeout(() => {
      timers.delete(job.name)
      void runJob(job)
        .then(() => nextTurn(job))
        .then((next) => {
          // null = 页面已停用：不再排下一轮，计时器清空；重新启用由 API 直接触发排程。
          if (next === null) {
            log(`[scheduler] ${job.name} 已停用，本轮结束后不再排程`)
            return
          }
          schedule(job, next)
        })
        .catch(() => schedule(job, job.intervalMs))
    }, Math.max(0, delay))
    // 不让定时器独自把进程吊住；Next 的 HTTP server 本身会保持事件循环。
    timer.unref?.()
    timers.set(job.name, timer)
  }

  async function start() {
    for (const job of jobs) {
      // 页面停用的任务不注册；intervalMs 覆盖值从首跑就生效。
      let config: JobRunConfig | null = null
      try {
        config = await store.readConfig(job.name)
      } catch {
        // 同 start 的兜底：读失败按默认节奏。
      }
      if (config && !config.enabled) {
        log(`[scheduler] ${job.name} 处于停用状态，未注册`)
        continue
      }
      const configuredInterval =
        config && Number.isFinite(config.intervalMs) && config.intervalMs > 0
          ? config.intervalMs
          : job.intervalMs
      let firstDelay = job.startupDelayMs
      if (job.catchUp) {
        try {
          const state = await store.read(job.name)
          const last = state?.lastAt ? Date.parse(state.lastAt) : NaN
          if (Number.isFinite(last) && now().getTime() - last >= configuredInterval) {
            // 停机期间漏跑了：启动后尽快补一次，不用再等满一个周期。
            firstDelay = Math.min(job.startupDelayMs, 1_000)
          }
        } catch {
          // 读状态失败就按正常节奏走，不要让调度器起不来。
        }
      }
      schedule(job, firstDelay)
      log(
        `[scheduler] ${job.name} 已注册，${Math.round(firstDelay / 1000)}s 后首跑，间隔 ${Math.round(configuredInterval / 1000)}s`
      )
    }
  }

  function scheduleJob(name: string): boolean {
    if (timers.has(name)) return false
    const job = jobs.find((item) => item.name === name)
    if (!job) return false
    schedule(job, job.startupDelayMs)
    return true
  }

  function stop() {
    for (const timer of timers.values()) clearTimeout(timer)
    timers.clear()
  }

  return { start, stop, runJob, scheduleJob, runNow }
}

/** 生产状态存储。upsert 的 runs 自增由数据库做，避免读改写丢计数。 */
export const prismaJobStore: JobStateStore = {
  async read(name) {
    return prisma.jobState.findUnique({
      where: { name },
      select: { lastAt: true },
    })
  },
  async readConfig(name) {
    const row = await prisma.jobState.findUnique({
      where: { name },
      select: { intervalMs: true, enabled: true },
    })
    return row ?? null
  },
  async writeConfig(name, patch) {
    await prisma.jobState.upsert({
      where: { name },
      create: {
        name,
        lastAt: "",
        status: "",
        error: "",
        ...(patch.intervalMs !== undefined ? { intervalMs: patch.intervalMs } : {}),
        ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
      },
      update: {
        ...(patch.intervalMs !== undefined ? { intervalMs: patch.intervalMs } : {}),
        ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
      },
    })
  },
  async write(name, patch) {
    await prisma.jobState.upsert({
      where: { name },
      create: {
        name,
        lastAt: patch.lastAt,
        lastOkAt: patch.lastOkAt ?? "",
        status: patch.status,
        lastMs: patch.lastMs,
        error: patch.error,
        runs: 1,
      },
      update: {
        lastAt: patch.lastAt,
        ...(patch.lastOkAt ? { lastOkAt: patch.lastOkAt } : {}),
        status: patch.status,
        lastMs: patch.lastMs,
        error: patch.error,
        runs: { increment: 1 },
      },
    })
  },
}

/**
 * 生产镜像没有启动迁移步骤，所以表要在这里幂等补建。
 * DDL 必须与 schema.prisma 的 JobState 一一对应。
 */
/**
 * 库存表的幂等建表 DDL（生产镜像无迁移步骤，启动路径必须自己建）。
 * ⛔ 2026-11-30 生产事故：原先这里只有 ALTER/建索引，假设 inventory_item 已存在；
 *    生产库是从老库迁的，根本没这张表 ⇒ ALTER 抛错 ⇒ 调度器整个没启动。
 *    建表语句抽成常量，让单测能在空库上跑同一份 DDL，防止再次漏建。
 * 列与 schema.prisma 的 InventoryItem 一一对应（包括 qty_total_kg）。
 */
/**
 * 首页库存趋势/覆盖率依赖的两张表的幂等建表 DDL。
 * ⛔ 生产镜像没有迁移步骤，schema.prisma 新增的表必须进这个清单，
 *    否则换机器或清 volume 重建时查询抛错 → 被 catch 吞掉 → 图表回退 demo。
 * 列与 schema.prisma 的 InventoryDayTotal / CoverageSnapshot 一一对应。
 */
export const STOCK_TABLE_DDL = [
  `CREATE TABLE IF NOT EXISTS inventory_day_total (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    snap_date TEXT NOT NULL,
    qty_total_kg INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'nc-sync'
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS inventory_day_total_kind_date_idx
   ON inventory_day_total(kind, snap_date)`,
  `CREATE TABLE IF NOT EXISTS coverage_snapshot (
    id TEXT PRIMARY KEY NOT NULL,
    snap_date TEXT NOT NULL,
    scope TEXT NOT NULL,
    rated INTEGER NOT NULL,
    pass INTEGER NOT NULL,
    coverage INTEGER NOT NULL,
    gap_kg INTEGER NOT NULL DEFAULT 0,
    warn_count INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'nc-sync'
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coverage_snapshot_snap_date_scope_key
   ON coverage_snapshot(snap_date, scope)`,
  `CREATE INDEX IF NOT EXISTS coverage_snapshot_scope_snap_date_idx
   ON coverage_snapshot(scope, snap_date)`,
] as const

export const INVENTORY_TABLE_DDL = [
  `CREATE TABLE IF NOT EXISTS inventory_item (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    code TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    spec TEXT NOT NULL DEFAULT '',
    model TEXT NOT NULL DEFAULT '',
    unit TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT '',
    category_code TEXT NOT NULL DEFAULT '',
    qty_kg INTEGER NOT NULL DEFAULT 0,
    qty_total_kg INTEGER NOT NULL DEFAULT 0,
    safety_kg INTEGER NOT NULL DEFAULT 0,
    gap_kg INTEGER NOT NULL DEFAULT 0,
    batch_kg INTEGER NOT NULL DEFAULT 0,
    out_qty_kg INTEGER NOT NULL DEFAULT 0,
    out_prev_month_kg INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'na',
    updated_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS inventory_item_kind_status ON inventory_item(kind, status)`,
  `CREATE INDEX IF NOT EXISTS inventory_item_kind_category ON inventory_item(kind, category)`,
] as const

export async function ensureJobStateTable() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS job_state (
      name TEXT PRIMARY KEY NOT NULL,
      last_at TEXT NOT NULL DEFAULT '',
      last_ok_at TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT '',
      runs INTEGER NOT NULL DEFAULT 0,
      last_ms INTEGER NOT NULL DEFAULT 0,
      error TEXT NOT NULL DEFAULT ''
    )
  `)

  // job_state 的设置列（2026-12-04 调度器设置页）：生产镜像无迁移步骤，
  // 同样走幂等 ALTER；老库已有行时默认 interval_ms=0（用代码默认）、enabled=1。
  const jsCols = await prisma.$queryRawUnsafe<{ name: string }[]>(
    `PRAGMA table_info(job_state)`
  )
  if (!jsCols.some((c) => c.name === "interval_ms")) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE job_state ADD COLUMN interval_ms INTEGER NOT NULL DEFAULT 0`
    )
  }
  if (!jsCols.some((c) => c.name === "enabled")) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE job_state ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1`
    )
  }

  // 老库的废弃表统一在这里幂等清理（生产镜像没有迁移步骤）：
  // - quality_sync_state：lastMonth 只写不读、runningAt 单进程用不上，状态已进 job_state；
  // - material / stock_snapshot：早期 demo 的简化库存模型，真库存走 inventory_item；
  // - _bak_20261129_quality_tests：质量数据合并生产口径时的一次性备份。
  for (const table of [
    "quality_sync_state",
    "stock_snapshot",
    "material",
    "_bak_20261129_quality_tests",
  ]) {
    // 表名来自上面的字面量清单；插值前再校验一次，防以后有人把外部输入传进来。
    if (!/^[a-z_][a-z0-9_]*$/.test(table)) throw new Error(`非法表名：${table}`)
    await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS "${table}"`)
  }

  // 发票增量同步靠 nc_pk + nc_line 定位行。现有 25 万行这两个字段 100% 完整且唯一，
  // 这里幂等补唯一索引（production 镜像无迁移步骤）。
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS purchase_invoice_nc_pk_nc_line_idx
     ON purchase_invoice(nc_pk, nc_line)`
  )

  // 首页 KPI「较昨日」的日总量快照 + 库存趋势/覆盖率表，统一走幂等 DDL。
  for (const ddl of STOCK_TABLE_DDL) {
    await prisma.$executeRawUnsafe(ddl)
  }
  // ⛔ 必须先建表再 ALTER/建索引：生产库没有 inventory_item，
  // 直接 ALTER 会抛 "no such table" 并中断整个调度器启动（2026-11-30 事故）。
  for (const ddl of INVENTORY_TABLE_DDL) {
    await prisma.$executeRawUnsafe(ddl)
  }
  // 行情表同理：生产镜像没有迁移步骤，启动路径必须自己建，
  // 否则首轮同步完成前日报页一次性查询就是 "no such table"。
  for (const ddl of MARKET_TABLE_DDL) {
    await prisma.$executeRawUnsafe(ddl)
  }
  // 单品库存日快照：日报「库存速览」的昨日来源，同样要启动路径补建。
  for (const ddl of INVENTORY_DAY_TABLE_DDL) {
    await prisma.$executeRawUnsafe(ddl)
  }
  const invCols = await prisma.$queryRawUnsafe<{ name: string }[]>(
    `PRAGMA table_info(inventory_item)`
  )
  if (!invCols.some((c) => c.name === "qty_total_kg")) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE inventory_item ADD COLUMN qty_total_kg INTEGER NOT NULL DEFAULT 0`
    )
  }
  // 生产已有 coverage_snapshot 表（历史覆盖率 103 行），CREATE IF NOT EXISTS 不会补列。
  // 幂等 ALTER 两列给首页 KPI 迷你趋势攒缺口/接近安全真历史（2026-12-01）。
  const covCols = await prisma.$queryRawUnsafe<{ name: string }[]>(
    `PRAGMA table_info(coverage_snapshot)`
  )
  if (!covCols.some((c) => c.name === "gap_kg")) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE coverage_snapshot ADD COLUMN gap_kg INTEGER NOT NULL DEFAULT 0`
    )
  }
  if (!covCols.some((c) => c.name === "warn_count")) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE coverage_snapshot ADD COLUMN warn_count INTEGER NOT NULL DEFAULT 0`
    )
  }
  if (!invCols.some((c) => c.name === "out_prev_month_kg")) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE inventory_item ADD COLUMN out_prev_month_kg INTEGER NOT NULL DEFAULT 0`
    )
  }
  // 唯一键从 (kind, code) 改成 (kind, code, category_code)：
  // 老系统 raw_materials 允许同编码不同分类（竹粉 1701098 属 1701/1801）。
  await prisma.$executeRawUnsafe(`DROP INDEX IF EXISTS inventory_item_kind_code`)
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS inventory_item_kind_code_category_idx
     ON inventory_item(kind, code, category_code)`
  )
}

const globalForScheduler = globalThis as unknown as {
  __pcnScheduler?: { started: boolean; instance?: Scheduler }
}

/** 设置页/API 取当前进程的调度器单例；未启动（如 SCHEDULER_ENABLED=0）返回 null。 */
export function getScheduler(): Scheduler | null {
  return globalForScheduler.__pcnScheduler?.instance ?? null
}

/** 由 instrumentation.ts 在 Node runtime 调一次。重复调用直接返回。 */
export function startScheduler() {
  if (globalForScheduler.__pcnScheduler?.started) return
  globalForScheduler.__pcnScheduler = { started: true }

  if (process.env.SCHEDULER_ENABLED === "0") {
    logger.info("[scheduler] SCHEDULER_ENABLED=0，未启动")
    return
  }

  const shadow = process.env.SCHEDULER_SHADOW === "1"
  const jobs: Job[] = [
    {
      name: "quality-sync",
      intervalMs: envInt("QUALITY_SYNC_INTERVAL_MS", 4 * 60 * 60 * 1000),
      startupDelayMs: envInt("SCHEDULER_STARTUP_DELAY_MS", 90_000),
      catchUp: process.env.SCHEDULER_CATCH_UP !== "0",
      shadow,
      run: async () => {
        // syncQuality 自带进程内内存锁，与手动同步并发时直接返回 ok:false，
        // 不会重复打 LIMS 桥；状态由本调度器统一写进 job_state。
        const result = await syncQuality()
        // 定时同步落库后作废旧大数组缓存，避免质量页最长多留一个 TTL 的陈旧数据。
        if (result.ok) invalidateQualitySnapshot()
        return { ok: result.ok, message: result.message }
      },
    },
    {
      name: "inventory-sync",
      // NC 桥单轮：原材料 3s + 产品 21s；频率别比老系统的产品链路（30min）更密，
      // 否则两条链路同时抢桥会把 NC 视图拖垮。这里取 30min，串行跑。
      intervalMs: envInt("INVENTORY_SYNC_INTERVAL_MS", 30 * 60 * 1000),
      startupDelayMs: envInt("SCHEDULER_STARTUP_DELAY_MS", 90_000),
      catchUp: process.env.SCHEDULER_CATCH_UP !== "0",
      shadow,
      run: async () => {
        // syncInventoryAll 内部两条链路串行，且对每条链路有内存锁；
        // 用户点「上传同步」与定时任务撞上时，后者会直接跳过，不重复打桥。
        return syncInventoryAll()
      },
    },
    {
      name: "invoice-sync",
      // 发票变化不频繁（NC 侧约 1h 一轮节流），每天一次足够；
      // 默认只拉近 3 个月，单轮约 1s，与库存/质量任务错开不同间隔。
      intervalMs: envInt("INVOICE_SYNC_INTERVAL_MS", 24 * 60 * 60 * 1000),
      startupDelayMs: envInt("SCHEDULER_STARTUP_DELAY_MS", 90_000),
      catchUp: process.env.SCHEDULER_CATCH_UP !== "0",
      shadow,
      run: async () => {
        const result = await syncInvoicesJob()
        // 实际采购发票落库后作废计划页「实际采购」缓存：计划金额/数量不变，
        // 完成率与计划 vs 实际自动跟着新发票刷新。
        if (result.ok) invalidatePlanActuals()
        return result
      },
    },
    {
      name: "ledger-sync",
      // 老项目 lib/ledger.js 同款任务：默认 60 分钟一轮，拉上月+当月整月替换。
      // 单轮实测桥读取 <1s（合同 78 头 / 发票 134 头），写库按 pk upsert。
      intervalMs: envInt("LEDGER_SYNC_INTERVAL_MS", 60 * 60 * 1000),
      startupDelayMs: envInt("SCHEDULER_STARTUP_DELAY_MS", 90_000),
      catchUp: process.env.SCHEDULER_CATCH_UP !== "0",
      shadow,
      run: syncLedgerJob,
    },
    {
      name: "market-sync",
      // 行情：三个外部源（东财期货 / 长江有色 / 钢之家钢铁），老项目同样的 6 小时一轮。
      // 期货盘中会变，但它落的是日 K 收盘口径，6 小时足够；单轮约 1 秒、600 行 upsert。
      // 只影响 market_quote 一张表，与 NC 桥/质量链路无争抢，可与其它任务同相位。
      intervalMs: envInt("MARKET_SYNC_INTERVAL_MS", 6 * 60 * 60 * 1000),
      startupDelayMs: envInt("SCHEDULER_STARTUP_DELAY_MS", 90_000),
      catchUp: process.env.SCHEDULER_CATCH_UP !== "0",
      shadow,
      run: syncMarketJob,
    },
    {
      name: "db-backup",
      // 每小时检查一次：runDbBackup 内部按天幂等（当天已有快照直接跳过），
      // 所以实际每天只备一份（VACUUM INTO 一致快照 + quick_check + 保留 3 天）。
      intervalMs: envInt("DB_BACKUP_INTERVAL_MS", 60 * 60 * 1000),
      startupDelayMs: envInt("SCHEDULER_STARTUP_DELAY_MS", 90_000),
      catchUp: process.env.SCHEDULER_CATCH_UP !== "0",
      shadow,
      run: async () => {
        const result = await runDbBackup()
        // 已有备份在跑（例如管理员刚点了「立即备份」）：跳过本次，不把互斥当成失败。
        if (result.busy) return { ok: true, message: result.message }
        return { ok: result.ok, message: result.message }
      },
    },
    {
      name: "mail-sync",
      // 邮箱发票凭证（只读 IMAP）：每 30 分钟一轮；没绑定任何邮箱时直接空转。
      // 首次不补跑（绑定后由接口后台触发首次同步），避免重启时集中打外部 IMAP。
      intervalMs: envInt("MAIL_SYNC_INTERVAL_MS", 30 * 60 * 1000),
      startupDelayMs: envInt("SCHEDULER_STARTUP_DELAY_MS", 90_000),
      catchUp: false,
      shadow,
      run: runMailSync,
    },
    {
      name: "sessions-cleanup",
      // 老项目同款：每日清理过期登录会话（sessions.expires_at < now）。
      intervalMs: envInt("SESSIONS_CLEANUP_INTERVAL_MS", 24 * 60 * 60 * 1000),
      startupDelayMs: envInt("SCHEDULER_STARTUP_DELAY_MS", 90_000),
      catchUp: process.env.SCHEDULER_CATCH_UP !== "0",
      shadow,
      run: async () => {
        const result = await prisma.session.deleteMany({
          where: { expiresAt: { lt: new Date() } },
        })
        return { ok: true, message: `清理过期会话 ${result.count} 条` }
      },
    },
    {
      name: "swr-keepalive",
      // 老项目同款：质量概览/采购分析/供应星图缓存预热。新栈缓存 TTL 5 分钟，
      // 取 4 分 30 秒一轮（性能复审 N2）：既在 TTL 内命中，又把后台重建周期
      // 从约 8 分钟拉到约 9 分钟；只读本地 SQLite，不打外部桥。
      intervalMs: envInt("SWR_KEEPALIVE_INTERVAL_MS", 4.5 * 60 * 1000),
      startupDelayMs: envInt("SWR_KEEPALIVE_STARTUP_DELAY_MS", 45_000),
      catchUp: false,
      shadow,
      run: warmDecisionCaches,
    },
    {
      name: "data-health",
      // 每日数据健康巡检（6 条断言）；影子判断在 runDataHealth 内部（默认只记基线）。
      // 偏离时 ok=false + message → 落 job_state 的 error/status，设置页调度列表可见。
      intervalMs: envInt("DATA_HEALTH_INTERVAL_MS", 24 * 60 * 60 * 1000),
      startupDelayMs: envInt("SCHEDULER_STARTUP_DELAY_MS", 90_000),
      catchUp: process.env.SCHEDULER_CATCH_UP !== "0",
      shadow,
      run: async () => {
        const result = await runDataHealth()
        return { ok: result.ok, message: result.message }
      },
    },
  ]

  const instance = createScheduler(jobs, prismaJobStore, { shadow })
  globalForScheduler.__pcnScheduler.instance = instance

  void ensureJobStateTable()
    .then(() => instance.start())
    .catch((error) => {
      console.warn(
        `[scheduler] 启动失败: ${error instanceof Error ? error.message : String(error)}`
      )
    })
}
