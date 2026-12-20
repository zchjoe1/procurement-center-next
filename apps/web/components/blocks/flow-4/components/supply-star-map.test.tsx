import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { StarMapData, StarWin } from "@/lib/star-map"

import { SupplyStarMap } from "./supply-star-map"

const win = (from: string, to: string): StarWin => ({
  from,
  to,
  amt: 100,
  mats: 1,
  sups: 1,
  cats: [
    {
      cat: "钢材",
      amt: 100,
      amtPrev: 80,
      mats: 1,
      sups: 1,
      single: 0,
      top: [
        {
          name: "盘条",
          ns: 1,
          amt: 100,
          amtPrev: 80,
          sups: [{ name: "钢厂", amt: 100, amtPrev: 80 }],
        },
      ],
    },
  ],
})

const DATA: StarMapData = {
  meta: {
    maxYm: "2026-11",
    froms: { "3": "2026-09", "6": "2026-06", "12": "2026-01" },
  },
  w: {
    "3": win("2026-09", "2026-11"),
    "6": win("2026-06", "2026-11"),
    "12": win("2026-01", "2026-11"),
  },
  supMats: {
    "3": {
      钢厂: {
        amt: 100,
        amtPrev: 80,
        top: [{ name: "供货材料A", amt: 60, amtPrev: 50 }],
        restN: 1,
        restAmt: 40,
        restPrev: 30,
      },
    },
    "6": {
      钢厂: {
        amt: 100,
        amtPrev: 80,
        top: [{ name: "供货材料A", amt: 60, amtPrev: 50 }],
        restN: 1,
        restAmt: 40,
        restPrev: 30,
      },
    },
    "12": {
      钢厂: {
        amt: 100,
        amtPrev: 80,
        top: [{ name: "供货材料A", amt: 60, amtPrev: 50 }],
        restN: 1,
        restAmt: 40,
        restPrev: 30,
      },
    },
  },
}

describe("SupplyStarMap", () => {
  it('采购分析面包屑指向真实路由，且没有 href="#" 死链', () => {
    const { container } = render(<SupplyStarMap data={DATA} />)

    expect(screen.getByRole("link", { name: "采购分析" })).toHaveAttribute(
      "href",
      "/analysis/procurement"
    )
    expect(container.querySelectorAll('a[href="#"]')).toHaveLength(0)
  })

  it("根层是静态面包屑且不显示收起全部", () => {
    const { container } = render(<SupplyStarMap data={DATA} />)

    expect(container.querySelector("nav")?.textContent).toContain("采购中心")
    expect(
      screen.queryByRole("button", { name: "收起全部" })
    ).not.toBeInTheDocument()
  })

  it("readOnly 不渲染 Open / Open details 工具栏或右键菜单", () => {
    const { container } = render(<SupplyStarMap data={DATA} />)
    const node = container.querySelector(
      '.react-flow__node[data-id="cat|钢材"]'
    )
    expect(node).not.toBeNull()

    fireEvent.contextMenu(node!)
    expect(screen.queryByText("Open details")).not.toBeInTheDocument()
    expect(screen.queryAllByRole("button", { name: /^Open / })).toHaveLength(0)
    expect(container.querySelector('[role="menu"]')).toBeNull()
  })

  it("可展开节点有箭头按钮且 aria 正确，叶子节点没有箭头", async () => {
    render(<SupplyStarMap data={DATA} />)

    const cat = screen.getByRole("button", { name: "展开 钢材" })
    expect(cat).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(cat)
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "收起 钢材" })).toHaveAttribute(
        "aria-expanded",
        "true"
      )
    )

    fireEvent.click(screen.getByRole("button", { name: "展开 盘条" }))
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "收起 盘条" })
      ).toBeInTheDocument()
    )

    fireEvent.click(screen.getByRole("button", { name: "展开 钢厂" }))
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "收起 钢厂" })
      ).toBeInTheDocument()
    )

    expect(screen.getByText("供货材料A")).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: /供货材料A/ })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: /^Open / })
    ).not.toBeInTheDocument()
    expect(screen.queryByText("Open details")).not.toBeInTheDocument()
  })

  it("提供手动适配全览按钮，并启用小地图总览", () => {
    const { container } = render(<SupplyStarMap data={DATA} />)

    expect(screen.getByRole("button", { name: "适配全览" })).toBeInTheDocument()
    expect(container.querySelector(".react-flow__minimap")).not.toBeNull()
  })
})
