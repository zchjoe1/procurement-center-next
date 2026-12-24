import { fireEvent, render, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  matches: false,
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}))

import { buildLedgerModel } from "./data"
import { StockLedgerGrid } from "./stock-ledger-grid"

const model = buildLedgerModel([
  {
    id: 1,
    standardNo: "GB/T 1234-2025",
    materialName: "铝矾土",
    grade: "Al2O3 80",
    category: "原材料",
    subcategory: "矿石",
    status: "active",
    replaces: "",
    effectiveDate: "2025-01-01",
    updatedAt: "2025-06-01",
    docId: 11,
    docPage: "1",
    hasChem: true,
  },
])

function setNarrow(narrow: boolean) {
  mocks.matches = narrow
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: narrow && query.includes("max-width"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  )
}

describe("StockLedgerGrid 视图切换", () => {
  beforeEach(() => {
    mocks.push.mockReset()
    setNarrow(false)
  })

  it("桌面默认列表，标题栏提供列表/卡片切换；切到卡片后共用分页", () => {
    render(<StockLedgerGrid model={model} canUpload={false} />)

    const toggle = screen.getByRole("group", { name: "切换视图" })
    expect(within(toggle).getByRole("button", { name: "列表视图" })).toBeTruthy()
    expect(within(toggle).getByRole("button", { name: "卡片视图" })).toBeTruthy()
    expect(screen.getByRole("table")).toBeTruthy()
    expect(screen.queryByRole("button", { name: /^铝矾土/ })).toBeNull()
    for (const title of ["材料", "标准编号", "分类", "类别"]) {
      expect(screen.getByRole("columnheader", { name: title })).toBeTruthy()
    }
    expect(screen.queryByText("材料 / 标准编号")).toBeNull()
    expect(screen.queryByText("分类 / 类别")).toBeNull()

    fireEvent.click(within(toggle).getByRole("button", { name: "卡片视图" }))

    expect(screen.queryByRole("table")).toBeNull()
    const card = screen.getByRole("button", { name: /^铝矾土/ })
    expect(card).toBeTruthy()
    expect(within(card).getByText("分类")).toBeTruthy()
    expect(within(card).getByText("类别")).toBeTruthy()
    expect(card.textContent).not.toContain("原材料 / 矿石")
    expect(screen.getByText("1–1 / 共 1 条")).toBeTruthy()
  })

  it("窄屏默认卡片，手动切列表后显示表格", () => {
    setNarrow(true)
    render(<StockLedgerGrid model={model} canUpload={false} />)

    expect(screen.queryByRole("table")).toBeNull()
    expect(screen.getByRole("button", { name: /^铝矾土/ })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "列表视图" }))

    expect(screen.getByRole("table")).toBeTruthy()
    expect(screen.queryByRole("button", { name: /^铝矾土/ })).toBeNull()
  })
})
