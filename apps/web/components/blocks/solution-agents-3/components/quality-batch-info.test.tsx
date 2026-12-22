import { act, render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { QualityDetail } from "@/lib/quality-data"

import { QualityBatchInfo } from "./quality-batch-info"

const DETAIL: QualityDetail = {
  entrustNo: "A63472",
  sampleName: "盘条H08A",
  origin: "申源",
  spec: "6.5",
  testDate: "2026-12-20",
  status: "已完成",
  verdict: "不合格",
  remark: "",
  sampleIds: ["A1"],
  items: [
    {
      name: "C",
      standard: "0.07~0.14",
      results: [{ value: "0.10", pass: true }],
    },
  ],
}

async function renderBatch(detail: QualityDetail) {
  let result: ReturnType<typeof render> | undefined
  await act(async () => {
    result = render(<QualityBatchInfo detail={detail} />)
  })
  return result!
}

describe("QualityBatchInfo ReUI Data Grid", () => {
  it("桌面宽表六列：五项登记值 + 判定 Badge，无分页筛选", async () => {
    const { container } = await renderBatch(DETAIL)
    const table = container.querySelector("table") as HTMLElement
    expect(table).not.toBeNull()
    expect(within(table).getByText("委托编号")).toBeInTheDocument()
    expect(within(table).getByText("判定结论")).toBeInTheDocument()
    expect(within(table).getByText("A63472")).toBeInTheDocument()
    expect(within(table).getByText("6.5")).toBeInTheDocument()
    expect(within(table).getByText("不合格")).toBeInTheDocument()
    expect(within(table).getByText("申源")).toBeInTheDocument()
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument()
    expect(
      within(table).queryByText(/Rows per page|每页行数/)
    ).not.toBeInTheDocument()
    expect(table.querySelectorAll("thead th")).toHaveLength(6)
    expect(table.querySelectorAll("tbody tr")).toHaveLength(1)
  })

  it("空字段显示破折号；窄屏竖排行仍保留", async () => {
    const { container } = await renderBatch({
      ...DETAIL,
      sampleName: "",
      origin: "",
      testDate: "",
      verdict: "合格",
    })
    const table = container.querySelector("table") as HTMLElement
    expect(within(table).getByText("合格")).toBeInTheDocument()
    expect(within(table).getAllByText("—")).toHaveLength(3)
    // 窄屏行完整存在（桌面宽表外还有一列一行的竖表）
    expect(container.querySelectorAll('[data-slot="field"]').length).toBe(6)
  })
})
