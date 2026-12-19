import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { supplierToEvent } from "@/lib/supplier-events"
import type { SupplierRecord } from "@/lib/supplier-data"
import { AuditLog } from "./audit-log"
import { createSupplierColumns } from "./supplier-columns"

const CREATED = "2026-12-07T06:17:17.345Z"

const rows: SupplierRecord[] = [
  {
    id: "12",
    name: "成都长城钨钼新材料有限责任公司",
    grade: "A级",
    materials: "H08GX、H04GX",
    contact: "王建阳",
    phone: "—",
    address: "上海市宝山区漠河路",
    certCount: 4,
    visitCount: 1,
    designated: "已定点",
    expiringSoon: 0,
    version: 1,
    createdAt: CREATED,
  },
  {
    id: "13",
    name: "锦州国泰实业有限公司",
    grade: "C级",
    materials: "钛铁",
    contact: "薛涛",
    phone: "—",
    address: "辽宁省古塔区北一里445甲-46号",
    certCount: 3,
    visitCount: 0,
    designated: "已定点",
    expiringSoon: 0,
    version: 1,
    createdAt: CREATED,
  },
  {
    id: "14",
    name: "山西建元工贸有限公司",
    grade: "未分级",
    materials: "—",
    contact: "—",
    phone: "—",
    address: "",
    certCount: 3,
    visitCount: 0,
    designated: "非定点",
    expiringSoon: 0,
    version: 1,
    createdAt: CREATED,
  },
  {
    id: "15",
    name: "灵寿县旭阳矿业有限公司",
    grade: "B级",
    materials: "天然云母",
    contact: "白宏杰",
    phone: "—",
    address: "灵寿县东庄村",
    certCount: 0,
    visitCount: 0,
    designated: "非定点",
    expiringSoon: 0,
    version: 1,
    createdAt: CREATED,
  },
]

const events = rows.map((row) => supplierToEvent(row))
const longName = rows[0].name

afterEach(() => {
  vi.restoreAllMocks()
})

async function renderSupplier() {
  const user = userEvent.setup()
  await act(async () => {
    render(
      <AuditLog
        initialEvents={events}
        columnFactory={createSupplierColumns}
        supplierView
        showNewEntry={false}
        signalModules={{ left: <div />, right: <div /> }}
      />
    )
  })
  return { user }
}

describe("供应商列表：中文标签、列与数据", () => {
  it("区域/搜索/行复选框/列菜单/分页读屏标签为中文，列表显示完整", async () => {
    const { user } = await renderSupplier()
    const grid = screen.getByRole("region", { name: "供应商列表" })
    expect(screen.queryByRole("region", { name: "记录" })).not.toBeInTheDocument()
    expect(
      screen.getByRole("textbox", { name: "搜索供应商、联系人、地址" })
    ).toBeVisible()

    const rowChecks = within(grid).getAllByRole("checkbox", { name: "选择该行" })
    expect(rowChecks).toHaveLength(4)
    expect(
      within(grid).getByRole("checkbox", { name: "选择本页全部" })
    ).toBeInTheDocument()
    expect(
      within(grid).queryByRole("checkbox", { name: "Select row" })
    ).not.toBeInTheDocument()

    const longCell = within(grid).getByText(longName)
    expect(longCell).toHaveAttribute("title", longName)

    const emptyRow = within(grid).getByText("山西建元工贸有限公司").closest("tr")!
    const cells = emptyRow.querySelectorAll("td")
    const addressCell = cells[cells.length - 1]
    expect(addressCell).toHaveTextContent("—")
    expect(addressCell.querySelector("[title]")).toHaveAttribute("title", "—")

    const certHeader = within(grid)
      .getAllByRole("button")
      .find((button) => button.textContent?.trim() === "资质")!
    await user.click(certHeader)
    expect(await screen.findByRole("menuitem", { name: "升序" })).toBeVisible()
    expect(screen.getByRole("menuitem", { name: "降序" })).toBeVisible()
    expect(screen.getByRole("menuitem", { name: "列" })).toBeVisible()
    expect(screen.queryByRole("menuitem", { name: "Asc" })).not.toBeInTheDocument()
    await user.keyboard("{Escape}")

  })

  it("多页时分页读屏标签为中文：第 1 页 / 第 2 页 / 上一页 / 下一页", async () => {
    const twelve = Array.from({ length: 12 }, (_, index) => {
      const source = rows[index % rows.length]
      return supplierToEvent({
        ...source,
        id: String(100 + index),
        name: `分页供应商${index + 1}`,
      })
    })
    const user = userEvent.setup()
    await act(async () => {
      render(
        <AuditLog
          initialEvents={twelve}
          columnFactory={createSupplierColumns}
          supplierView
          showNewEntry={false}
          signalModules={{ left: <div />, right: <div /> }}
        />
      )
    })
    const grid = screen.getByRole("region", { name: "供应商列表" })
    expect(within(grid).getByRole("button", { name: "第 1 页" })).toBeVisible()
    expect(within(grid).getByRole("button", { name: "第 2 页" })).toBeVisible()
    expect(within(grid).getByRole("button", { name: "上一页" })).toBeVisible()
    await user.click(within(grid).getByRole("button", { name: "下一页" }))
    expect(await within(grid).findByRole("button", { name: "上一页" })).toBeEnabled()
    expect(within(grid).getByText("11 - 12 / 共 12 条")).toBeVisible()
  })

  it("全部视图菜单为中文 4 项，切换已定点生效", async () => {
    const { user } = await renderSupplier()
    await user.click(screen.getByRole("button", { name: /^视图，全部/ }))
    const radios = await screen.findAllByRole("menuitemradio")
    expect(radios.map((item) => item.textContent?.trim())).toEqual([
      "全部4",
      "已定点2",
      "非定点2",
      "资料待完善1",
    ])
    expect(screen.getByText("保存的视图")).toBeVisible()
    expect(screen.queryByText(/US payments|Saved views/)).not.toBeInTheDocument()

    await user.click(screen.getByRole("menuitemradio", { name: /^已定点/ }))
    await waitFor(() => {
      expect(
        screen.getAllByRole("checkbox", { name: "选择该行" })
      ).toHaveLength(2)
    })
    expect(screen.getByText("锦州国泰实业有限公司")).toBeVisible()
    expect(screen.queryByText("山西建元工贸有限公司")).not.toBeInTheDocument()
  })
})

