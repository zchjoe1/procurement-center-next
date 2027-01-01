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
    expect(screen.queryByText("2 条批次线")).not.toBeInTheDocument()
    expect(screen.queryByText("铝矾土")).not.toBeInTheDocument()
    expect(screen.queryByText("A68011")).not.toBeInTheDocument()
  })

  it("真实行不带演示达成率环", () => {
    const book = buildQualityBook(payload.batches)
    const line = book.expenses[0]
    expect(line.detail?.status).toBe("不合格")
    expect(line.values["2026-11"]).toBeUndefined()
  })

  it("LIMS 已批准批在在检队列显示「已批准」，不进已判定口径", async () => {
    const approvedPayload: QualityPayload = {
      ...payload,
      batchTotal: 1,
      batches: [
        {
          entrust_no: "A66217",
          material: "钒铁",
          origin: "锦州特冶",
          test_date: "2026-12-14",
          sample_count: 3,
          verdict: "未判定",
          state: "testing",
          fail_items: "",
          limsStatus: "已批准",
        },
      ],
    }
    const book = buildQualityBook(approvedPayload.batches)
    expect(book.funding).toHaveLength(1)
    expect(book.funding[0].detail?.status).toBe("已批准")
    expect(book.income).toHaveLength(0)
    expect(book.expenses).toHaveLength(0)

    await act(async () => {
      render(<TreasuryGridView data={approvedPayload} />)
    })
    expect(screen.getByText("A66217")).toBeInTheDocument()
    expect(screen.getByText("已批准")).toBeInTheDocument()
    expect(screen.queryByText("检测中")).not.toBeInTheDocument()
  })

  it("取数失败不回落演示行", async () => {
    await act(async () => {
      render(<TreasuryGridView data={EMPTY_QUALITY_PAYLOAD} />)
    })
    expect(screen.getByText("数据加载失败")).toBeInTheDocument()
    expect(screen.queryByText("铝矾土")).not.toBeInTheDocument()
  })

  it("批次行按钮保留 data-focus-key 与 data-line-id", async () => {
    await act(async () => {
      render(<TreasuryGridView data={payload} />)
    })
    const view = document.querySelector(
      '[data-focus-key^="view:"]'
    ) as HTMLButtonElement | null
    expect(view).not.toBeNull()
    expect(view?.tagName).toBe("BUTTON")
    expect(view).toHaveAttribute("data-line-id")
    expect(view).toHaveAttribute("data-slot", "button")
  })
})
