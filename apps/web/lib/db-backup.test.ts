// @vitest-environment node
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"

import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  PROD_DB_PATH,
  backupStamp,
  isBackupEnabled,
  listBackupListing,
  resolveDbPath,
  runDbBackup,
} from "./db-backup"

let dir = ""
const prevBackupEnabled = process.env.DB_BACKUP_ENABLED

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "pcn-backup-"))
  // 现有用例用临时库路径验证备份逻辑，统一显式开启；门禁行为单独测。
  process.env.DB_BACKUP_ENABLED = "1"
})

afterEach(() => {
  if (prevBackupEnabled === undefined) delete process.env.DB_BACKUP_ENABLED
  else process.env.DB_BACKUP_ENABLED = prevBackupEnabled
  fs.rmSync(dir, { recursive: true, force: true })
})

function makeDb(file: string): void {
  const db = new DatabaseSync(file)
  try {
    db.exec("CREATE TABLE t (x INTEGER)")
    db.exec("INSERT INTO t (x) VALUES (42)")
  } finally {
    db.close()
  }
}

describe("数据库备份", () => {
  it("VACUUM INTO 生成可读快照，当天二次运行跳过", async () => {
    const dbPath = path.join(dir, "app.db")
    const backupDir = path.join(dir, "bk")
    makeDb(dbPath)
    const now = new Date(2026, 11, 19)

    const first = await runDbBackup({ dbPath, backupDir, now })
    expect(first.ok).toBe(true)
    expect(first.skipped).toBeUndefined()
    expect(path.basename(first.file!)).toBe("app-20261219.db")

    const copy = new DatabaseSync(first.file!, { readOnly: true })
    try {
      const row = copy.prepare("SELECT x FROM t").get() as { x: number }
      expect(row.x).toBe(42)
      const check = copy.prepare("PRAGMA quick_check").get() as Record<string, unknown>
      expect(Object.values(check)[0]).toBe("ok")
    } finally {
      copy.close()
    }

    const second = await runDbBackup({ dbPath, backupDir, now })
    expect(second.ok).toBe(true)
    expect(second.skipped).toBe(true)
  })

  it("按天滚动保留（默认至少 3 份，删最旧）", async () => {
    const dbPath = path.join(dir, "app.db")
    const backupDir = path.join(dir, "bk")
    makeDb(dbPath)
    fs.mkdirSync(backupDir, { recursive: true })
    for (const day of ["10", "11", "12", "13", "14"]) {
      fs.writeFileSync(path.join(backupDir, `app-202612${day}.db`), "x")
    }

    const result = await runDbBackup({
      dbPath,
      backupDir,
      now: new Date(2026, 11, 19),
    })
    expect(result.ok).toBe(true)
    const names = fs.readdirSync(backupDir).filter((n) => n.startsWith("app-")).sort()
    // 6 份（5 份旧 + 今日）滚动到 3 份：最新三份
    expect(names).toEqual(["app-20261213.db", "app-20261214.db", "app-20261219.db"])
  })

  it("库不存在时返回 ok:false 不抛错", async () => {
    const result = await runDbBackup({
      dbPath: path.join(dir, "missing.db"),
      backupDir: path.join(dir, "bk"),
      now: new Date(2026, 11, 19),
    })
    expect(result.ok).toBe(false)
    expect(result.message).toContain("数据库不存在")
  })

  it("并发调用只执行一次，第二次返回正在备份，结束后锁释放", async () => {
    const dbPath = path.join(dir, "app.db")
    const backupDir = path.join(dir, "bk")
    makeDb(dbPath)
    const now = new Date(2026, 11, 19)

    const [first, second] = await Promise.all([
      runDbBackup({ dbPath, backupDir, now }),
      runDbBackup({ dbPath, backupDir, now }),
    ])
    const results = [first, second]
    expect(results.filter((result) => result.ok)).toHaveLength(1)
    const busy = results.find((result) => !result.ok)
    expect(busy?.busy).toBe(true)
    expect(busy?.message).toContain("正在备份")

    // 锁释放后再次调用不会误报“正在备份”；当天已有快照时仍走原幂等跳过逻辑。
    const after = await runDbBackup({ dbPath, backupDir, now })
    expect(after.ok).toBe(true)
    expect(after.busy).toBeUndefined()
    expect(after.skipped).toBe(true)
  })

  it("备份失败后也会释放锁", async () => {
    const missing = path.join(dir, "missing.db")
    const options = {
      dbPath: missing,
      backupDir: path.join(dir, "bk"),
      now: new Date(2026, 11, 19),
    }
    const first = await runDbBackup(options)
    expect(first.ok).toBe(false)
    expect(first.busy).toBeUndefined()

    const second = await runDbBackup(options)
    expect(second.ok).toBe(false)
    expect(second.busy).toBeUndefined()
    expect(second.message).toContain("数据库不存在")
  })

  it("备份文件名按本地日期", () => {
    expect(backupStamp(new Date(2026, 0, 5))).toBe("20260105")
  })

  it("解析 DATABASE_URL：绝对路径原样、相对路径按 prisma 目录解析", () => {
    expect(resolveDbPath({ DATABASE_URL: "file:/app/apps/web/data/app.db" })).toBe(
      "/app/apps/web/data/app.db"
    )
    const rel = resolveDbPath({ DATABASE_URL: "file:../data/app.db" }, "/tmp/none-cwd")
    expect(rel).toBe(path.resolve("/tmp/none-cwd", "prisma", "../data/app.db"))
  })

  it("备份清单给出份数、总占用、每份大小，只认 app-YYYYMMDD.db", () => {
    const backupDir = path.join(dir, "bk")
    fs.mkdirSync(backupDir, { recursive: true })
    fs.writeFileSync(path.join(backupDir, "app-20261221.db"), Buffer.alloc(1024))
    fs.writeFileSync(path.join(backupDir, "app-20261222.db"), Buffer.alloc(2048))
    fs.writeFileSync(path.join(backupDir, "notes.txt"), "ignore me")

    const listing = listBackupListing({ backupDir, keepDays: 3 })

    expect(listing.count).toBe(2)
    expect(listing.totalBytes).toBe(3072)
    expect(listing.keepDays).toBe(3)
    expect(listing.files.map((file) => file.name)).toEqual([
      "app-20261221.db",
      "app-20261222.db",
    ])
    expect(listing.files[1]?.size).toBe(2048)
  })

  it("备份目录不存在时清单为空，不抛错", () => {
    const listing = listBackupListing({ backupDir: path.join(dir, "missing") })
    expect(listing.count).toBe(0)
    expect(listing.files).toEqual([])
    expect(listing.totalBytes).toBe(0)
  })
})

describe("仅生产库备份", () => {
  it("默认只有生产挂载路径开启，测试库跳过且不建备份目录", async () => {
    delete process.env.DB_BACKUP_ENABLED
    const dbPath = path.join(dir, "app.db")
    const backupDir = path.join(dir, "bk")
    makeDb(dbPath)

    const result = await runDbBackup({ dbPath, backupDir, now: new Date(2026, 11, 19) })

    expect(result.ok).toBe(true)
    expect(result.skipped).toBe(true)
    expect(result.message).toContain("非生产库")
    expect(fs.existsSync(backupDir)).toBe(false)
    expect(isBackupEnabled(PROD_DB_PATH, {})).toBe(true)
    expect(isBackupEnabled(dbPath, {})).toBe(false)
  })

  it("DB_BACKUP_ENABLED=0/1 可覆盖路径判定", () => {
    expect(isBackupEnabled(PROD_DB_PATH, { DB_BACKUP_ENABLED: "0" })).toBe(false)
    expect(isBackupEnabled("/tmp/dev/app.db", { DB_BACKUP_ENABLED: "1" })).toBe(true)
  })
})
