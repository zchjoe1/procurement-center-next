import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * 价格趋势视图交互测试：夹具用真实 buildPriceTrend 算出的数据（mock 掉 db，
 * 不碰库），验证渲染、点行下钻、筛选改 URL、管理员添加/移出盯盘。
 */
const push = vi.fn()
const refresh = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}))
vi.mock("@/lib/db", () => ({ prisma: {} }))

import { buildPriceTrend, type PriceRawRow } from "@/lib/price-trend"

import {
  fmtPp,
  fmtSignedPct,
  niceScale,
  polarityVariant,
  PriceTrendView,
  sparkOf,
} from "./price-trend-view"

const mk = (
  ym: string,
  mat: string,
  p2: string,
  qty: number,
  price: number
): PriceRawRow => ({
  ym,
  mat,
  p2,
  qty,
  total: Math.round(qty * price * 100),
  net: Math.round(qty * price * 90),
})

function fixtureRows(): PriceRawRow[] {
  const rows: PriceRawRow[] = []
  for (let m = 1; m <= 12; m++) {
    const ym = `2025-${String(m).padStart(2, "0")}`
    rows.push(mk(ym, "盘条H08A", "12", 10, 100))
    rows.push(mk(ym, "金属铬", "13", 10, 200))
  }
  for (let m = 1; m <= 8; m++) {
    const ym = `2026-${String(m).padStart(2, "0")}`
    rows.push(mk(ym, "盘条H08A", "12", 10, 110))
    rows.push(mk(ym, "金属铬", "13", 10, 180))
  }
  return rows
}

function buildData() {
  const data = buildPriceTrend(fixtureRows(), { anchorYm: "2026-08" })
  if (!data) throw new Error("fixture 应产出数据")
  return data
}

let fetchMock: ReturnType<typeof vi.fn>

