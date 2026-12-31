// @vitest-environment node
import { mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const authMocks = vi.hoisted(() => ({
  requireSession: vi.fn().mockResolvedValue(null),
}))
vi.mock("@/lib/require-session", () => ({
  requireSession: authMocks.requireSession,
}))
vi.mock("@/lib/db", () => ({
  prisma: {
    $queryRawUnsafe: vi.fn().mockResolvedValue([]),
    planRebuildSnapshot: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue(null),
    },
  },
}))
vi.mock("@/lib/nc-bridge", () => ({
  bridgeBase: vi.fn().mockResolvedValue(null),
}))

import { invalidatePlanCache } from "@/features/reports-plan/rebuild-plan-data"
import { GET } from "./route"

let root = ""
const origPlanBridge = process.env.PLAN_BRIDGE
const origNcBridge = process.env.NC_BRIDGE_URL

beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "pcn-plan-rebuild-api-"))
  process.env.PLAN_SALES_DATA_DIR = path.join(root, "sales-empty")
})

afterAll(async () => {
  delete process.env.PLAN_SALES_DATA_DIR
  await rm(root, { recursive: true, force: true })
})

beforeEach(() => {
  authMocks.requireSession.mockResolvedValue(null)
  invalidatePlanCache()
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

describe("GET /api/plan-rebuild 无桥/断桥降级", () => {
  it("NC_BRIDGE_URL 为空串时直接返回 200 降级空态，不发网络请求且不报 502", async () => {
    process.env.NC_BRIDGE_URL = ""
    const fetchSpy = vi.fn()
    vi.stubGlobal("fetch", fetchSpy)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    const res = await GET(new Request("http://localhost/api/plan-rebuild"))
    expect(res.status).toBe(200)
    expect(res.headers.get("cache-control")).toBe("no-store")
    const body = (await res.json()) as {
      bridgeOffline?: boolean
      warning?: string
      rows: unknown[]
      categories: unknown[]
    }
    expect(body.bridgeOffline).toBe(true)
    expect(body.warning).toContain("未配置 NC 桥")
    expect(body.rows).toEqual([])
    expect(body.categories.length).toBeGreaterThan(0)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(errSpy).not.toHaveBeenCalled()
    expect(
      warnSpy.mock.calls.some((args) => String(args[0]).includes("[api/plan-rebuild]"))
    ).toBe(true)
  })

  it("桥连接拒绝（ECONNREFUSED）时返回 200 降级空态且不刷错误堆栈", async () => {
    const fetchSpy = vi.fn().mockRejectedValue(new TypeError("fetch failed"))
    vi.stubGlobal("fetch", fetchSpy)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    const res = await GET(new Request("http://localhost/api/plan-rebuild"))
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      bridgeOffline?: boolean
      warning?: string
      rows: unknown[]
    }
    expect(body.bridgeOffline).toBe(true)
    expect(body.warning).toContain("NC 桥暂不可达")
    expect(body.rows).toEqual([])
    expect(errSpy).not.toHaveBeenCalled()
    expect(
      warnSpy.mock.calls.some((args) => String(args[0]).includes("[api/plan-rebuild]"))
    ).toBe(true)
  })
})
