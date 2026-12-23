import { NextRequest, NextResponse } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getScheduler: vi.fn(),
}))

vi.mock("@/lib/require-admin", () => ({ requireAdmin: mocks.requireAdmin }))
vi.mock("@/lib/scheduler", () => ({ getScheduler: mocks.getScheduler }))

import { POST } from "./route"

const req = (body: unknown) =>
  new NextRequest("http://localhost/api/scheduler/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

beforeEach(() => {
  mocks.requireAdmin.mockReset()
  mocks.getScheduler.mockReset()
  mocks.requireAdmin.mockResolvedValue(null)
})

describe("POST /api/scheduler/run", () => {
  it("非管理员被挡住", async () => {
    mocks.requireAdmin.mockResolvedValue(
      NextResponse.json({ ok: false, error: "仅管理员可执行此操作" }, { status: 403 })
    )
    const res = await POST(req({ name: "db-backup" }))
    expect(res.status).toBe(403)
    expect(mocks.getScheduler).not.toHaveBeenCalled()
  })

  it("缺少任务名返回 400", async () => {
    const res = await POST(req({}))
    expect(res.status).toBe(400)
  })

  it("调度器未运行时返回 503", async () => {
    mocks.getScheduler.mockReturnValue(null)
    const res = await POST(req({ name: "db-backup" }))
    expect(res.status).toBe(503)
  })

  it("正常补跑返回 200 与结果消息", async () => {
    const runNow = vi.fn(async () => ({ ok: true, message: "备份完成" }))
    mocks.getScheduler.mockReturnValue({ runNow })
    const res = await POST(req({ name: "db-backup" }))
    expect(res.status).toBe(200)
    const body = (await res.json()) as { ok: boolean; message: string }
    expect(body.ok).toBe(true)
    expect(body.message).toBe("备份完成")
    expect(runNow).toHaveBeenCalledWith("db-backup")
  })

  it("任务正在运行时返回 409（防重）", async () => {
    mocks.getScheduler.mockReturnValue({
      runNow: vi.fn(async () => ({ ok: false, message: "该任务正在运行，稍后再试", running: true })),
    })
    const res = await POST(req({ name: "inventory-sync" }))
    expect(res.status).toBe(409)
  })

  it("未知任务返回 400", async () => {
    mocks.getScheduler.mockReturnValue({
      runNow: vi.fn(async () => ({ ok: false, message: "未知任务：x", notFound: true })),
    })
    const res = await POST(req({ name: "x" }))
    expect(res.status).toBe(400)
  })
})
