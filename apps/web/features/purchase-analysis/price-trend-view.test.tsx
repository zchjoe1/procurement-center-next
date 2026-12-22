import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { toast } from "sonner"

/**
 * 价格趋势视图交互测试：夹具用真实 buildPriceTrend 算出的数据（mock 掉 db，
 * 不碰库），验证渲染、点行滑出下钻抽屉、筛选改 URL、管理员添加/移出盯盘。
 */
const push = vi.fn()
const refresh = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}))
vi.mock("@/lib/db", () => ({ prisma: {} }))

import { buildPriceTrend, type PriceRawRow } from "@/lib/price-trend"

import {
  axisWidthFor,
  cutoffLabelOf,
  fmtPp,
  fmtSignedPct,
  fmtYmCn,
  niceScale,
  polarityVariant,
  pctBand,
  PriceTrendView,
  priceDotIndexes,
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

/** /api/price-trend/material 的假响应：给被查材料一份可展示的 PriceDrill */
function drillPayload(name: string) {
  return {
    name,
    category: "钢材",
    pct: 50,
    currentPrice: 100,
    mom: 1,
    yoy: 2,
    qty12: 100,
    qtyYoy: 5,
    amount12Wan: 3,
    amountYoy: 6,
    range: [90, 110],
    points: Array.from({ length: 12 }, (_, i) => ({
      label: `${i + 1}月`,
      price: 90 + i,
      qty: 10,
    })),
  }
}

function stubFetch(role: "admin" | "viewer" = "admin") {
  fetchMock = vi.fn(async (url: unknown) => {
    const u = String(url)
    if (u.includes("/api/auth/me")) {
      return { ok: true, status: 200, json: async () => ({ ok: true, role }) }
    }
    if (u.includes("/api/price-trend/material")) {
      const name =
        new URL(u, "http://localhost").searchParams.get("name") ?? ""
      return { ok: true, status: 200, json: async () => drillPayload(name) }
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, names: [] }) }
  })
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

/** 候选表里加一条不在盯盘清单里的材料「候选料」（用于查询/加入测试） */
function withCandidate() {
  const base = buildData()
  return {
    ...base,
    watch: {
      ...base.watch,
      candidates: [
        ...base.watch.candidates,
        { name: "候选料", category: "钢材", amount12Wan: 3 },
      ],
    },
  }
}