function stubFetch(role: "admin" | "viewer" = "admin") {
  fetchMock = vi.fn(async (url: unknown) => ({
    ok: true,
    status: 200,
    json: async () =>
      String(url).includes("/api/auth/me")
        ? { ok: true, role }
        : { ok: true, names: [] },
  }))
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

beforeEach(() => {
  push.mockReset()
  refresh.mockReset()
  stubFetch("admin")
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("价格趋势视图", () => {
  it("渲染四卡、指数块、品类块、盯盘表与默认下钻（近期采购额首位）", () => {
    render(<PriceTrendView data={buildData()} />)

    expect(screen.getByText("同比涨幅")).toBeInTheDocument()
    expect(screen.getAllByText("综合价格指数").length).toBeGreaterThan(0)
    expect(screen.getByText("品类价格指数")).toBeInTheDocument()
    expect(screen.getByText("重点材料盯盘")).toBeInTheDocument()
    // 默认下钻 = 近期采购额第一（金属铬 180 元 > 盘条 110 元，等量下）
    expect(screen.getByText("金属铬 · 价格走势与采购成本")).toBeInTheDocument()
    // 盯盘表两行都在
    expect(screen.getByText("盘条H08A")).toBeInTheDocument()
    expect(screen.getAllByText("金属铬").length).toBeGreaterThan(0)
    // 只有当前下钻行带「下钻中」
    expect(screen.getAllByText("下钻中")).toHaveLength(1)
  })

  it("点盯盘行切换到该材料下钻（URL 带 mat）", async () => {
    const user = userEvent.setup()
    render(<PriceTrendView data={buildData()} />)

    await user.click(screen.getByText("盘条H08A"))
    expect(push).toHaveBeenCalledTimes(1)
    const url = new URL(push.mock.calls[0][0] as string, "http://localhost")
    expect(url.pathname).toBe("/analysis/procurement")
    expect(url.searchParams.get("view")).toBe("price")
    expect(url.searchParams.get("gran")).toBe("month")
    expect(url.searchParams.get("basis")).toBe("tax")
    expect(url.searchParams.get("mat")).toBe("盘条H08A")
  })

  it("切粒度 / 税口径改 URL 参数", async () => {
    const user = userEvent.setup()
    render(<PriceTrendView data={buildData()} />)

    await user.click(screen.getByText("季度"))
    let url = new URL(push.mock.calls[0][0] as string, "http://localhost")
    expect(url.searchParams.get("gran")).toBe("quarter")
    expect(url.searchParams.get("basis")).toBe("tax")

    await user.click(screen.getByText("不含税"))
    url = new URL(push.mock.calls[1][0] as string, "http://localhost")
    expect(url.searchParams.get("gran")).toBe("month")
    expect(url.searchParams.get("basis")).toBe("net")
  })

  it("管理员：移出盯盘发 DELETE 并刷新；添加弹窗可搜索并 POST", async () => {
    const user = userEvent.setup()
    const base = buildData()
    const data = {
      ...base,
      watch: {
        ...base.watch,
        candidates: [
          ...base.watch.candidates,
          { name: "候选料", category: "钢材", amount12Wan: 3 },
        ],
      },
    }
    render(<PriceTrendView data={data} />)

    const removeBtn = await screen.findByRole("button", { name: /移出盯盘/ })
    await user.click(removeBtn)
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    const del = fetchMock.mock.calls.find(
      (c) => (c[1] as { method?: string } | undefined)?.method === "DELETE"
    )
    expect(del).toBeDefined()
    expect(String(del?.[0])).toBe("/api/price-trend/watchlist")
    expect(JSON.parse(String((del?.[1] as { body?: string }).body))).toEqual({
      name: "金属铬",
    })

    await user.click(screen.getByRole("button", { name: /添加盯盘材料/ }))
    const input = await screen.findByPlaceholderText("搜索材料名或品类")
    await user.type(input, "候选")
    await user.click(screen.getByRole("button", { name: /候选料/ }))
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(
        (c) => (c[1] as { method?: string } | undefined)?.method === "POST"
      )
      expect(post).toBeDefined()
      expect(JSON.parse(String((post?.[1] as { body?: string }).body))).toEqual({
        name: "候选料",
      })
    })
  })

  it("非管理员不渲染添加 / 移出按钮", async () => {
    stubFetch("viewer")
    render(<PriceTrendView data={buildData()} />)

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/auth/me", {
        cache: "no-store",
      })
    })
    expect(
      screen.queryByRole("button", { name: /添加盯盘材料/ })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: /移出盯盘/ })
    ).not.toBeInTheDocument()
  })
})

describe("格式化小工具", () => {
  it("涨跌方向与徽章变体", () => {
    expect(fmtSignedPct(null)).toBe("—")
    expect(fmtSignedPct(2.34)).toBe("+2.3%")
    expect(fmtSignedPct(-1.25)).toBe("-1.3%")
    expect(fmtSignedPct(-0.04)).toBe("0.0%")
    expect(fmtPp(0.74)).toBe("+0.7pp")
    expect(fmtPp(null)).toBe("—")

    // 价格：涨 = 成本压力（warning），跌 = 成本缓和（success）
    expect(polarityVariant(1.2, "price")).toBe("warning-light")
    expect(polarityVariant(-1.2, "price")).toBe("success-light")
    // 采购量/额：按站内惯例涨 = success
    expect(polarityVariant(3.5, "flow")).toBe("success-light")
    expect(polarityVariant(-3.5, "flow")).toBe("warning-light")
    expect(polarityVariant(null)).toBe("secondary")
    expect(polarityVariant(0)).toBe("secondary")
  })

  it("纵轴刻度按整步长给，不出现 3375 / 97.5 怪刻度", () => {
    expect(niceScale([3334, 3550])).toEqual({
      domain: [3300, 3600],
      ticks: [3300, 3400, 3500, 3600],
    })
    expect(niceScale([100.6, 106.3])).toEqual({
      domain: [100, 108],
      ticks: [100, 102, 104, 106, 108],
    })
  })

  it("sparkline 不足两点时补齐，避免除零", () => {
    expect(sparkOf([1, 2, 3])).toEqual([1, 2, 3])
    expect(sparkOf([5])).toEqual([5, 5])
    expect(sparkOf([])).toEqual([0, 0])
  })
})
