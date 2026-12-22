import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { SpecTable } from "./data"
import { SpecMatrix } from "./spec-grid"

async function renderMatrix(table: SpecTable) {
  let result: ReturnType<typeof render> | undefined
  await act(async () => {
    result = render(<SpecMatrix table={table} />)
  })
  return result!
}

const CHEM: SpecTable = {
  title: "化学成分",
  note: "质量分数 %",
  columns: ["SiO2", "MgO", "P"],
  rows: [
    { grade: "合成云母", values: ["38.0-43.0", "24.0-29.0", "≤0.030"] },
    { grade: "合成云母（B）", values: ["12.0-16.0", "9.0-12.0", ""] },
  ],
}

describe("SpecMatrix ReUI Data Grid", () => {
  it("带牌号样本渲染独立矩阵：列头、右对齐数值、空值破折号、无分页搜索筛选", async () => {
    const { container } = await renderMatrix(CHEM)

    expect(screen.getByRole("button", { name: "牌号" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "SiO2" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "MgO" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "P" })).toBeInTheDocument()
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument()
    expect(
      screen.queryByText(/Rows per page|每页行数|of 2/)
    ).not.toBeInTheDocument()
    expect(container.querySelector('input[type="checkbox"]')).toBeNull()

    const bodyRows = [...container.querySelectorAll("tbody tr")]
    expect(bodyRows).toHaveLength(2)
    expect(
      within(bodyRows[0] as HTMLElement).getByText("合成云母")
    ).toBeInTheDocument()
    expect(
      within(bodyRows[0] as HTMLElement).getByText("38.0-43.0")
    ).toBeInTheDocument()
    expect(
      within(bodyRows[0] as HTMLElement).getByText("≤0.030")
    ).toBeInTheDocument()
    expect(
      within(bodyRows[1] as HTMLElement).getByText("—")
    ).toBeInTheDocument()
  })

  it("牌号全空时不占牌号列，只有数值列", async () => {
    const noGrade: SpecTable = {
      title: "化学成分",
      note: "质量分数 %",
      columns: ["TiO2", "K2O"],
      rows: [{ grade: "", values: ["65.0-77.0", "16.5-21.0"] }],
    }
    const { container } = await renderMatrix(noGrade)

    expect(
      screen.queryByRole("button", { name: "牌号" })
    ).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "TiO2" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "K2O" })).toBeInTheDocument()
    expect(container.querySelectorAll("thead th")).toHaveLength(2)
    expect(
      within(container.querySelector("tbody tr") as HTMLElement).getByText(
        "65.0-77.0"
      )
    ).toBeInTheDocument()
  })

  it("列头排序切换顺序但不改原始数据，再次点击恢复", async () => {
    const source: SpecTable = {
      title: "化学成分",
      note: "质量分数 %",
      columns: ["SiO2", "P"],
      rows: [
        { grade: "A", values: ["20.0-24.0", "≤0.030"] },
        { grade: "B", values: ["10.0-14.0", "≤0.050"] },
      ],
    }
    const original = JSON.stringify(source)
    const { container } = await renderMatrix(source)
    const order = () =>
      [...container.querySelectorAll("tbody tr")].map(
        (row) => row.querySelector("td")?.textContent
      )

    const header = screen.getByRole("button", { name: "SiO2" })
    fireEvent.click(header)
    expect(order()).toEqual(["B", "A"])
    fireEvent.click(header)
    expect(order()).toEqual(["A", "B"])
    fireEvent.click(header)
    expect(order()).toEqual(["A", "B"])
    expect(container.querySelectorAll("tbody tr")).toHaveLength(2)
    expect(JSON.stringify(source)).toBe(original)
  })

  it("空表保留原始空状态，不渲染 Data Grid", async () => {
    await renderMatrix({
      title: "粒度要求",
      note: "通过率 %",
      columns: [],
      rows: [],
    })

    expect(screen.getByText("未登记粒度要求数据")).toBeInTheDocument()
    expect(
      screen.getByText("该标准暂未提供粒度要求，以标准原文为准。")
    ).toBeInTheDocument()
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
  })
})
