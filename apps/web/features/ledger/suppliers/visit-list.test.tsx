import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { VisitListData } from "@/lib/supplier-visits"

import { VisitListView } from "./visit-list"

const push = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}))

const data: VisitListData = {
  stats: {
    supplierTotal: 3,
    designated: 1,
    nonDesignated: 1,
    certExpiring: 0,
    certSupersededExpired: 0,
    certCovering: 0,
    visitTotal: 2,
    photoTotal: 1,
    pendingApplications: 0,
    coveredSuppliers: 2,
    latestVisitDate: "2026-12-01",
    latestVisitSupplier: "自贡市银鑫化工",
    latestVisitGapDays: 1,
  },
  rows: [
    {
      id: 1,
      visitDate: "2026-12-01",
      supplier: "自贡市银鑫化工",
      title: "自贡市银鑫化工实地考察报告",
      theme: "实地考察报告",
      personnel: "张三",
      photoCount: 1,
      summary: "产能情况良好",
    },
    {
      id: 2,
      visitDate: "2026-11-01",
      supplier: "湖南建湾铁合金",
      title: "湖南建湾铁合金实地考察报告",
      theme: "实地考察报告",
      personnel: "李四",
      photoCount: 0,
      summary: "设备维护中",
    },
  ],
}

beforeEach(() => {
  push.mockReset()
})

describe("考察报告列表搜索", () => {
  it("InputGroup 搜索框按供应商过滤，清空后恢复全部", async () => {
    const user = userEvent.setup()
    render(<VisitListView data={data} />)

    const search = screen.getByRole("searchbox", {
      name: "搜索供应商、主题或人员",
    })
    await user.type(search, "银鑫")
    await waitFor(() =>
      expect(screen.queryByText("湖南建湾铁合金")).not.toBeInTheDocument()
    )
    expect(screen.getAllByText("自贡市银鑫化工").length).toBeGreaterThan(0)

    await user.clear(search)
    await waitFor(() =>
      expect(screen.getAllByText("湖南建湾铁合金").length).toBeGreaterThan(0)
    )
  })
})
