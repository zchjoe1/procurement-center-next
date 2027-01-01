import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { LINES } from "./data"
import { OverviewTab } from "./line-sheet-overview"

const line = LINES.find((item) => item.id === "L-101")!
const related = LINES.filter(
  (item) => item.workstream === line.workstream && item.id !== line.id
).slice(0, 2)

describe("OverviewTab", () => {
  it("renders related lines as buttons and opens the chosen line", () => {
    const onOpenLine = vi.fn()
    render(
      <OverviewTab
        line={line}
        related={related}
        relatedTitle="其他明细"
        onOpenLine={onOpenLine}
        onDecide={() => {}}
      />
    )

    const row = screen.getByRole("button", {
      name: new RegExp(related[0].name),
    })
    expect(row).toHaveAttribute("data-slot", "button")
    fireEvent.click(row)
    expect(onOpenLine).toHaveBeenCalledWith(related[0].id)
    // 多段预算条用多层 ReUI Progress 叠加，保留预算/预测/实际/超支语义。
    expect(
      document.querySelectorAll('[data-slot="reui-progress"]').length
    ).toBeGreaterThanOrEqual(2)
  })
})
