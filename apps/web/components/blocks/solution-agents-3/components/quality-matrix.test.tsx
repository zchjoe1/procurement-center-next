import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { QualityDetail } from "@/lib/quality-data"

import { QualityMatrix } from "./quality-matrix"

const DETAIL: QualityDetail = {
  entrustNo: "A63472",
  sampleName: "盘条H08A",
  origin: "申源",
  spec: "6.5",
  testDate: "2026-12-20",
  status: "已完成",
  verdict: "不合格",
  remark: "",
  sampleIds: ["A63472-1", "A63472-2", "A63472-3"],
  items: [
    {
      name: "C",
      standard: "0.07~0.14",
      results: [
        { value: "0.10", pass: true },
        { value: "0.20", pass: false },
        { value: "", pass: null },
      ],
    },
    {
      name: "Si",
      standard: "0.10~0.35",
      results: [
        { value: "0.20", pass: true },
        { value: "0.30", pass: true },
        { value: "0.15", pass: null },
      ],
    },
  ],
}

async function renderMatrix(detail: QualityDetail) {
  let result: ReturnType<typeof render> | undefined
  await act(async () => {
    result = render(<QualityMatrix detail={detail} />)
  })
  return result!
}

const tableRows = (container: HTMLElement) => [
  ...container.querySelectorAll("tbody tr[data-row-id]"),
]

describe("QualityMatrix ReUI Data Grid", () => {
  it("双行表头、样品列固定、超标红字打叉、未判定弱化且无分页", async () => {
    const { container } = await renderMatrix(DETAIL)
    const table = container.querySelector("table") as HTMLElement
    expect(table).not.toBeNull()
    const headRows = table.querySelectorAll("thead tr")
    expect(headRows).toHaveLength(2)
    expect(
      within(headRows[0] as HTMLElement).getByText("样品编号")
    ).toBeInTheDocument()
    expect(
      within(headRows[0] as HTMLElement).getByText("C")
    ).toBeInTheDocument()
    expect(
      within(headRows[0] as HTMLElement).getByText("Si")
    ).toBeInTheDocument()
    expect(
      within(headRows[1] as HTMLElement).getByText("标准值")
    ).toBeInTheDocument()
    expect(
      within(headRows[1] as HTMLElement).getByText("0.07~0.14")
    ).toBeInTheDocument()

    const rows = tableRows(table)
    expect(rows).toHaveLength(3)
    expect(
      within(rows[0] as HTMLElement).getByText("A63472-1")
    ).toBeInTheDocument()
    expect(
      within(rows[1] as HTMLElement).getByText("A63472-2")
    ).toBeInTheDocument()
    expect((rows[1] as HTMLElement).getAttribute("data-row-id")).toContain(
      "failed-"
    )
    expect(within(rows[1] as HTMLElement).getByText("✗")).toBeInTheDocument()
    expect(within(rows[2] as HTMLElement).getByText("—")).toBeInTheDocument()
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument()
    expect(
      within(table).queryByText(/Rows per page|每页行数/)
    ).not.toBeInTheDocument()
    // 固定列：样品表头与单元格带 data-pinned=start
    expect(
      table.querySelectorAll('thead [data-pinned="start"]').length
    ).toBeGreaterThan(0)
  })

  it("搜索样品号与只看超标共同筛选，无结果给空态", async () => {
    const { container } = await renderMatrix(DETAIL)
    const search = screen.getByLabelText("按样品编号筛选")
    fireEvent.change(search, { target: { value: "a63472-2" } })
    expect(tableRows(container)).toHaveLength(1)
    expect(
      within(tableRows(container)[0] as HTMLElement).getByText("A63472-2")
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "清除筛选" }))
    expect(tableRows(container)).toHaveLength(3)

    const only = screen.getByRole("button", { name: "只看超标 1" })
    fireEvent.click(only)
    expect(tableRows(container)).toHaveLength(1)
    expect(
      within(tableRows(container)[0] as HTMLElement).getByText("A63472-2")
    ).toBeInTheDocument()

    fireEvent.change(search, { target: { value: "不存在" } })
    expect(tableRows(container)).toHaveLength(0)
    expect(
      screen.getAllByText("没有符合筛选条件的样品。").length
    ).toBeGreaterThan(0)
  })

  it("无样品保留原空态，不渲染矩阵", async () => {
    const { container } = await renderMatrix({ ...DETAIL, sampleIds: [] })
    expect(screen.getByText("这条委托在桥上没有样品记录。")).toBeInTheDocument()
    expect(container.querySelector("table")).toBeNull()
  })

  it("窄屏折叠卡保留，默认展开超标样品", async () => {
    const { container } = await renderMatrix(DETAIL)
    const triggers = screen.getAllByRole("button", { name: /展开 .* 的检测项/ })
    expect(triggers).toHaveLength(3)
    // 超标样品默认展开，卡片里能看到检测项和超标徽标
    expect(screen.getAllByText("1 项超标").length).toBeGreaterThan(0)
    expect(
      container.querySelector('[data-slot="collapsible-content"]')
    ).not.toBeNull()
  })

  it("超过 10 个样品不分页，矩阵与折叠卡都显示全部样品", async () => {
    const ids = Array.from({ length: 12 }, (_, index) => `03107-${index + 1}`)
    const many: QualityDetail = {
      ...DETAIL,
      sampleIds: ids,
      items: DETAIL.items.map((item) => ({
        ...item,
        results: ids.map(() => ({ value: "0.10", pass: true })),
      })),
    }
    const { container } = await renderMatrix(many)
    expect(tableRows(container)).toHaveLength(12)
    expect(
      screen.getAllByRole("button", { name: /展开 .* 的检测项/ })
    ).toHaveLength(12)
  })
})
