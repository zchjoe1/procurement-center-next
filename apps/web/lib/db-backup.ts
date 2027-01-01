import { randomUUID } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { PrismaClient } from "@prisma/client"

/**
 * SQLite 每日备份（老系统 lib/backup.js 的等价最小实现）。
 *
 * 走 `VACUUM INTO` 生成一致快照（WAL 下也安全）→ `PRAGMA quick_check` 校验 →
 * 原子 rename 到 `app-YYYYMMDD.db` → 按天滚动清理。
 *
 * ⛔ 关键约束：
 * - 备份目录默认与库同目录的 `db-backups/`：生产库在挂载卷 /app/apps/web/data 里，
 *   备份必须落在同一卷，容器重建才不丢（备份进 /tmp 等于没备）。
 * - 目录/保留天数可被 env 覆盖：BACKUP_DIR、BACKUP_KEEP_DAYS（默认 3 天，下限 3 份，
 *   与老系统 2026-09-12 起「3 天滚动」一致）。
 * - ⛔ 仅生产库开启备份：默认只有 DATABASE_URL 指向生产挂载卷
 *   `/app/apps/web/data/app.db` 时才跑，测试库/开发库一律跳过；
 *   `DB_BACKUP_ENABLED=0/1` 可显式关闭/强制开启（见 isBackupEnabled）。
 * - 一天只备一份：当天文件已存在且非空 → 直接跳过（scheduler 每小时检查）。
 * - 绝不 throw 到调度链：失败返回 { ok:false }，由 job_state 留痕（日志不在卷上）。
 * - 恢复：停容器 → 把选中的 app-YYYYMMDD.db 拷回 DATABASE_URL 指向的库文件
 *   （同时删掉同名 -wal / -shm）→ 起容器。历史备份会丢失，这是快照语义。
 * - ⛔ 绝不用 node:sqlite 打开 live 库做 VACUUM INTO：2026-12-19 生产事故——容器内
 *   Node 22.24 自带 SQLite 3.54，Prisma 引擎是旧版 SQLite；两个版本同时打开同一
 *   WAL 库，备份开始的同一秒 Prisma 侧 job_state 页损坏（database disk image is
 *   malformed / disk I/O error），调度器与台账接口全 500。VACUUM INTO 必须走
 *   与应用同一版本、同一引擎的 Prisma 连接执行。
 */

/**
 * 运行时再取 node:sqlite（仅用于对**快照副本**做 quick_check，绝不碰 live 库）：
 * scheduler 会静态 import 本模块，而 vitest 的 jsdom 测试也在同一环境里解析依赖 ——
 * 顶层 import 或动态 import("node:sqlite") 都会让 Vite 在转换阶段直接报
 * 「Cannot bundle Node.js built-in」。用 Node 22.3+ 的 process.getBuiltinModule
 * 取内置模块，Vite 不会去解析字符串参数。
 */
type DatabaseSyncCtor = typeof import("node:sqlite").DatabaseSync

function loadDatabaseSync(): DatabaseSyncCtor {
  const loader = (
    process as unknown as {
      getBuiltinModule?: (id: string) => unknown
    }
  ).getBuiltinModule
  if (typeof loader !== "function") {
    throw new Error("当前 Node 不支持 node:sqlite（需 22.3+）")
  }
  const mod = loader.call(process, "node:sqlite") as
    | { DatabaseSync?: DatabaseSyncCtor }
    | undefined
  if (!mod?.DatabaseSync) throw new Error("node:sqlite 加载失败")
  return mod.DatabaseSync
}

const BACKUP_RE = /^app-\d{8}\.db$/
const MIN_KEEP = 3

const pad2 = (n: number) => String(n).padStart(2, "0")

export function backupStamp(date: Date): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`
}

function humanSize(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)}GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)}MB`
  return `${Math.max(1, Math.round(bytes / 1024))}KB`
}

/**
 * 解析 SQLite 库文件的绝对路径。
 * Prisma 的相对 `file:` 是相对 prisma/ 目录解析的（dev 的 `file:../data/app.db`
 * → apps/web/data/app.db），生产给的是绝对路径 `/app/apps/web/data/app.db`。
 */
export function resolveDbPath(
  env: Record<string, string | undefined> = process.env,
  cwd: string = process.cwd()
): string {
  const raw = (env.DATABASE_URL || "").replace(/^file:/, "").split("?")[0]
  if (!raw) return path.resolve(/* turbopackIgnore: true */ cwd, "prisma", "../data/app.db")
  if (path.isAbsolute(raw)) return raw
  // 相对路径按 prisma/ 目录解析（Prisma SQLite 的规则）；cwd 是仓库根时兼容 apps/web。
  const viaPrisma = path.resolve(/* turbopackIgnore: true */ cwd, "prisma", raw)
  if (!fs.existsSync(/* turbopackIgnore: true */ viaPrisma)) {
    const viaRoot = path.resolve(/* turbopackIgnore: true */ cwd, "apps/web/prisma", raw)
    if (fs.existsSync(/* turbopackIgnore: true */ viaRoot)) return viaRoot
  }
  return viaPrisma
}