describe("供应商列表：卡片、选中态与空态", () => {
  it("供应商卡片无复选框、徽章与物资同行、长名称有 title", async () => {
    const { user } = await renderSupplier()
    await user.click(screen.getByRole("button", { name: "卡片视图" }))
    const cards = await screen.findAllByRole("button", { name: /，查看详情$/ })
    expect(cards).toHaveLength(4)
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0)

    const card = screen.getByRole("button", { name: `${longName}，查看详情` })
    expect(within(card).queryByRole("checkbox")).not.toBeInTheDocument()
    const heading = within(card).getByRole("heading", { level: 3 })
    expect(heading).toHaveAttribute("title", longName)

    const material = within(card).getByText("供货物资：H08GX、H04GX")
    const materialRow = material.parentElement!
    expect(materialRow.className).toContain("flex")
    expect(within(materialRow).getByText("A级")).toBeVisible()
    expect(within(materialRow).getByText("已定点")).toBeVisible()
  })

  it("列表选中→切卡片隐藏批量栏→切回列表保留选中；批量栏无 Mark reviewed", async () => {
    const { user } = await renderSupplier()
    const firstCheck = screen.getAllByRole("checkbox", { name: "选择该行" })[0]
    await user.click(firstCheck)
    expect(await screen.findByText("已选 1 项")).toBeVisible()
    expect(screen.getByRole("button", { name: "复制编号" })).toBeVisible()
    expect(screen.getByRole("button", { name: "导出" })).toBeVisible()
    expect(screen.getByRole("button", { name: "清除选择" })).toBeVisible()
    expect(screen.queryByText("Mark reviewed")).not.toBeInTheDocument()
    expect(screen.queryByText("1 selected")).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "卡片视图" }))
    await screen.findAllByRole("button", { name: /，查看详情$/ })
    expect(screen.queryByText("已选 1 项")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "导出" })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "列表视图" }))
    const checks = await screen.findAllByRole("checkbox", { name: "选择该行" })
    expect(checks).toHaveLength(4)
    expect(checks[0]).toHaveAttribute("aria-checked", "true")
    expect(screen.getByText("已选 1 项")).toBeVisible()

    await user.click(screen.getByRole("button", { name: "清除选择" }))
    await waitFor(() => {
      expect(screen.queryByText("已选 1 项")).not.toBeInTheDocument()
    })
  })

  it("搜索无结果时显示中文空态、无 Show 30d，清空筛选后恢复", async () => {
    const { user } = await renderSupplier()
    const search = screen.getByRole("textbox", {
      name: "搜索供应商、联系人、地址",
    })
    await user.type(search, "zzzz不存在")
    expect(await screen.findByText("没有匹配的供应商")).toBeVisible()
    expect(screen.getByText("试试调整搜索或筛选条件")).toBeVisible()
    expect(screen.queryByText("没有匹配的记录")).not.toBeInTheDocument()
    expect(
      screen.queryByText("Nothing in this window matches these filters.")
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Show 30d" })
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "清空筛选" }))
    await waitFor(() => {
      expect(search).toHaveValue("")
      expect(
        screen.getAllByRole("checkbox", { name: "选择该行" })
      ).toHaveLength(4)
    })
  })

  it("手机宽度默认卡片视图，且不渲染复选框", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query.includes("max-width: 1023px"),
          media: query,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: () => false,
        }) as MediaQueryList
    )
    const { user } = await renderSupplier()
    const cards = await screen.findAllByRole("button", { name: /，查看详情$/ })
    expect(cards).toHaveLength(4)
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0)
    expect(
      screen.queryByRole("button", { name: "显示设置" })
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "列表视图" }))
    expect(
      await screen.findByRole("textbox", {
        name: "搜索供应商、联系人、地址",
      })
    ).toBeVisible()
  })
})
