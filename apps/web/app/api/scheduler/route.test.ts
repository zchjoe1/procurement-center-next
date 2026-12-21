import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  findMany: vi.fn(),
  getSessionUser: vi.fn(),
  tokenFromCookie: vi.fn(),
}))

vi.mock("@/lib/require-admin", () => ({ requireAdmin: mocks.requireAdmin }))
vi.mock("@/lib/db", () => ({
  prisma: { jobState: { findMany: mocks.findMany, upsert: vi.fn() } },
}))
vi.mock("@/lib/auth", () => ({
  getSessionUser: mocks.getSessionUser,
  tokenFromCookie: mocks.tokenFromCookie,
}))
vi.mock("@/lib/scheduler", () => ({ getScheduler: () => null }))

import { GET } from "./route"

const req = () => new NextRequest("http://localhost/api/scheduler")

beforeEach(() => {
  mocks.requireAdmin.mockReset()
  mocks.findMany.mockReset()
  mocks.getSessionUser.mockReset()
  mocks.tokenFromCookie.mockReset()
  mocks.requireAdmin.mockResolvedValue(null)
  mocks.findMany.mockResolvedValue([])
})

/** 后台实际注册的任务名（与 lib/scheduler.ts startScheduler 一一对应）。 */
const REGISTERED = [
  "inventory-sync",
  "ledger-sync",
  "market-sync",
  "quality-sync",
  "invoice-sync",
  "db-backup",
  "mail-sync",
  "data-health",
  "swr-keepalive",
  "sessions-cleanup",
]

describe("GET /api/scheduler", () => {
  it("邮件同步任务在清单里（漏登记会让设置页看不到它）", async () => {
    const res = await GET(req())
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      jobs: { name: string; label: string; defaultIntervalMs: number }[]
    }
    const mail = body.jobs.find((j) => j.name === "mail-sync")
    expect(mail).toBeTruthy()
    expect(mail?.label).toBe("邮箱凭证同步")
    expect(mail?.defaultIntervalMs).toBe(30 * 60 * 1000)
  })

  it("接口清单覆盖全部已注册任务，没有遗漏", async () => {
    const res = await GET(req())
    const body = (await res.json()) as { jobs: { name: string }[] }
    expect(body.jobs.map((j) => j.name).sort()).toEqual([...REGISTERED].sort())
  })

  it("任务还没跑过时用默认值，跑过后取 job_state", async () => {
    mocks.findMany.mockResolvedValue([
      {
        name: "mail-sync",
        intervalMs: 0,
        enabled: true,
        lastAt: "2026-12-21T01:00:00Z",
        lastOkAt: "2026-12-21T01:00:00Z",
        status: "ok",
        runs: 2,
        lastMs: 1200,
        error: "",
      },
    ])
    const res = await GET(req())
    const body = (await res.json()) as {
      jobs: { name: string; status: string; runs: number; lastMs: number; lastAt: string }[]
    }
    const mail = body.jobs.find((j) => j.name === "mail-sync")
    expect(mail?.status).toBe("ok")
    expect(mail?.runs).toBe(2)
    expect(mail?.lastMs).toBe(1200)
    expect(mail?.lastAt).toBe("2026-12-21T01:00:00Z")
  })
})