/** 生产库绝对路径（docker-compose 挂载卷；见 AGENTS.md 与 .env.deploy.example）。 */
export const PROD_DB_PATH = "/app/apps/web/data/app.db"

/**
 * 是否允许备份：默认仅生产库开启，测试库/开发库不产生备份；
 * DB_BACKUP_ENABLED=0 显式关、=1 显式开（覆盖路径判定）。
 */
export function isBackupEnabled(
  dbPath: string = resolveDbPath(),
  env: Record<string, string | undefined> = process.env
): boolean {
  const flag = env.DB_BACKUP_ENABLED?.trim().toLowerCase()
  if (flag === "1" || flag === "true") return true
  if (flag === "0" || flag === "false") return false
  return path.resolve(dbPath) === PROD_DB_PATH
}

export type DbBackupOptions = {
  dbPath?: string
  backupDir?: string
  keepDays?: number
  now?: Date
}

export type DbBackupFile = { name: string; size: number; mtimeMs: number }

export type DbBackupListing = {
  dir: string
  keepDays: number
  count: number
  totalBytes: number
  files: DbBackupFile[]
}

/** 备份目录：env BACKUP_DIR 优先，否则与库同目录的 db-backups/。 */
export function resolveBackupDir(
  env: Record<string, string | undefined> = process.env,
  dbPath: string = resolveDbPath(env)
): string {
  return env.BACKUP_DIR ?? path.join(/* turbopackIgnore: true */ path.dirname(dbPath), "db-backups")
}

/** 保留天数：env BACKUP_KEEP_DAYS 优先，默认 3，下限 MIN_KEEP。 */
export function resolveKeepDays(
  env: Record<string, string | undefined> = process.env
): number {
  const envKeep = Number(env.BACKUP_KEEP_DAYS)
  return Math.max(
    MIN_KEEP,
    Math.floor(Number.isFinite(envKeep) && envKeep > 0 ? envKeep : 3)
  )
}

/**
 * 备份清单（系统设置页「数据备份」板块用）：份数、总占用、每份大小与时间。
 * 只读目录，不碰库；目录不存在返回空清单。
 */
