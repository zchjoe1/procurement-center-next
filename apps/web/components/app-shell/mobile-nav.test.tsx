import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { MobileNav } from "./mobile-nav"

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: () => {} }),
}))

function panel() {
  return document.getElementById("app-mobile-navigation") as HTMLElement
}

describe("MobileNav", () => {
  it("filters admin-only links for ordinary users and keeps all for admin", () => {
    const view = render(<MobileNav />)
    expect(panel().querySelectorAll("a")).toHaveLength(9)
    expect(screen.queryByRole("link", { name: /系统设置|用户审批/ })).toBeNull()

    view.rerender(<MobileNav role="admin" />)
    expect(panel().querySelectorAll("a")).toHaveLength(11)
    expect(panel().textContent).toContain("系统设置")
    expect(panel().textContent).toContain("用户审批")
  })

  it("opens the panel, exposes aria state, and closes on Escape", async () => {
    render(<MobileNav role="admin" />)
    const toggle = document.querySelector(
      "[data-mobile-nav-toggle]"
    ) as HTMLButtonElement

    expect(toggle).toHaveAttribute("aria-expanded", "false")
    expect(toggle).toHaveAttribute("aria-controls", "app-mobile-navigation")
    expect(panel()).toHaveAttribute("inert")
    expect(panel()).toHaveAttribute("aria-hidden", "true")

    fireEvent.click(toggle)
    await waitFor(() => {
      expect(toggle).toHaveAttribute("aria-expanded", "true")
      expect(toggle).toHaveAccessibleName("关闭导航")
      expect(panel()).not.toHaveAttribute("inert")
      expect(panel()).toHaveAttribute("aria-hidden", "false")
    })

    fireEvent.keyDown(document, { key: "Escape" })
    await waitFor(() => {
      expect(toggle).toHaveAttribute("aria-expanded", "false")
      expect(panel()).toHaveAttribute("inert")
    })
    expect(toggle).toHaveFocus()
  })
})
