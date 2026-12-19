// @vitest-environment node
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"

import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { backupStamp, resolveDbPath, runDbBackup } from "./db-backup"

let dir = ""

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "pcn-backup-"))
})

afterEach(() => {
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
})