export function listBackupListing(
  options: DbBackupOptions = {}
): DbBackupListing {
  const dbPath = options.dbPath ?? resolveDbPath()
  const dir = options.backupDir ?? resolveBackupDir(process.env, dbPath)
  const keepDays = Math.max(MIN_KEEP, Math.floor(options.keepDays ?? resolveKeepDays()))
  const files: DbBackupFile[] = []
  for (const name of listBackups(dir)) {
    try {
      const stat = fs.statSync(
        /* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ dir, name)
      )
      files.push({ name, size: stat.size, mtimeMs: stat.mtimeMs })
    } catch {
      // 列目录与 stat 之间被清理掉的文件直接跳过
    }
  }
  return {
    dir,
    keepDays,
    count: files.length,
    totalBytes: files.reduce((sum, file) => sum + file.size, 0),
    files,
  }
}

export type DbBackupResult = {
  ok: boolean
  message: string
  file?: string
  skipped?: boolean
  count?: number
  /** 已有备份在运行：本次没有执行，调用方据此返回 409/跳过，不当作备份失败。 */
  busy?: boolean
}

function listBackups(dir: string): string[] {
  try {
    return fs
      .readdirSync(/* turbopackIgnore: true */ dir)
      .filter((name) => BACKUP_RE.test(name))
      .sort()
  } catch {
    return []
  }
}

function prune(dir: string, keepDays: number): void {
  const all = listBackups(dir)
  if (all.length <= keepDays) return
  for (const name of all.slice(0, all.length - keepDays)) {
    try {
      fs.rmSync(
        /* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ dir, name),
        { force: true }
      )
    } catch {
      // 清理失败不影响本次备份结果
    }
  }
}

/**
 * 用 Prisma 引擎（与应用同一 SQLite 版本）对 live 库执行 VACUUM INTO。
 * 单独建一个只指向库文件的短暂客户端，用完即断，不挤占应用连接池。
 */
async function vacuumInto(dbPath: string, target: string): Promise<void> {
  const client = new PrismaClient({ datasourceUrl: `file:${dbPath}` })
  try {
    // PRAGMA 有返回值，必须走 queryRaw；设置失败也不影响后续 VACUUM（按默认 busy 处理）。
    await client
      .$queryRawUnsafe("PRAGMA busy_timeout = 8000")
      .catch(() => undefined)
    await client.$executeRawUnsafe(`VACUUM INTO '${target.replace(/'/g, "''")}'`)
  } finally {
    await client.$disconnect().catch(() => {})
  }
}

/**
 * 进程内备份锁：调度器与 /api/backup 共用。
 * 挂到 globalThis 是因为 Next 的 route handler 与 instrumentation 可能加载不同的模块实例，
 * 模块级变量无法保证互斥；同一 Node 进程内必须只允许一个 VACUUM INTO 在跑。
 */
const globalForBackup = globalThis as unknown as {
  __pcnDbBackupRunning?: boolean
}

function tryAcquireBackupLock(): boolean {
  if (globalForBackup.__pcnDbBackupRunning) return false
  globalForBackup.__pcnDbBackupRunning = true
  return true
}

function releaseBackupLock(): void {
  globalForBackup.__pcnDbBackupRunning = false
}

export async function runDbBackup(options: DbBackupOptions = {}): Promise<DbBackupResult> {
  if (!tryAcquireBackupLock()) {
    return { ok: false, busy: true, message: "正在备份，请稍后再试" }
  }
  try {
    return await runDbBackupUnlocked(options)
  } finally {
    releaseBackupLock()
  }
}

async function runDbBackupUnlocked(options: DbBackupOptions = {}): Promise<DbBackupResult> {
  const now = options.now ?? new Date()
  const dbPath = options.dbPath ?? resolveDbPath()
  if (!isBackupEnabled(dbPath)) {
    return {
      ok: true,
      skipped: true,
      message: "非生产库，已跳过备份（设 DB_BACKUP_ENABLED=1 可强制开启）",
    }
  }
  // ⛔ turbopackIgnore：dbPath 与 backupDir 均为运行期数据卷路径，不纳入 build 文件追踪。
  if (!fs.existsSync(/* turbopackIgnore: true */ dbPath)) {
    return { ok: false, message: `数据库不存在：${dbPath}` }
  }
  const keepDays = Math.max(MIN_KEEP, Math.floor(options.keepDays ?? resolveKeepDays()))
  const backupDir = options.backupDir ?? resolveBackupDir(process.env, dbPath)
  const name = `app-${backupStamp(now)}.db`
  const target = path.join(/* turbopackIgnore: true */ backupDir, name)

  let DatabaseSync: DatabaseSyncCtor
  try {
    DatabaseSync = loadDatabaseSync()
  } catch (error) {
    return {
      ok: false,
      message: `备份失败（node:sqlite 不可用）：${error instanceof Error ? error.message : String(error)}`,
    }
  }

  try {
    fs.mkdirSync(/* turbopackIgnore: true */ backupDir, { recursive: true })
    if (
      fs.existsSync(/* turbopackIgnore: true */ target) &&
      fs.statSync(/* turbopackIgnore: true */ target).size > 0
    ) {
      prune(backupDir, keepDays)
      return {
        ok: true,
        skipped: true,
        file: target,
        count: listBackups(backupDir).length,
        message: `今日已备份 ${name}（${humanSize(fs.statSync(/* turbopackIgnore: true */ target).size)}）`,
      }
    }
    fs.rmSync(/* turbopackIgnore: true */ target, { force: true })

    // 唯一临时名：并发请求即使绕过锁（或同进程多实例）也不会撞同一临时文件。
    const tmp = path.join(
      /* turbopackIgnore: true */ backupDir,
      `.${name}.tmp-${process.pid}-${randomUUID()}`
    )
    fs.rmSync(/* turbopackIgnore: true */ tmp, { force: true })
    await vacuumInto(dbPath, tmp)

    // 完整性校验：坏快照不算备份成功，删掉临时文件留痕失败。
    let verdict = ""
    const check = new DatabaseSync(tmp, { readOnly: true })
    try {
      const row = check.prepare("PRAGMA quick_check").get() as
        | Record<string, unknown>
        | undefined
      verdict = row ? String(Object.values(row)[0]) : ""
    } finally {
      check.close()
    }
    if (verdict !== "ok") {
      fs.rmSync(/* turbopackIgnore: true */ tmp, { force: true })
      return { ok: false, message: `备份完整性校验失败：${verdict || "无结果"}` }
    }

    fs.renameSync(/* turbopackIgnore: true */ tmp, target)
    prune(backupDir, keepDays)
    const size = fs.statSync(/* turbopackIgnore: true */ target).size
    return {
      ok: true,
      file: target,
      count: listBackups(backupDir).length,
      message: `备份完成 ${name}（${humanSize(size)}，保留 ${listBackups(backupDir).length} 份）`,
    }
  } catch (error) {
    return {
      ok: false,
      message: `备份失败：${error instanceof Error ? error.message : String(error)}`,
    }
  }
}
