import { readdirSync, readFileSync } from "node:fs"

import { act, render, screen, within, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToString } from "react-dom/server"
import { Toaster } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const refresh = vi.hoisted(() => vi.fn())
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}))

import { MONTHS as KPI_MONTHS } from "@/features/dashboard/components/kpi/data"
import {
  EMPTY_QUALITY_PAYLOAD,
  type QualityPayload,
} from "@/lib/quality-contract"

import { periodsOf } from "../cashflow"
import { createTreasuryColumns } from "./columns"
import { TreasuryGridView } from "./data-grid-view"
import { DEFAULT_RANGE_START, FINANCE_MONTHS, TREASURY_LINES } from "./data"

const line = (id: string) => TREASURY_LINES.find((item) => item.id === id)!

describe("检测数据的数据一致性", () => {
  it("十二个月沿用图表月份，中文月份标签", () => {
    expect(FINANCE_MONTHS.map((month) => month.key)).toEqual(
      periodsOf("12m", "month").map((period) => period.key)
    )
    expect(FINANCE_MONTHS[0].label).toBe("2025年11月")
    expect(FINANCE_MONTHS[DEFAULT_RANGE_START].label).toBe("2026年6月")
    expect(FINANCE_MONTHS[FINANCE_MONTHS.length - 1].label).toBe("2026年10月")
  })

  it("每月结存与图表逐月一致", () => {
    for (const period of periodsOf("12m", "month")) {
      const cash = line("cash").values[period.key]
      const interest = line("funding").values[period.key].actual

      expect(cash.actual).toBe(period.balance)
      expect(line("income").values[period.key].actual + interest).toBe(
        period.inflow
      )
      expect(line("expenses").values[period.key].actual).toBe(period.outflow)
      expect(line("burn").values[period.key].actual).toBe(period.net - interest)
    }
  })

  it("父行的正在检测与已判定都等于子行之和", () => {
    for (const parent of TREASURY_LINES) {
      for (const month of FINANCE_MONTHS) {
        const children = parent.children ?? []
        const total = (key: "actual" | "plan") =>
          children.reduce((sum, item) => sum + item.values[month.key][key], 0)

        expect(parent.values[month.key].actual).toBe(total("actual"))
        expect(parent.values[month.key].plan).toBe(total("plan"))
      }
    }
  })

  it("合格批次的目标与 KPI 行的营收目标相同", () => {
    for (const month of FINANCE_MONTHS) {
      const kpi = KPI_MONTHS.find(
        (item) =>
          `${item.month.getFullYear()}-${String(item.month.getMonth() + 1).padStart(2, "0")}` ===
          month.key
      )

      expect(line("income").values[month.key].plan).toBe(kpi?.plan)
      expect(line("income").values[month.key].actual).toBe(kpi?.netRevenue)
    }
  })

  it("期初批次在正在检测与已判定中读数相同", () => {
    const opening = line("cash").children!.find(
      (item) => item.id === "opening-cash-balance"
    )!

    for (const month of FINANCE_MONTHS) {
      expect(opening.values[month.key].plan).toBe(
        opening.values[month.key].actual
      )
    }
  })
})

async function renderGrid() {
  const user = userEvent.setup()
  await act(async () => {
    render(<TreasuryGridView />)
  })
  return { user }
}

async function renderWithToasts() {
  const user = userEvent.setup()
  await act(async () => {
    render(
      <>
        <TreasuryGridView />
        <Toaster />
      </>
    )
  })
  return { user }
}

type User = ReturnType<typeof userEvent.setup>

/** 正式表容器：页面下方还有一张实验表，选择器要限定在正式表 frame 内。 */
function mainFrame(): HTMLElement {
  return document.querySelectorAll<HTMLElement>("[data-slot=frame]")[0]!
}
function mainTable(): HTMLElement {
  return mainFrame().querySelector<HTMLElement>("table")!
}

