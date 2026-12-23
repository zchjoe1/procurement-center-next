// @vitest-environment node
import { mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { PrismaClient } from "@prisma/client"
import { afterEach, describe, expect, it } from "vitest"

import { ensureSqlitePragmas } from "@/lib/db"

const tempDirs: string[] = []

afterEach(async () => {
  while (tempDirs.length) {
    const dir = tempDirs.pop()!
    await rm(dir, { recursive: true, force: true })
  }
})

describe("ensureSqlitePragmas", () => {
  it("幂等启用 WAL、busy_timeout=5000 与 synchronous=NORMAL", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "pcn-db-pragma-"))
    tempDirs.push(dir)
    const dbFile = path.join(dir, "test.db")
    const client = new PrismaClient({ datasourceUrl: `file:${dbFile}` })

    try {
      const first = await ensureSqlitePragmas(client)
      expect(first).toEqual({
        busyTimeout: 5000,
        journalMode: "wal",
        synchronous: "NORMAL",
      })

      // 再次调用应幂等且保持期望状态
      const second = await ensureSqlitePragmas(client)
      expect(second).toEqual(first)

      const timeoutRows = await client.$queryRawUnsafe<{ timeout: bigint | number }[]>(
        "PRAGMA busy_timeout"
      )
      const modeRows = await client.$queryRawUnsafe<{ journal_mode: string }[]>(
        "PRAGMA journal_mode"
      )
      const syncRows = await client.$queryRawUnsafe<{ synchronous: bigint | number }[]>(
        "PRAGMA synchronous"
      )
      expect(Number(timeoutRows[0]?.timeout)).toBe(5000)
      expect(String(modeRows[0]?.journal_mode).toLowerCase()).toBe("wal")
      // SQLite PRAGMA synchronous: 1 = NORMAL
      expect(Number(syncRows[0]?.synchronous)).toBe(1)
    } finally {
      await client.$disconnect()
    }
  })
})
