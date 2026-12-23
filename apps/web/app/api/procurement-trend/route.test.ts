// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest"

const dbMocks = vi.hoisted(() => ({
  queryRawUnsafe: vi.fn(),
  requireSession: vi.fn().mockResolvedValue(null),
}))

vi.mock("@/lib/require-session", () => ({
  requireSession: dbMocks.requireSession,
}))
vi.mock("@/lib/db", () => ({
  prisma: {
    $queryRawUnsafe: dbMocks.queryRawUnsafe,
  },
}))

import { GET } from "./route"

describe("GET /api/procurement-trend", () => {
  afterEach(() => {
    dbMocks.queryRawUnsafe.mockReset()
    dbMocks.requireSession.mockResolvedValue(null)
  })

  it("空库时返回 200 空数据而不是 502", async () => {
    dbMocks.queryRawUnsafe.mockResolvedValueOnce([])

    const res = await GET(new Request("http://localhost/api/procurement-trend"))
    expect(res.status).toBe(200)

    const data = await res.json()
    expect(data.year).toBe(new Date().getFullYear())
    expect(data.years).toEqual([])
    expect(data.months).toHaveLength(12)
    expect(
      data.months.every(
        (m: { cur: number | null; prev: number | null; yoy: number | null }) =>
          m.cur === null && m.prev === null && m.yoy === null
      )
    ).toBe(true)
    expect(data.kpi).toEqual({
      curTotal: 0,
      prevTotal: 0,
      yoyPct: null,
      peakMonth: null,
      peakValue: null,
      monthCount: 0,
      avg: 0,
    })
  })

  it("数据库查询报错时返回 502", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    dbMocks.queryRawUnsafe.mockRejectedValueOnce(new Error("db offline"))

    const res = await GET(new Request("http://localhost/api/procurement-trend"))
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: "取数失败，请稍后重试" })
    errSpy.mockRestore()
  })
})