beforeEach(() => {
  refresh.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function undoToast(user: User, description: string) {
  const toast = (await screen.findByText(description)).closest<HTMLElement>(
    "[data-sonner-toast]"
  )!
  await user.click(within(toast).getByRole("button", { name: "撤销" }))
}

describe("检测数据表格", () => {
  it("平铺材料行，表头是委托/物料/产地/检验/状态五列", async () => {
    await renderGrid()

    expect(screen.getByText("检测数据")).toBeInTheDocument()
    expect(
      screen.getAllByText("2026年6月 - 2026年10月").length
    ).toBeGreaterThan(0)
    for (const header of [
      "委托编号",
      "物料名称",
      "产地",
      "检验日期",
      "状态",
    ]) {
      expect(
        within(mainTable()).getByRole("columnheader", { name: header })
      ).toBeInTheDocument()
    }
    for (const material of [
      "铝矾土",
      "金属铬",
      "中碳锰铁",
      "萤石",
      "盘条 H08A",
      "硅铁",
      "低合金锰铁",
      "焊材辅料",
    ]) {
      expect(screen.getByText(material)).toBeInTheDocument()
    }
    expect(
      within(mainFrame()).queryByRole("button", { name: /展开/ })
    ).not.toBeInTheDocument()
    expect(screen.queryByText("8 条批次线")).not.toBeInTheDocument()
    expect(screen.queryByText("检测汇总")).not.toBeInTheDocument()
    expect(screen.queryByText("检测净批次")).not.toBeInTheDocument()
  })

  it("分页与筛选按钮为中文", async () => {
    await renderGrid()
    const frame = mainFrame()

    expect(within(frame).getByText("每页行数")).toBeInTheDocument()
    expect(within(frame).getByText(/1 - 8 \/ 共 8/)).toBeInTheDocument()
    expect(within(frame).queryByText("Rows per page")).not.toBeInTheDocument()
    expect(within(frame).queryByText(/of 8/)).not.toBeInTheDocument()
  })

  it("五列合计 1140，判定列已删除，状态列在末位", () => {
    const columns = createTreasuryColumns({
      view: "plan",
      visibleMonthKeys: [],
      onViewLine: () => {},
      editLineOf: () => null,
    })
    expect(columns.map((column) => [column.id, column.size])).toEqual([
      ["entrust", 140],
      ["material", 309],
      ["origin", 309],
      ["date", 310],
      ["state", 72],
    ])
  })

  it("按物料名称搜索并清除", async () => {
    const { user } = await renderGrid()

    await user.type(screen.getByRole("textbox", { name: "搜索批次" }), "萤石")

    // 搜索有 250ms 防抖（性能审计 P1-2）：等过滤生效再断言。
    await waitFor(() => expect(screen.queryByText("铝矾土")).not.toBeInTheDocument())
    expect(screen.getByText("萤石")).toBeInTheDocument()
    expect(screen.queryByText("铝矾土")).not.toBeInTheDocument()
    expect(screen.queryByText("1 条批次线")).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "清除筛选" }))
    await waitFor(() => expect(screen.getByText("铝矾土")).toBeInTheDocument())
    expect(screen.queryByText("8 条批次线")).not.toBeInTheDocument()
  })

  it("切换视图时状态列标题固定，判定列表头已删除", async () => {
    const { user } = await renderGrid()

    await user.click(within(mainFrame()).getByRole("tab", { name: "已判定" }))
    expect(
      within(mainTable()).getByRole("columnheader", { name: "状态" })
    ).toBeInTheDocument()
    expect(
      within(mainTable()).queryByRole("columnheader", { name: "判定" })
    ).not.toBeInTheDocument()
    expect(screen.queryByText("月末累计")).not.toBeInTheDocument()

    await user.click(within(mainFrame()).getByRole("tab", { name: "不合格" }))
    expect(screen.queryByText("不合格 vs 已判定")).not.toBeInTheDocument()

    await user.click(within(mainFrame()).getByRole("tab", { name: "正在检测" }))
    expect(
      within(mainTable()).getByRole("columnheader", { name: "状态" })
    ).toBeInTheDocument()
    expect(
      within(mainTable()).queryByRole("columnheader", { name: "判定" })
    ).not.toBeInTheDocument()
  })

  it("分页器等整组控件再显示，避免慢设备跳动", async () => {
    await renderGrid()

    const pager = document.querySelector("[data-slot=data-grid-pagination]")
      ?.parentElement as HTMLElement
    expect(pager.className).toContain(
      "[&:not(:has(>[data-pager-end]))]:invisible"
    )
    expect(pager.lastElementChild).toHaveAttribute("data-pager-end")
    expect(pager.lastElementChild).toHaveAttribute("hidden")

    const range = screen
      .getByRole("button", { name: "下一段" })
      .closest("[data-slot=button-group]")?.parentElement as HTMLElement
    expect(range.className).toContain(
      "[&:not(:has(>[data-range-end]))]:invisible"
    )
    expect(range.lastElementChild).toHaveAttribute("data-range-end")
    expect(range.lastElementChild).toHaveAttribute("hidden")
  })

  it("服务端首帧与 hydrate 后列宽一致，不靠 prefill 撑宽", async () => {
    const html = renderToString(<TreasuryGridView />)

    // 页面下方挂了 ReUI 原版表基线，它自带 data-prefill；这里只约束正式表本身。
    const firstFramePanel = html.match(/<div[^>]*data-slot="frame-panel"[^>]*>/)?.[0] ?? ""
    expect(firstFramePanel).not.toContain("data-prefill")
    expect(html).toContain('data-col-id="entrust"')
    expect(html).toContain("1140px")

    await renderGrid()
    expect(mainFrame().querySelector("[data-prefill]")).toBeNull()
  })

  it("同步水位放在上传同步旁边，不再出现在图表标题栏", () => {
    const payload: QualityPayload = {
      ...EMPTY_QUALITY_PAYLOAD,
      available: true,
      year: "2026",
      lastImported: "2026-11-28T09:39:16.677Z",
    }
    const html = renderToString(<TreasuryGridView data={payload} />)

    // React SSR 在两个文本节点间插 <!-- -->，所以分两段断言。
    expect(html).toContain("同步于")
    expect(html).toContain("11-28 17:39")
    expect(html).not.toContain("更新于")
  })
})

