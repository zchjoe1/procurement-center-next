import { NextRequest, NextResponse } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  listBackupListing: vi.fn(),
  runDbBackup: vi.fn(),
}))

vi.mock("@/lib/require-admin", () => ({ requireAdmin: mocks.requireAdmin }))
vi.mock("@/lib/db-backup", () => ({
  listBackupListing: mocks.listBackupListing,
  runDbBackup: mocks.runDbBackup,
}))

import { GET, POST } from "./route"

const req = () => new NextRequest("http://localhost/api/backup")

beforeEach(() => {
  mocks.requireAdmin.mockReset()
  mocks.listBackupListing.mockReset()
  mocks.runDbBackup.mockReset()
  mocks.requireAdmin.mockResolvedValue(null)
})

describe("/api/backup", () => {
  it("非管理员被挡住，不读目录", async () => {
    mocks.requireAdmin.mockResolvedValue(
      NextResponse.json({ ok: false, error: "仅管理员可执行此操作" }, { status: 403 })
    )
    const res = await GET(req())
    expect(res.status).toBe(403)
    expect(mocks.listBackupListing).not.toHaveBeenCalled()
  })

  it("GET 返回份数、总占用、保留天数与文件清单", async () => {
    mocks.listBackupListing.mockReturnValue({
      dir: "/data/db-backups",
      keepDays: 3,
      count: 2,
      totalBytes: 3072,
      files: [
        { name: "app-20261221.db", size: 1024, mtimeMs: 1 },
        { name: "app-20261222.db", size: 2048, mtimeMs: 2 },
      ],
    })
    const res = await GET(req())
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      ok: boolean
      count: number
      totalBytes: number
      keepDays: number
    }
    expect(body.ok).toBe(true)
    expect(body.count).toBe(2)
    expect(body.totalBytes).toBe(3072)
    expect(body.keepDays).toBe(3)
  })

  it("POST 立即备份成功返回 message 与份数", async () => {
    mocks.runDbBackup.mockResolvedValue({
      ok: true,
      message: "备份完成 app-20261223.db",
      file: "/data/db-backups/app-20261223.db",
      count: 3,
    })
    const res = await POST(req())
    expect(res.status).toBe(200)
    const body = (await res.json()) as { ok: boolean; message: string; count: number }
    expect(body.ok).toBe(true)
    expect(body.count).toBe(3)
    expect(body.message).toContain("备份完成")
  })

  it("POST 失败返回 500 且带 error", async () => {
    mocks.runDbBackup.mockResolvedValue({ ok: false, message: "数据库不存在：/x" })
    const res = await POST(req())
    expect(res.status).toBe(500)
    const body = (await res.json()) as { ok: boolean; error: string }
    expect(body.ok).toBe(false)
    expect(body.error).toContain("数据库不存在")
  })

  it("POST 并发备份中返回 409 与正在备份提示", async () => {
    mocks.runDbBackup.mockResolvedValue({
      ok: false,
      busy: true,
      message: "正在备份，请稍后再试",
    })
    const res = await POST(req())
    expect(res.status).toBe(409)
    const body = (await res.json()) as {
      ok: boolean
      busy: boolean
      error: string
    }
    expect(body.ok).toBe(false)
    expect(body.busy).toBe(true)
    expect(body.error).toContain("正在备份")
  })
})