beforeEach(() => {
  push.mockReset()
  refresh.mockReset()
  stubFetch("admin")
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("价格趋势视图", () => {
  it("渲染四卡、指数块、品类块与盯盘表，默认不打开抽屉", () => {
    render(<PriceTrendView data={buildData()} />)

    expect(screen.getByText("同比涨幅")).toBeInTheDocument()
    expect(screen.getAllByText("综合价格指数").length).toBeGreaterThan(0)
    expect(screen.getByText("品类价格指数")).toBeInTheDocument()
    expect(screen.getByText("重点材料盯盘")).toBeInTheDocument()
    // 手机端 7 列撑开后外层容器才能横滑；只 w-full 会把右 4 列裁掉。
    const watchTable = screen.getByText("最新价 元/吨").closest("table")
    expect(watchTable?.className).toContain("min-w-[640px]")
    expect(screen.getByText("左右滑动查看全部列")).toBeInTheDocument()
    // 盯盘表两行都在；没有「下钻中」这类常驻选中态
    expect(screen.getByText("盘条H08A")).toBeInTheDocument()
    expect(screen.getByText("金属铬")).toBeInTheDocument()
    expect(screen.queryByText("下钻中")).not.toBeInTheDocument()
    // 默认不弹抽屉
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    // 卡头搜索框对所有登录用户可见
    expect(screen.getByLabelText("查询材料")).toBeInTheDocument()
    // 数据截至月露出 + 「当前价」改「最新价」
    expect(screen.getByText("最新价 元/吨")).toBeInTheDocument()
    expect(screen.getAllByText(/数据截至 2026 年 8 月/).length).toBeGreaterThan(0)
    // 品类指数条带基期 100 刻度 + 口径说明（避免 100.0 被画成垫底）
    expect(
      screen.getByText("竖线 = 基期 100（上年加权均价）· 高于 100 为价格高于上年")
    ).toBeInTheDocument()
    expect(
      document.querySelectorAll('[data-slot="category-base-tick"]').length
    ).toBe(2)
  })

  it("点盯盘行右侧滑出抽屉：显示材料走势与成本，可上下切换材料", async () => {
    const user = userEvent.setup()
    render(<PriceTrendView data={buildData()} />)

    // 默认清单按近期采购额：金属铬（180 元）在第一位
    await user.click(screen.getByText("盘条H08A"))
    const sheet = await screen.findByRole("dialog")
    // 头部 meta 行：模式 · 品类 · 截至月；正文两块用 Frame 分块
    expect(within(sheet).getByText("重点材料盯盘")).toBeInTheDocument()
    expect(within(sheet).getByText("数据截至 2026 年 8 月")).toBeInTheDocument()
    expect(within(sheet).getAllByText("近 12 月走势").length).toBeGreaterThan(0)
    expect(within(sheet).getAllByText("采购成本").length).toBeGreaterThan(0)
    // 涨跌徽章带标签，不再是两个裸百分比
    expect(within(sheet).getByText("环比")).toBeInTheDocument()
    expect(within(sheet).getByText("同比")).toBeInTheDocument()
    expect(within(sheet).getByText("最新均价")).toBeInTheDocument()
    expect(within(sheet).getByText("月均价区间")).toBeInTheDocument()
    // 第三块：近 5 年价格水位刻度（pct=50 → 中位）
    expect(within(sheet).getByText("近 5 年价格水位")).toBeInTheDocument()
    expect(within(sheet).getByText("≤20% 低位")).toBeInTheDocument()
    expect(within(sheet).getByText("≥80% 高位")).toBeInTheDocument()
    expect(within(sheet).getByText("盘条H08A")).toBeInTheDocument()
    expect(within(sheet).getByText("2 / 2")).toBeInTheDocument()
    // 下钻不再改 URL
    expect(push).not.toHaveBeenCalled()

    // 下一种禁用（已在末位），上一种切到金属铬
    expect(within(sheet).getByRole("button", { name: "下一种材料" })).toBeDisabled()
    await user.click(within(sheet).getByRole("button", { name: "上一种材料" }))
    expect(within(sheet).getByText("金属铬")).toBeInTheDocument()
    expect(within(sheet).getByText("1 / 2")).toBeInTheDocument()
    expect(within(sheet).getByRole("button", { name: "上一种材料" })).toBeDisabled()

    // 关闭抽屉
    await user.click(within(sheet).getByRole("button", { name: "关闭材料详情" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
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

  it("管理员：抽屉内移出盯盘发 DELETE 并刷新；搜索结果可一键加入", async () => {
    const user = userEvent.setup()
    render(<PriceTrendView data={withCandidate()} />)

    await user.click(screen.getByText("金属铬"))
    const sheet = await screen.findByRole("dialog")
    await user.click(within(sheet).getByRole("button", { name: /移出盯盘/ }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    const del = fetchMock.mock.calls.find(
      (c) => (c[1] as { method?: string } | undefined)?.method === "DELETE"
    )
    expect(del).toBeDefined()
    expect(String(del?.[0])).toBe("/api/price-trend/watchlist")
    expect(JSON.parse(String((del?.[1] as { body?: string }).body))).toEqual({
      name: "金属铬",
    })
    // 移出后抽屉自动关闭
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )

    // 搜索候选料 → 点结果行的「加入盯盘」发 POST，不打开抽屉
    await user.click(screen.getByLabelText("查询材料"))
    await user.type(screen.getByLabelText("查询材料"), "候选")
    expect(screen.getByText(/指数样本 · 1 种匹配/)).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /把 候选料 加入盯盘/ }))
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(
        (c) => (c[1] as { method?: string } | undefined)?.method === "POST"
      )
      expect(post).toBeDefined()
      expect(JSON.parse(String((post?.[1] as { body?: string }).body))).toEqual({
        name: "候选料",
      })
    })
    expect(refresh).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("搜索任意样本材料：点结果按需取数并在抽屉展示，不写盯盘清单", async () => {
    const user = userEvent.setup()
    render(<PriceTrendView data={withCandidate()} />)

    await user.click(screen.getByLabelText("查询材料"))
    await user.type(screen.getByLabelText("查询材料"), "候选")
    expect(screen.getByText(/指数样本 · 1 种匹配/)).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /把 候选料 加入盯盘/ })
    ).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /^候选料/ }))
    const sheet = await screen.findByRole("dialog")
    expect(within(sheet).getByText("材料查询")).toBeInTheDocument()
    const matCall = fetchMock.mock.calls.find((c) =>
      String(c[0]).includes("/api/price-trend/material")
    )
    expect(String(matCall?.[0])).toBe(
      `/api/price-trend/material?name=${encodeURIComponent("候选料")}&basis=tax`
    )
    await waitFor(() =>
      expect(
        within(sheet).getByText("未加入盯盘清单 · 仅查询查看")
      ).toBeInTheDocument()
    )
    expect(within(sheet).getByText("候选料")).toBeInTheDocument()
    expect(within(sheet).getByText("历史分位 50%")).toBeInTheDocument()
    // 中位（20–80%）用中性灰，不再一律警告色
    expect(within(sheet).getByText("历史分位 50%").className).toContain(
      "bg-secondary"
    )
    // 非盯盘材料没有上下切换
    expect(
      within(sheet).queryByRole("button", { name: "上一种材料" })
    ).not.toBeInTheDocument()
    expect(
      within(sheet).queryByRole("button", { name: /移出盯盘/ })
    ).not.toBeInTheDocument()

    // 抽屉页脚：管理员可把查询到的材料加入盯盘
    await user.click(within(sheet).getByRole("button", { name: /加入盯盘/ }))
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(
        (c) => (c[1] as { method?: string } | undefined)?.method === "POST"
      )
      expect(post).toBeDefined()
      expect(JSON.parse(String((post?.[1] as { body?: string }).body))).toEqual({
        name: "候选料",
      })
    })
    // 查询本身不写清单：POST 只有点「加入盯盘」这一次
    const posts = fetchMock.mock.calls.filter(
      (c) => (c[1] as { method?: string } | undefined)?.method === "POST"
    )
    expect(posts).toHaveLength(1)
  })

  it("非管理员：可搜索查看任意材料，但没有加入 / 移出按钮", async () => {
    const user = userEvent.setup()
    stubFetch("viewer")
    render(<PriceTrendView data={withCandidate()} />)

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/auth/me", {
        cache: "no-store",
      })
    })
    // 搜索框仍在，但结果行没有「加入盯盘」
    await user.click(screen.getByLabelText("查询材料"))
    await user.type(screen.getByLabelText("查询材料"), "候选")
    expect(screen.getByText(/指数样本 · 1 种匹配/)).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: /加入盯盘/ })
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /^候选料/ }))
    const sheet = await screen.findByRole("dialog")
    await waitFor(() =>
      expect(
        within(sheet).getByText("未加入盯盘清单 · 仅查询查看")
      ).toBeInTheDocument()
    )
    expect(
      within(sheet).queryByRole("button", { name: /加入盯盘/ })
    ).not.toBeInTheDocument()
    await user.click(within(sheet).getByRole("button", { name: "关闭材料详情" }))
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )

    // 盯盘材料抽屉可以看数据，但没有「移出盯盘」
    await user.click(screen.getByText("盘条H08A"))
    const sheet2 = await screen.findByRole("dialog")
    expect(
      within(sheet2).queryByRole("button", { name: /移出盯盘/ })
    ).not.toBeInTheDocument()
  })

  it("搜索匹配数按真实总数显示，不把截断后的 8 条当总数", async () => {
    const user = userEvent.setup()
    const base = buildData()
    const many = Array.from({ length: 10 }, (_, i) => ({
      name: `候选${i + 1}`,
      category: "钢材",
      amount12Wan: i,
    }))
    render(
      <PriceTrendView
        data={{
          ...base,
          watch: {
            ...base.watch,
            candidates: [...base.watch.candidates, ...many],
          },
        }}
      />
    )

    const box = screen.getByLabelText("查询材料")
    await user.click(box)
    // 空关键词：说明排序规则，不再写「8 种匹配」
    expect(screen.getByText("指数样本 · 按近期采购额排序")).toBeInTheDocument()
    // 金额列有列名，不再是无表头的「668 万」（同名 KPI 卡 + 列头共两处）
    expect(screen.getAllByText("近 12 月采购额").length).toBe(2)
    await user.type(box, "候选")
    expect(screen.getByText("指数样本 · 10 种匹配 · 显示前 8")).toBeInTheDocument()
    expect(screen.getAllByRole("option")).toHaveLength(8)
  })

  it("搜索结果支持 ↑↓ 选择后回车打开抽屉", async () => {
    const user = userEvent.setup()
    render(<PriceTrendView data={withCandidate()} />)

    const box = screen.getByLabelText("查询材料")
    await user.click(box)
    await user.type(box, "候选")
    await user.keyboard("{ArrowDown}{Enter}")
    const sheet = await screen.findByRole("dialog")
    expect(within(sheet).getByText("材料查询")).toBeInTheDocument()
    await waitFor(() =>
      expect(within(sheet).getByText("候选料")).toBeInTheDocument()
    )
  })

  it("品类筛选下：空态说明是当前品类没有，搜索也标明品类范围", async () => {
    const user = userEvent.setup()
    const base = buildData()
    render(
      <PriceTrendView
        data={{
          ...base,
          cat: "化工原料",
          drills: [],
          watch: {
            ...base.watch,
            rows: [],
            candidates: [
              { name: "候选料", category: "化工原料", amount12Wan: 3 },
            ],
          },
        }}
      />
    )

    expect(
      screen.getByText(/当前品类（化工原料）下暂无盯盘材料/)
    ).toBeInTheDocument()
    // 不误报「清单为空」
    expect(screen.queryByText(/盯盘清单为空/)).not.toBeInTheDocument()

    const box = screen.getByLabelText("查询材料")
    await user.click(box)
    await user.type(box, "候选")
    expect(screen.getByText("化工原料样本 · 1 种匹配")).toBeInTheDocument()
    await user.clear(box)
    await user.type(box, "不存在")
    expect(
      screen.getByText("当前品类（化工原料）内没有匹配材料")
    ).toBeInTheDocument()
  })

  it("移出盯盘后 toast 带「撤销」，点撤销重新 POST 加回", async () => {
    const user = userEvent.setup()
    const spy = vi.spyOn(toast, "success")
    render(<PriceTrendView data={buildData()} />)

    await user.click(screen.getByText("盘条H08A"))
    const sheet = await screen.findByRole("dialog")
    await user.click(within(sheet).getByRole("button", { name: /移出盯盘/ }))
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith(
        "已移除「盘条H08A」",
        expect.objectContaining({
          action: expect.objectContaining({ label: "撤销" }),
        })
      )
    )
    const opts = spy.mock.calls.find((c) => c[0] === "已移除「盘条H08A」")?.[1] as
      | { action?: { onClick?: () => void } }
      | undefined
    opts?.action?.onClick?.()
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(
        (c) => (c[1] as { method?: string } | undefined)?.method === "POST"
      )
      expect(post).toBeDefined()
      expect(JSON.parse(String((post?.[1] as { body?: string }).body))).toEqual({
        name: "盘条H08A",
      })
    })
  })

  it("综合指数头部同比按涨跌着色，与环比同口径", () => {
    const base = buildData()
    const { unmount } = render(
      <PriceTrendView
        data={{ ...base, composite: { ...base.composite, yoy: 3.2 } }}
      />
    )
    expect(screen.getByText("同比 +3.2%").className).toContain(
      "text-warning-foreground"
    )
    unmount()
    render(
      <PriceTrendView
        data={{ ...base, composite: { ...base.composite, yoy: -3.2 } }}
      />
    )
    expect(screen.getByText("同比 -3.2%").className).toContain(
      "text-success-foreground"
    )
  })

  it("自选清单管理员可「恢复默认」，访客看不到", async () => {
    const user = userEvent.setup()
    const base = buildData()
    const custom = {
      ...base,
      watch: { ...base.watch, custom: true },
    }
    const { unmount } = render(<PriceTrendView data={custom} />)
    const btn = await screen.findByRole("button", { name: "恢复默认清单" })
    await user.click(btn)
    await waitFor(() => {
      const call = fetchMock.mock.calls.find((c) =>
        String(c[0]).includes("/api/price-trend/watchlist/reset")
      )
      expect(call).toBeDefined()
      expect((call?.[1] as { method?: string } | undefined)?.method).toBe("POST")
    })
    expect(refresh).toHaveBeenCalled()
    unmount()

    stubFetch("viewer")
    render(<PriceTrendView data={custom} />)
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/auth/me", {
        cache: "no-store",
      })
    )
    expect(
      screen.queryByRole("button", { name: "恢复默认清单" })
    ).not.toBeInTheDocument()
  })

  it("历史分位分档着色：表格进度条高位琥珀、中位靛蓝、低位绿、无值不画", () => {
    const base = buildData()
    const mkRow = (name: string, pct: number | null) => ({
      ...base.watch.rows[0],
      name,
      pct,
    })
    const rows = [
      mkRow("高位料", 92),
      mkRow("中位料", 50),
      mkRow("低位料", 5),
      mkRow("无值料", null),
    ]
    const drills = rows.map((r) => ({ ...base.drills[0], name: r.name, pct: r.pct }))
    render(
      <PriceTrendView
        data={{ ...base, watch: { ...base.watch, rows }, drills }}
      />
    )

    const high = screen.getByLabelText("高位料 历史分位")
    expect(high.className).toContain("bg-warning")
    const mid = screen.getByLabelText("中位料 历史分位")
    expect(mid.className).toContain("bg-(--color-indigo-500)")
    const low = screen.getByLabelText("低位料 历史分位")
    expect(low.className).toContain("bg-success")
    // 样本不足：不画进度条，只显示「—」
    expect(screen.queryByLabelText("无值料 历史分位")).not.toBeInTheDocument()
    expect(screen.getByText(/≥80% 高位 · ≤20% 低位/)).toBeInTheDocument()
  })

  it("抽屉历史分位徽章随分档换色：高位警告、低位绿", async () => {
    const user = userEvent.setup()
    const base = buildData()
    const rows = base.watch.rows.map((r, i) => ({
      ...r,
      pct: i === 0 ? 92 : 5,
    }))
    const drills = base.drills.map((d, i) => ({
      ...d,
      pct: i === 0 ? 92 : 5,
    }))
    render(
      <PriceTrendView
        data={{ ...base, watch: { ...base.watch, rows }, drills }}
      />
    )

    await user.click(screen.getByText(rows[0].name))
    const sheet = await screen.findByRole("dialog")
    const high = within(sheet).getByText("历史分位 92%")
    expect(high.className).toContain("text-warning-foreground")

    // 切到下一种（低位料）
    await user.click(within(sheet).getByRole("button", { name: "下一种材料" }))
    const low = await within(sheet).findByText("历史分位 5%")
    expect(low.className).toContain("text-success-foreground")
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

  it("历史分位分档边界：≥80 高、≤20 低、其余中位，缺值 null", () => {
    expect(pctBand(100)).toBe("high")
    expect(pctBand(80)).toBe("high")
    expect(pctBand(79)).toBe("mid")
    expect(pctBand(21)).toBe("mid")
    expect(pctBand(20)).toBe("low")
    expect(pctBand(0)).toBe("low")
    expect(pctBand(null)).toBeNull()
    expect(pctBand(undefined)).toBeNull()
    expect(pctBand(NaN)).toBeNull()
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

  it("折线孤立点：缺月两端与末点单独画点", () => {
    expect(
      [...priceDotIndexes([
        { price: null },
        { price: 1 },
        { price: 2 },
        { price: null },
        { price: 4 },
        { price: 5 },
      ])]
    ).toEqual([1, 2, 4, 5])
    // 连续无缺口时只画首尾两点
    expect([...priceDotIndexes([{ price: 1 }, { price: 2 }])]).toEqual([0, 1])
    expect([...priceDotIndexes([])]).toEqual([])
  })

  it("锚定月格式化", () => {
    expect(fmtYmCn("2026-08")).toBe("2026 年 8 月")
    expect(fmtYmCn("2025-12")).toBe("2025 年 12 月")
    expect(fmtYmCn("")).toBe("")
  })

  it("抽屉价格纵轴宽度随刻度位数增加，6 位价格不再被裁", () => {
    expect(axisWidthFor([3300, 3400, 3500])).toBe(44)
    expect(axisWidthFor([300000, 320000, 350000])).toBe(56)
    expect(axisWidthFor([])).toBe(44)
  })

  it("图末截止标记文字", () => {
    expect(cutoffLabelOf("2026-08")).toBe("截至 8 月")
    expect(cutoffLabelOf("2025-12")).toBe("截至 12 月")
    expect(cutoffLabelOf("")).toBe("最新")
    expect(cutoffLabelOf("bad")).toBe("最新")
  })
})