describe("检测数据批次详情与表单", () => {
  it("从物料名称打开批次详情", async () => {
    const { user } = await renderWithToasts()
    await user.click(screen.getByRole("button", { name: "中碳锰铁" }))

    const sheet = await screen.findByRole("dialog")
    expect(
      within(sheet).getByRole("heading", { name: "中碳锰铁" })
    ).toBeInTheDocument()
    expect(within(sheet).getByText("不合格批次")).toBeInTheDocument()
    expect(
      within(sheet).getByText("2025年11月 至 2026年10月")
    ).toBeInTheDocument()
    expect(within(sheet).getAllByRole("rowheader")).toHaveLength(12)

    const october = within(sheet)
      .getByRole("rowheader", { name: "2026年10月" })
      .closest("tr")!
    expect(october).toHaveTextContent("(85,200 批)")
    expect(
      within(sheet).getByRole("button", { name: "编辑批次" })
    ).toBeInTheDocument()
  })

  it("编辑批次名称后可以撤销", async () => {
    const { user } = await renderWithToasts()
    await user.click(screen.getByRole("button", { name: "中碳锰铁" }))

    let sheet = await screen.findByRole("dialog")
    await user.click(within(sheet).getByRole("button", { name: "编辑批次" }))
    sheet = screen.getByRole("dialog")

    const name = within(sheet).getByLabelText("名称")
    await user.clear(name)
    await user.type(name, "中碳锰铁-复检")
    await user.click(within(sheet).getByRole("button", { name: "保存批次" }))

    sheet = screen.getByRole("dialog")
    expect(
      within(sheet).getByRole("heading", { name: "中碳锰铁-复检" })
    ).toBeInTheDocument()
    await undoToast(user, "中碳锰铁-复检：目标已计入所有合计。")
    expect(
      within(sheet).getByRole("heading", { name: "中碳锰铁" })
    ).toBeInTheDocument()
  })

  it("上传同步按钮触发手动入库并刷新快照", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, message: "已同步 12 条" }),
    }))
    vi.stubGlobal("fetch", fetchMock)
    const { user } = await renderWithToasts()

    expect(
      screen.getByRole("button", { name: "上传同步" })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "新增批次" })
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "上传同步" }))

    expect(fetchMock).toHaveBeenCalledWith("/api/quality-sync", {
      method: "POST",
    })
    expect(await screen.findByText("检测数据已同步")).toBeInTheDocument()
    expect(refresh).toHaveBeenCalled()
  })

  it("全站字号令牌不被局部覆盖", async () => {
    const { user } = await renderWithToasts()
    const grid = screen
      .getByText("检测数据")
      .closest<HTMLElement>("[data-slot=frame]")!
    expect(
      grid.querySelectorAll(
        '[class*="font-mono"], [class*="text-lg"], [class*="text-base"], [class*="text-[11px]"]'
      )
    ).toHaveLength(0)

    await user.click(screen.getByRole("button", { name: "中碳锰铁" }))
    const sheet = await screen.findByRole("dialog")
    const title = sheet.querySelector("[data-slot=sheet-title]") as HTMLElement
    expect(title.className).not.toMatch(/text-(lg|base)/)

    const dir = "features/cash-flow/components"
    for (const file of readdirSync(dir, {
      recursive: true,
      encoding: "utf8",
    }).filter((name) => name.endsWith(".tsx") && !name.endsWith(".test.tsx"))) {
      const source = readFileSync(`${dir}/${file}`, "utf8")
      expect(source, file).not.toMatch(
        /(?<!-)\bfont-mono\b|\btext-(lg|base|xl|3xl)\b|text-\[[\d.]+(px|rem)\]|<Badge[^>]*\bsize="(xs|sm)"/
      )
    }
  })
})
