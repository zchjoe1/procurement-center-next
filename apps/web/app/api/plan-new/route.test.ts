// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const authMocks = vi.hoisted(() => ({
  requireSession: vi.fn().mockResolvedValue(null),
}))
vi.mock("@/lib/require-session", () => ({
  requireSession: authMocks.requireSession,
}))
vi.mock("@/lib/db", () => ({
  prisma: {
    $queryRawUnsafe: vi.fn().mockResolvedValue([]),
  },
}))
vi.mock("@/lib/nc-bridge", () => ({
  bridgeBase: vi.fn().mockResolvedValue(null),
}))
vi.mock("@/lib/annual-plan-store", () => ({
  getAnnualPlan: vi.fn().mockResolvedValue(null),
}))

import { invalidateNewPlanCache } from "@/features/reports-plan/new-plan"
import { GET } from "./route"

const origPlanBridge = process.env.PLAN_BRIDGE
const origNcBridge = process.env.NC_BRIDGE_URL

beforeEach(() => {
  authMocks.requireSession.mockResolvedValue(null)
  invalidateNewPlanCache()
  delete process.env.PLAN_BRIDGE
  delete process.env.NC_BRIDGE_URL
})

afterEach(() => {
  if (origPlanBridge === undefined) delete process.env.PLAN_BRIDGE
  else process.env.PLAN_BRIDGE = origPlanBridge
  if (origNcBridge === undefined) delete process.env.NC_BRIDGE_URL
  else process.env.NC_BRIDGE_URL = origNcBridge
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("GET /api/plan-new 无桥/断桥降级", () => {
  it("NC_BRIDGE_URL 为空串时返回 200 降级结构且不报 502", async () => {
    process.env.NC_BRIDGE_URL = ""
    const fetchSpy = vi.fn()
    vi.stubGlobal("fetch", fetchSpy)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    const res = await GET(new Request("http://localhost/api/plan-new"))
    expect(res.status).toBe(200)
    expect(res.headers.get("cache-control")).toBe("no-store")
    const body = (await res.json()) as {
      bridgeOffline?: boolean
      warning?: string
      bridgeRows: number
      rawmatRows: number
      rows: unknown[]
    }
    expect(body.bridgeOffline).toBe(true)
    expect(body.warning).toContain("未配置 NC 桥")
    expect(body.bridgeRows).toBe(0)
    expect(body.rawmatRows).toBe(0)
    expect(body.rows).toEqual([])
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(errSpy).not.toHaveBeenCalled()
    expect(warnSpy).toHaveBeenCalledTimes(1)
  })

  it("桥连接失败时返回 200 降级结构且不覆盖后续恢复", async () => {
    const fetchSpy = vi.fn().mockRejectedValue(new TypeError("fetch failed"))
    vi.stubGlobal("fetch", fetchSpy)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const res = await GET(new Request("http://localhost/api/plan-new"))
    expect(res.status).toBe(200)
    const body = (await res.json()) as { bridgeOffline?: boolean; warning?: string }
    expect(body.bridgeOffline).toBe(true)
    expect(body.warning).toContain("NC 桥暂不可达")
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // 桥恢复后立刻返回在线数据（降级态不写入 5 分钟缓存）
    fetchSpy.mockResolvedValue({ ok: true, json: async () => ({ rows: [] }) })
    const recovered = await GET(new Request("http://localhost/api/plan-new"))
    expect(recovered.status).toBe(200)
    const recoveredBody = (await recovered.json()) as { bridgeOffline?: boolean }
    expect(recoveredBody.bridgeOffline).toBeUndefined()
  })
})
