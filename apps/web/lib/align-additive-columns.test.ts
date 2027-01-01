// @vitest-environment node
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"
import { fileURLToPath } from "node:url"

import { afterEach, beforeEach, describe, expect, it } from "vitest"

const SCRIPT = fileURLToPath(
  new URL("../../../scripts/align-additive-columns.mjs", import.meta.url)
)
const ADDITIVE_COLUMNS = ["nc_person", "email", "avatar", "last_login_ip"]

let dir = ""

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "pcn-align-additive-"))
})

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

function runScript(dbPath: string) {
  return spawnSync(process.execPath, [SCRIPT, "--db", dbPath], {
    encoding: "utf8",
    env: { ...process.env },
  })
}

function runScriptWithDatabaseUrl(dbPath: string) {
  return spawnSync(process.execPath, [SCRIPT], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: `file:${dbPath}` },
  })
}

function columnsOf(file: string): string[] {
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    return (
      db.prepare("PRAGMA table_info(users)").all() as { name: string }[]
    ).map((column) => column.name)
  } finally {
    db.close()
  }
}

describe("容器入口 users 加法列预对齐", () => {
  it("缺加法列时补齐、保留原有行，第二次执行无差异并直接放行", () => {
    const dbPath = path.join(dir, "app.db")
    const db = new DatabaseSync(dbPath)
    try {
      db.exec(
        "CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL)"
      )
      db.exec("INSERT INTO users (id, username) VALUES (1, 'admin')")
    } finally {
      db.close()
    }

    const first = runScript(dbPath)
    expect(first.status, first.stderr).toBe(0)
    expect(columnsOf(dbPath)).toEqual(
      expect.arrayContaining(["id", "username", ...ADDITIVE_COLUMNS])
    )

    const check = new DatabaseSync(dbPath, { readOnly: true })
    try {
      const row = check
        .prepare(
          "SELECT id, username, nc_person, email, avatar, last_login_ip FROM users WHERE id = 1"
        )
        .get() as Record<string, unknown>
      expect(row).toEqual({
        id: 1,
        username: "admin",
        nc_person: "",
        email: "",
        avatar: "",
        last_login_ip: "",
      })
    } finally {
      check.close()
    }

    const second = runScript(dbPath)
    expect(second.status, second.stderr).toBe(0)
    expect(second.stdout).not.toContain("已预对齐")
    expect(columnsOf(dbPath)).toEqual(
      expect.arrayContaining(["id", "username", ...ADDITIVE_COLUMNS])
    )
  })

  it("users 列已齐时不改动原表", () => {
    const dbPath = path.join(dir, "app.db")
    const db = new DatabaseSync(dbPath)
    try {
      db.exec(
        "CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL, nc_person TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', avatar TEXT NOT NULL DEFAULT '', last_login_ip TEXT NOT NULL DEFAULT '')"
      )
      db.exec("INSERT INTO users (id, username) VALUES (1, 'admin')")
    } finally {
      db.close()
    }

    const result = runScript(dbPath)
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).not.toContain("已预对齐")
    expect(columnsOf(dbPath)).toEqual(["id", "username", ...ADDITIVE_COLUMNS])
  })

  it("不传 --db 时按 entrypoint 的 DATABASE_URL 方式补齐", () => {
    const dbPath = path.join(dir, "app.db")
    const db = new DatabaseSync(dbPath)
    try {
      db.exec(
        "CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL)"
      )
    } finally {
      db.close()
    }

    const result = runScriptWithDatabaseUrl(dbPath)
    expect(result.status, result.stderr).toBe(0)
    expect(columnsOf(dbPath)).toEqual(
      expect.arrayContaining(["id", "username", ...ADDITIVE_COLUMNS])
    )
  })

  it("没有 users 表时直接放行，不创建表", () => {
    const dbPath = path.join(dir, "app.db")
    const db = new DatabaseSync(dbPath)
    try {
      db.exec("CREATE TABLE other (x INTEGER)")
    } finally {
      db.close()
    }

    const result = runScript(dbPath)
    expect(result.status, result.stderr).toBe(0)

    const check = new DatabaseSync(dbPath, { readOnly: true })
    try {
      const names = (
        check
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
          .all() as { name: string }[]
      ).map((row) => row.name)
      expect(names).toEqual(["other"])
    } finally {
      check.close()
    }
  })

  it("库文件不存在时直接成功，不创建新库", () => {
    const dbPath = path.join(dir, "missing.db")
    const result = runScript(dbPath)
    expect(result.status, result.stderr).toBe(0)
    expect(fs.existsSync(dbPath)).toBe(false)
  })
})
