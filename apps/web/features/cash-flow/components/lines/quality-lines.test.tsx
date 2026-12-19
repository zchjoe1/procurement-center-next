import { act, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

// TreasuryGridView 在同步完成后调 router.refresh()；测试环境没有 app router，
// 不 mock 会在渲染期直接抛 invariant（同目录 lines.test.tsx 的做法）。
const refresh = vi.hoisted(() => vi.fn())
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}))

import {
  EMPTY_QUALITY_PAYLOAD,
  type QualityPayload,
} from "@/lib/quality-contract"

import { TreasuryGridView } from "./data-grid-view"
import { buildQualityBook } from "./data"

const payload: QualityPayload = {
  ...EMPTY_QUALITY_PAYLOAD,
  available: true,
  year: "2026",
  batchTotal: 2,
  batches: [
    {
      entrust_no: "A68009",
      material: "75硅铁(药)",
      origin: "峨眉",
      test_date: "2026-11-27",
      sample_count: 1,
      verdict: "不合格",
      state: "judged",
      fail_items: "",
    },
    {
      entrust_no: "A68010",
      material: "盘条H08A",
      origin: "山西",
      test_date: "2026-11-26",
      sample_count: 3,
      verdict: "合格",
      state: "judged",
      fail_items: "",
    },
  ],
}

describe("质量分析明细表的真实数据", () => {
  it("五个可见字段全部来自接口，不再显示演示批次", async () => {
    await act(async () => {
      render(<TreasuryGridView data={payload} />)
    })

    expect(screen.getByText("A68009")).toBeInTheDocument()
    expect(screen.getByText("A68010")).toBeInTheDocument()
    expect(screen.getByText("峨眉")).toBeInTheDocument()
    expect(screen.getByText("2026-11-27")).toBeInTheDocument()
    expect(screen.getAllByText("2 条批次线").length).toBeGreaterThan(0)
    expect(screen.queryByText("铝矾土")).not.toBeInTheDocument()
    expect(screen.queryByText("A68011")).not.toBeInTheDocument()
  })

  it("真实行不带演示达成率环", () => {
    const book = buildQualityBook(payload.batches)
    const line = book.expenses[0]
    expect(line.detail?.status).toBe("不合格")
    expect(line.values["2026-11"]).toBeUndefined()
  })

  it("取数失败不回落演示行", async () => {
    await act(async () => {
      render(<TreasuryGridView data={EMPTY_QUALITY_PAYLOAD} />)
    })
    expect(screen.getByText("数据加载失败")).toBeInTheDocument()
    expect(screen.queryByText("铝矾土")).not.toBeInTheDocument()
  })
})
