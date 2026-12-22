import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { InfoRowItem } from "@/components/blocks/form-6/components/verification-section"
import { InfoGrid } from "./info-grid"

async function renderInfo(rows: InfoRowItem[]) {
  let result: ReturnType<typeof render> | undefined
  await act(async () => {
    result = render(<InfoGrid rows={rows} />)
  })
  return result!
}

describe("InfoGrid ReUI Data Grid", () => {
  it("两列字段/内容渲染 ReactNode、空值破折号、提示按钮和无分页筛选", async () => {
    const rows: InfoRowItem[] = [
      {
        label: "标准编号",
        value: <span className="font-mono">Q/DGS B 206-2025</span>,
        labelHint: "标准号说明",
        valueHint: "来自原文",
      },
      { label: "生效日期", value: "" },
      {
        label: "其他指标",
        value: (
          <span className="flex flex-col gap-1">
            <span>吸附水：≤0.10%</span>
            <span>失重：≤0.15%</span>
          </span>
        ),
      },
    ]
    const { container } = await renderInfo(rows)

    expect(screen.getByRole("button", { name: "字段" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "内容" })).toBeInTheDocument()
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument()
    expect(container.querySelector('input[type="checkbox"]')).toBeNull()
    expect(
      screen.queryByText(/Rows per page|每页行数|of 3/)
    ).not.toBeInTheDocument()

    const bodyRows = [...container.querySelectorAll("tbody tr")]
    expect(bodyRows).toHaveLength(3)
    const first = bodyRows[0] as HTMLElement
    expect(within(first).getByText("标准编号")).toBeInTheDocument()
    expect(within(first).getByText("Q/DGS B 206-2025")).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "标准编号 info" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "标准编号 value info" })
    ).toBeInTheDocument()
    expect(
      within(bodyRows[1] as HTMLElement).getByText("—")
    ).toBeInTheDocument()
    expect(
      within(bodyRows[2] as HTMLElement).getByText("吸附水：≤0.10%")
    ).toBeInTheDocument()
    expect(
      within(bodyRows[2] as HTMLElement).getByText("失重：≤0.15%")
    ).toBeInTheDocument()
  })

  it("字段与内容两列都可排序，切换后恢复且不改原始行", async () => {
    const rows: InfoRowItem[] = [
      { label: "乙项", value: "2" },
      { label: "甲项", value: "10" },
      { label: "丙项", value: "1" },
    ]
    const snapshot = JSON.stringify(rows.map((row) => [row.label, row.value]))
    const { container } = await renderInfo(rows)
    const labels = () =>
      [...container.querySelectorAll("tbody tr")].map((row) =>
        (row.querySelector("td")?.textContent || "").trim()
      )

    fireEvent.click(screen.getByRole("button", { name: "字段" }))
    expect(labels()[0]).not.toBe("乙项")
    const sortedByLabel = labels()
    fireEvent.click(screen.getByRole("button", { name: "字段" }))
    const reverseByLabel = labels()
    expect(reverseByLabel).not.toEqual(sortedByLabel)
    fireEvent.click(screen.getByRole("button", { name: "字段" }))
    expect(labels()).toEqual(["乙项", "甲项", "丙项"])

    fireEvent.click(screen.getByRole("button", { name: "内容" }))
    expect(labels()).not.toEqual(["乙项", "甲项", "丙项"])
    expect(JSON.stringify(rows.map((row) => [row.label, row.value]))).toBe(
      snapshot
    )
    expect(labels()).toHaveLength(3)
  })

  it("无行时显示空提示而不是分页", async () => {
    await renderInfo([])
    expect(screen.getByText("未登记数据")).toBeInTheDocument()
    expect(screen.queryByText(/Rows per page/)).not.toBeInTheDocument()
  })

  it("超过 10 行也全部渲染，不截成第一页", async () => {
    const rows: InfoRowItem[] = Array.from({ length: 12 }, (_, index) => ({
      label: `字段 ${index + 1}`,
      value: `值 ${index + 1}`,
    }))
    const { container } = await renderInfo(rows)
    expect(container.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(12)
    expect(screen.queryByText(/Rows per page|每页行数/)).not.toBeInTheDocument()
  })
})
