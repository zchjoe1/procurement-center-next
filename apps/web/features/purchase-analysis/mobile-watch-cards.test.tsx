import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { MobileWatchCards } from "./mobile-watch-cards"

describe("MobileWatchCards", () => {
  it("renders each watch row as a button and opens it by material name", () => {
    const onOpen = vi.fn()
    render(
      <MobileWatchCards
        rows={[
          {
            name: "盘条H08A",
            category: "钢材",
            price: 3500,
            mom: 1.2,
            yoy: -3.4,
            pct: 55,
          },
        ]}
        onOpen={onOpen}
      />
    )

    const card = screen.getByRole("button", { name: /盘条H08A/ })
    expect(card).toHaveAttribute("data-slot", "button")
    fireEvent.click(card)
    expect(onOpen).toHaveBeenCalledWith("盘条H08A")
  })
})
