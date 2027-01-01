import { fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { LINES } from "./data"
import { WeeklySpend } from "./weekly-spend"

const line = LINES.find((item) => item.id === "L-101")!
const lines = LINES.filter((item) => item.workstream === line.workstream)

describe("WeeklySpend", () => {
  it("switches between spend and hours with button tiles", () => {
    render(<WeeklySpend line={line} lines={lines} />)

    const group = screen.getByRole("group", { name: "图表指标" })
    const buttons = within(group).getAllByRole("button")
    expect(buttons.length).toBeGreaterThanOrEqual(2)
    for (const button of buttons) {
      expect(button).toHaveAttribute("data-slot", "button")
    }

    const hours = buttons.find((button) =>
      button.textContent?.includes("工时")
    )!
    expect(hours).toHaveAttribute("aria-pressed", "false")
    fireEvent.click(hours)
    expect(hours).toHaveAttribute("aria-pressed", "true")
  })
})
