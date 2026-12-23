import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { buildRebuildPlanData, cookiesMock, getSessionUser } = vi.hoisted(() => ({
  buildRebuildPlanData: vi.fn(),
  cookiesMock: vi.fn(),
  getSessionUser: vi.fn(),
}))

vi.mock("@/features/reports-plan/rebuild-plan-data", () => ({
  buildRebuildPlanData,
}))
vi.mock("next/headers", () => ({
  cookies: cookiesMock,
}))
vi.mock("@/lib/auth", () => ({
  SESSION_COOKIE: "pc_sid",
  getSessionUser,
}))

import ReportsPlanPage from "./page"

beforeEach(() => {
  buildRebuildPlanData.mockReset()
  cookiesMock.mockReset().mockResolvedValue({ get: () => undefined })
  getSessionUser.mockReset().mockResolvedValue(null)
})

describe("ReportsPlanPage 空库断桥降级", () => {
  it("空库且 NC 桥不可用时降级为空态，不抛未捕获异常", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    buildRebuildPlanData.mockRejectedValue(new TypeError("fetch failed"))

    try {
      const element = await ReportsPlanPage()
      render(element)

      expect(screen.getByText("2027 年采购计划")).toBeInTheDocument()
      expect(screen.getByText("暂无 2027 年计划数据")).toBeInTheDocument()
      expect(screen.getByText(/NC 桥暂未连通/)).toBeInTheDocument()
      expect(screen.getByRole("button", { name: "刷新重试" })).toBeInTheDocument()
      expect(warnSpy).toHaveBeenCalled()
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("数据库查询会话异常时同样降级不报错", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    buildRebuildPlanData.mockRejectedValue(new Error("no such table: purchase_invoice"))
    getSessionUser.mockRejectedValue(new Error("database unavailable"))

    try {
      const element = await ReportsPlanPage()
      render(element)
      expect(screen.getByText("暂无 2027 年计划数据")).toBeInTheDocument()
    } finally {
      warnSpy.mockRestore()
    }
  })
})
